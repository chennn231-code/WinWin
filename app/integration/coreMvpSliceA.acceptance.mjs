// Export HEAD + this exact allowlist. No checkout/reset/stash of the user's tree.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const baseHead='91d053207215f36ec19873ade3b236384374c7f1';
const evidence=process.env.CORE_A_EVIDENCE_ROOT;
assert(evidence && !existsSync(evidence),'Choose a new absolute CORE_A_EVIDENCE_ROOT');
assert(process.env.CORE_A_PLAYWRIGHT_MODULE,'Browser coverage is mandatory for acceptance');
mkdirSync(evidence,{recursive:true});
const isolated=mkdtempSync(join(tmpdir(),'winwin-slice-a-p1-independent-'));
const files=[
  'app/src/App.tsx','supabase/tests/migration-manifest.sha256',
  'app/src/core-mvp/CoreLoadBoundary.tsx','app/src/core-mvp/CoreRoutes.tsx','app/src/core-mvp/contracts.ts',
  'app/src/core-mvp/core-mvp.css','app/src/core-mvp/repository.ts','app/src/core-mvp/session.ts',
  'app/tests/coreMvpSliceA.test.ts','app/tests/coreMvpAuthMutation.test.ts',
  'app/integration/coreMvpSliceA.local.mjs','app/integration/coreMvpSliceA.acceptance.mjs',
  'supabase/migrations/20261030090000_winwin_identity_enrollment.sql','supabase/migrations/20261030100000_winwin_workspace_entry_discovery.sql',
  'supabase/tests/winwin-slice-a/fixture.sql','supabase/tests/winwin-slice-a/security.sql',
  'docs/winwin/WINWIN_CORE_MVP_SLICE_A_IMPLEMENTATION.md','docs/winwin/WINWIN_CORE_MVP_SLICE_A_P1_CORRECTION.md'
];
const hash=data=>createHash('sha256').update(data).digest('hex');
const git=(args)=>execFileSync('git',args,{cwd:source,env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}});
assert.equal(git(['rev-parse','HEAD']).toString().trim(),baseHead);
const steps=[]; let finalExitStatus=0;
function inventory(dir,omit=new Set()) {
  const result={};
  function walk(current) { for(const entry of readdirSync(current,{withFileTypes:true})) {
    if(omit.has(entry.name))continue;
    const path=join(current,entry.name);
    if(entry.isDirectory())walk(path);
    else if(entry.isFile())result[relative(dir,path)]=hash(readFileSync(path));
  }} walk(dir); return result;
}
function run(name,args,extraEnv={}) {
  const result=spawnSync(args[0],args.slice(1),{cwd:join(isolated,'app'),encoding:'utf8',maxBuffer:32*1024*1024,
    env:{...process.env,...extraEnv}});
  writeFileSync(join(evidence,`${name}.log`),`${result.stdout??''}\n${result.stderr??''}`);
  const step={name,args,cwd:join(isolated,'app'),exitStatus:result.status,signal:result.signal,error:result.error?.message};
  steps.push(step); console.log(`${result.status===0?'PASS':'FAIL'}: ${name}`);
  assert.equal(result.status,0,`${name} failed; inspect its evidence log`);
}
try {
  const archive=git(['archive',baseHead]);
  execFileSync('tar',['-x','-C',isolated],{input:archive});
  for(const name of files) { mkdirSync(dirname(join(isolated,name)),{recursive:true}); cpSync(join(source,name),join(isolated,name)); }
  const original=git(['show',`${baseHead}:supabase/tests/migration-manifest.sha256`]);
  const baseline=join(evidence,'baseline-migration-manifest.sha256'); writeFileSync(baseline,original);
  const sourceHashes=inventory(isolated);
  writeFileSync(join(evidence,'source-hashes.json'),JSON.stringify({baseHead,isolated,overlays:files,files:sourceHashes},null,2));
  // Installed packages are a declared, copied dependency, never source-code
  // imports from the dirty tree. Cache/build output is excluded from the copy.
  cpSync(join(source,'app/node_modules'),join(isolated,'app/node_modules'),{recursive:true,
    filter:path=>!['.vite','.cache'].includes(path.split('/').at(-1))});
  const dependencyHashes=inventory(join(isolated,'app/node_modules'),new Set(['.vite','.cache']));
  writeFileSync(join(evidence,'dependency-hashes.json'),JSON.stringify(dependencyHashes,null,2));
  const versions={node:process.version,platform:process.platform,arch:process.arch,
    packages:Object.fromEntries(['typescript','vite','vitest','@supabase/supabase-js','@supabase/auth-js'].map(name=>[name,JSON.parse(readFileSync(join(isolated,'app/node_modules',name,'package.json'),'utf8')).version])),
    supabase:execFileSync('supabase',['--version'],{encoding:'utf8'}).trim(),
    docker:execFileSync('docker',['version','--format','{{.Client.Version}} / {{.Server.Version}}'],{encoding:'utf8'}).trim(),
    playwrightModule:process.env.CORE_A_PLAYWRIGHT_MODULE,playwrightModuleSha256:hash(readFileSync(process.env.CORE_A_PLAYWRIGHT_MODULE)),
    playwright:JSON.parse(readFileSync(join(dirname(process.env.CORE_A_PLAYWRIGHT_MODULE),'package.json'),'utf8')).version,
    browserExecutable:process.env.CORE_A_BROWSER_EXECUTABLE,
    browserVersion:process.env.CORE_A_BROWSER_EXECUTABLE?execFileSync(process.env.CORE_A_BROWSER_EXECUTABLE,['--version'],{encoding:'utf8'}).trim():null};
  writeFileSync(join(evidence,'tool-versions.json'),JSON.stringify(versions,null,2));
  run('typecheck',[process.execPath,'node_modules/typescript/bin/tsc','--noEmit','--pretty','false']);
  run('build',[process.execPath,'node_modules/vite/bin/vite.js','build']);
  run('unit',[process.execPath,'node_modules/vitest/vitest.mjs','run','--reporter=json',`--outputFile=${join(evidence,'unit-results.json')}`]);
  run('migration-manifest',['bash','../scripts/verification/verify-migration-manifest.sh']);
  run('auth-workspace-db-browser',[process.execPath,'integration/coreMvpSliceA.local.mjs'],{
    CORE_A_BASE_MANIFEST:baseline,CORE_A_RESULT_FILE:join(evidence,'integration-results.json')
  });
  const after=inventory(isolated,new Set(['node_modules','dist']));
  assert.deepEqual(after,sourceHashes,'Tests must not change the exported source');
  for(const name of files)assert.equal(hash(readFileSync(join(source,name))),sourceHashes[name],`Working source drift: ${name}`);
  writeFileSync(join(evidence,'source-recheck.json'),JSON.stringify({unchanged:true,files:Object.keys(sourceHashes).length},null,2));
} catch(error) {finalExitStatus=1;console.error(error.message);}
finally {
  const hashes=inventory(evidence);
  writeFileSync(join(evidence,'artifact-hashes.json'),JSON.stringify(hashes,null,2));
  writeFileSync(join(evidence,'summary.json'),JSON.stringify({baseHead,isolated,overlays:files,steps,finalExitStatus,
    sourceUnchanged:existsSync(join(evidence,'source-recheck.json')),finishedAt:new Date().toISOString()},null,2));
  console.log('Evidence:',evidence); console.log('Independent source:',isolated); process.exitCode=finalExitStatus;
}
