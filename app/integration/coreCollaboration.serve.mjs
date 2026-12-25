// Loopback-only review entry. Do not load an app .env or print Auth/API keys.
import {execFileSync,spawn} from 'node:child_process';
import {dirname,resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const work=process.env.WINWIN_LOCAL_WORKDIR||'/private/tmp/winwin-core-local-20261208';
const output=execFileSync('supabase',['--workdir',work,'status','-o','env'],{encoding:'utf8',stdio:['ignore','pipe','ignore']});
const env=Object.fromEntries(output.split('\n').filter(l=>l.includes('=')).map(l=>{const n=l.indexOf('=');return[l.slice(0,n),l.slice(n+1).replaceAll('"','')];}));
if(env.API_URL!=='http://127.0.0.1:59921')throw new Error('Review server accepts only the isolated local backend on port 59921');
const child=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5190','--strictPort'],{cwd:join(root,'app'),env:{...process.env,VITE_SUPABASE_URL:env.API_URL,VITE_SUPABASE_PUBLISHABLE_KEY:env.PUBLISHABLE_KEY||env.ANON_KEY},stdio:'inherit'});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
child.on('exit',code=>process.exitCode=code??1);
