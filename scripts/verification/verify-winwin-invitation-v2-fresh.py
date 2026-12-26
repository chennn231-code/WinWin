#!/usr/bin/env python3
"""Apply exact repository migrations in a new, owned local PostgreSQL database.

Uses the existing isolated Docker server, with its real Auth schema and global
roles. Does not copy Auth rows, alter the running application DB or drop a DB.
"""
import argparse
import hashlib
import json
import re
import subprocess
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONTAINER = 'supabase_db_winwin-release-final-20261209'


def docker(*args, data=None):
    return subprocess.run(['docker', 'exec', '-i', CONTAINER, *args],
                          input=data, text=True, capture_output=True, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--evidence', required=True, type=Path)
    parser.add_argument('--latest-migration', default='20261226090000_winwin_invitation_v2.sql')
    args = parser.parse_args()
    args.evidence.mkdir(parents=True, exist_ok=True)
    assert not (args.evidence / 'fresh-results.json').exists(), 'Refuse to overwrite completed evidence'
    migrations = sorted((ROOT / 'supabase/migrations').glob('*.sql'))
    manifest = [line.split() for line in (ROOT / 'supabase/tests/migration-manifest.sha256').read_text().splitlines()]
    assert len(migrations) >= 30, 'Expected the established V2 baseline'
    assert [path.name for path in migrations] == [row[1] for row in manifest], 'Migration inventory must match the reviewed manifest'
    assert migrations[-1].name == args.latest_migration, 'Unexpected latest migration'
    for path, (expected, name) in zip(migrations, manifest):
        assert hashlib.sha256(path.read_bytes()).hexdigest() == expected, 'Migration fingerprint differs: ' + name
    db = 'winwin_v2_fresh_' + uuid.uuid4().hex[:12]
    docker('createdb', '-U', 'postgres', db)
    # Reuse actual vendor Auth definitions, never users/sessions or credentials.
    auth_schema = docker('pg_dump', '-U', 'postgres', '-d', 'postgres',
                         '--schema-only', '--schema=auth', '--no-owner', '--no-privileges').stdout
    # Project Auth triggers are installed by original migrations after public
    # functions exist. Exclude only those references during vendor bootstrapping.
    omitted = re.findall(r'^CREATE TRIGGER .*?EXECUTE FUNCTION public\.[^;]+;',
                         auth_schema, flags=re.M | re.S)
    auth_schema = re.sub(r'^CREATE TRIGGER [^;]+EXECUTE FUNCTION public\.[^;]+;',
                         '', auth_schema, flags=re.M)
    bootstrap = 'CREATE SCHEMA extensions; CREATE EXTENSION pgcrypto WITH SCHEMA extensions;\n' + auth_schema
    docker('psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', db, data=bootstrap)
    applied = []
    for path in migrations:
        content = path.read_text()
        try:
            result = docker('psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', db, data=content)
        except subprocess.CalledProcessError as error:
            (args.evidence / 'fresh-failure.log').write_text(error.stderr)
            raise RuntimeError('Fresh migration failed: ' + path.name) from None
        applied.append({'path':str(path.relative_to(ROOT)),
                        'sha256':hashlib.sha256(path.read_bytes()).hexdigest(), 'result':'PASS'})
    report = {'result':'PASS', 'postgres':docker('psql','-X','-At','-U','postgres','-d',db,'-c','SHOW server_version').stdout.strip(),
              'migrations':applied, 'auth_rows_copied':0,
              'project_auth_triggers_deferred_to_migrations':len(omitted)}
    (args.evidence / 'fresh-results.json').write_text(json.dumps(report, indent=2)+'\n')
    # Local-only checkpoint makes the retained owned database discoverable.
    (args.evidence / 'LOCAL_DATABASE.txt').write_text(db+'\n')
    print(f'PASS: {len(migrations)} exact migrations applied on a fresh local database; no Auth rows copied')


if __name__ == '__main__':
    main()
