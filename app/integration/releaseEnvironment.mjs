import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
export const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
export const work='/private/tmp/winwin-release-final-20261209';
export const project='winwin-release-final-20261209';
export const container='supabase_db_'+project;
export const site='http://127.0.0.1:5192';
export function prepareReleaseEnvironment(){
 mkdirSync(join(work,'supabase/migrations'),{recursive:true});mkdirSync(join(work,'supabase/templates'),{recursive:true});
 let config=readFileSync(join(root,'supabase/config.toml'),'utf8').replace(/^project_id = .*/m,`project_id = "${project}"`).replace(/543([0-9]{2})/g,'596$1')
 .replace(/^site_url = .*/m,`site_url = "${site}"`).replace(/^additional_redirect_urls = .*/m,`additional_redirect_urls = ["${site}/winwin/core/callback"]`)
 .replace(/^enable_confirmations = false/m,'enable_confirmations = true').replace(/^email_sent = 2$/m,'email_sent = 100').replace(/^minimum_password_length = 6$/m,'minimum_password_length = 10');
 config+='\n[auth.email.template.confirmation]\nsubject = "驗證你的 WinWin 信箱"\ncontent_path = "./supabase/templates/confirmation.html"\n\n[auth.email.template.recovery]\nsubject = "重設 WinWin 密碼"\ncontent_path = "./supabase/templates/recovery.html"\n';
 const configPath=join(work,'supabase/config.toml');if(existsSync(configPath)&&readFileSync(configPath,'utf8')!==config)throw new Error('Owned release environment config differs; no overwrite');
 writeFileSync(configPath,config);
 for(const n of readdirSync(join(root,'supabase/migrations')).filter(n=>n.endsWith('.sql'))){const p=join(work,'supabase/migrations',n);if(existsSync(p)&&!readFileSync(p).equals(readFileSync(join(root,'supabase/migrations',n))))throw new Error('Owned migration differs: '+n);copyFileSync(join(root,'supabase/migrations',n),p);}
 for(const n of ['confirmation.html','recovery.html'])copyFileSync(join(root,'supabase/templates',n),join(work,'supabase/templates',n));
}
export function startReleaseEnvironment(){try{execFileSync('supabase',['--workdir',work,'start','--exclude','realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor'],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:240000});}catch{throw new Error('Owned release environment failed to start; credential-bearing startup output suppressed');}}
export function localConnection(){const status=execFileSync('supabase',['--workdir',work,'status','-o','env'],{encoding:'utf8',stdio:['ignore','pipe','ignore']});const get=k=>status.split('\n').find(l=>l.startsWith(k+'='))?.slice(k.length+1).replaceAll('"','');if(get('API_URL')!=='http://127.0.0.1:59621')throw new Error('Only the isolated release backend is allowed');return{url:get('API_URL'),key:get('PUBLISHABLE_KEY')||get('ANON_KEY'),mail:'http://127.0.0.1:59624'};}
export function sql(input){return execFileSync('docker',['exec','-i',container,'psql','-X','-At','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{input,encoding:'utf8',maxBuffer:16*1024*1024});}
