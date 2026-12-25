import {spawn} from 'node:child_process';
import {join} from 'node:path';
import {root,site,localConnection} from './releaseEnvironment.mjs';
const c=localConnection();const child=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',new URL(site).port,'--strictPort'],{cwd:join(root,'app'),env:{...process.env,VITE_SUPABASE_URL:c.url,VITE_SUPABASE_PUBLISHABLE_KEY:c.key},stdio:'inherit'});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));child.on('exit',code=>process.exitCode=code??1);
