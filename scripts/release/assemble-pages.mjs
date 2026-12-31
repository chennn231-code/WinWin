// Publish the demo and optional formal subsite atomically as one Pages artifact.
import {readFileSync,writeFileSync,existsSync,cpSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const demo='app/dist',formal='app/dist-app';
assert(existsSync(demo+'/index.html')&&existsSync(demo+'/404.html'),'Demo artifact is required');
if(process.env.WINWIN_FORMAL_ENABLED==='true'){
 for(const file of ['index.html','winwin/core.html','winwin/core/index.html','winwin/core/callback.html','formal-404-redirect.js'])assert(existsSync(formal+'/'+file),'Missing formal static entry: '+file);
 const url=process.env.WINWIN_SUPABASE_URL,key=process.env.WINWIN_SUPABASE_PUBLISHABLE_KEY;assert(url&&key?.startsWith('sb_publishable_'),'Public formal configuration missing');
 const scan=dir=>{for(const item of readdirSync(dir,{withFileTypes:true})){const path=dir+'/'+item.name;if(item.isDirectory())scan(path);else if(/\.(?:html|js|css|json)$/.test(item.name)){const contents=readFileSync(path,'utf8');assert(!contents.includes(url)&&!contents.includes(key),'Formal configuration leaked into demonstration artifact');}}};scan(demo);
 const redirect=readFileSync(formal+'/formal-404-redirect.js','utf8');assert(!redirect.includes('</script>'));
 const fallback=readFileSync(demo+'/404.html','utf8');assert(!fallback.includes('winwin-formal-case-route'),'Artifact was already assembled');
 assert((fallback.match(/<head>/g)??[]).length===1,'Exactly one demo head is required');
 writeFileSync(demo+'/404.html',fallback.replace('<head>',()=>'<head><script>'+redirect+'</script>'));
 cpSync(formal,demo+'/app',{recursive:true});
 console.log('Combined demo and formal app; callbacks are real static files and formal pages remain noindex');
}else console.log('Formal subsite disabled; demo-only artifact retained');
