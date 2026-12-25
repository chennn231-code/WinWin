// Fixed local-only executor: encrypted backup first, append-only files, no remote flags.
import {execFileSync} from 'node:child_process';
import {readFileSync,copyFileSync,existsSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {root,work,localConnection,sql} from '../../app/integration/releaseEnvironment.mjs';
import {encryptedBackup} from './backup.mjs';
localConnection();execFileSync('bash',[join(root,'scripts/verification/verify-migration-manifest.sh')],{stdio:'pipe'});
if(!process.env.WINWIN_BACKUP_OUTPUT)throw new Error('Set WINWIN_BACKUP_OUTPUT to a new encrypted backup path');
encryptedBackup(resolve(process.env.WINWIN_BACKUP_OUTPUT));
for(const n of readdirSync(join(root,'supabase/migrations')).filter(n=>n.endsWith('.sql'))){const src=join(root,'supabase/migrations',n),dst=join(work,'supabase/migrations',n);if(existsSync(dst)&&!readFileSync(src).equals(readFileSync(dst)))throw new Error('Existing migration mismatch; refusing overwrite');if(!existsSync(dst))copyFileSync(src,dst);}
try{execFileSync('supabase',['--workdir',work,'migration','up','--local'],{stdio:'pipe'});sql("NOTIFY pgrst,'reload schema';");console.log('Local additive migrations applied after encrypted backup; schema reload requested. Run health and authenticated smoke checks before release.');}catch{console.error('Local migration failed. Preserve the backup and apply a reviewed forward fix; no destructive rollback was attempted.');process.exitCode=1;}
