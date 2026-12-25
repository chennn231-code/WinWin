// Create/reuse only this isolated local project; never link, reset, or change remote services.
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const work='/private/tmp/winwin-core-local-20261208';mkdirSync(join(work,'supabase/migrations'),{recursive:true});
const config=readFileSync(join(root,'supabase/config.toml'),'utf8').replace(/^project_id = .*/m,'project_id = "winwin-core-local-20261208"').replace(/543([0-9]{2})/g,'599$1');
const dest=join(work,'supabase/config.toml');if(existsSync(dest)&&readFileSync(dest,'utf8')!==config)throw new Error('Existing local configuration differs; refusing to overwrite');
if(!existsSync(dest))writeFileSync(dest,config);
for(const name of readdirSync(join(root,'supabase/migrations')).filter(n=>n.endsWith('.sql'))) {const source=join(root,'supabase/migrations',name),destination=join(work,'supabase/migrations',name);if(existsSync(destination)&&!readFileSync(source).equals(readFileSync(destination)))throw new Error('Existing local migration differs: '+name);copyFileSync(source,destination);}
try{execFileSync('supabase',['--workdir',work,'start','--exclude','realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor'],{stdio:['ignore','pipe','pipe'],timeout:240000});console.log('隔離後端已就緒：http://127.0.0.1:59921；未輸出任何金鑰。');}catch{throw new Error('Local backend startup failed; no remote fallback. Check Docker and local port availability.');}
