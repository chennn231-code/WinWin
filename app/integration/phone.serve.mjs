// Isolated LAN HTTPS entry. Generated private keys stay in a mode-0700 temp directory.
import {createServer as httpsServer} from 'node:https';
import {createServer as httpServer,request} from 'node:http';
import {mkdtempSync,readFileSync,writeFileSync,statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join,resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=process.env.WINWIN_PHONE_ROOT;
if(!root)throw Error('WINWIN_PHONE_ROOT required');
const {localConnection}=await import(fileURLToPath(new URL('file://'+root+'/app/integration/releaseEnvironment.mjs')));
const host=process.argv[2];
if(!/^(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.test(host??''))throw Error('Private Wi-Fi IPv4 required');
const origin=`https://${host}:5443`,dir=mkdtempSync('/private/tmp/winwin-phone-'),dist=join(dir,'dist');
const openssl=(...args)=>execFileSync('openssl',args,{cwd:dir,stdio:'ignore'});
openssl('req','-x509','-newkey','rsa:2048','-nodes','-sha256','-days','2','-subj','/CN=WinWin Temporary Device Test CA','-addext','basicConstraints=critical,CA:TRUE','-addext','keyUsage=critical,keyCertSign,cRLSign','-keyout','ca.key','-out','ca.pem');
openssl('req','-newkey','rsa:2048','-nodes','-subj',`/CN=${host}`,'-keyout','server.key','-out','server.csr');
writeFileSync(join(dir,'server.ext'),`subjectAltName=IP:${host}\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n`);
openssl('x509','-req','-in','server.csr','-CA','ca.pem','-CAkey','ca.key','-CAcreateserial','-days','2','-sha256','-extfile','server.ext','-out','server.pem');
openssl('x509','-in','ca.pem','-outform','DER','-out','winwin-test-ca.cer');
const ca=readFileSync(join(dir,'winwin-test-ca.cer')),fingerprint=createHash('sha256').update(ca).digest('hex').toUpperCase().match(/../g).join(':');
const c=localConnection();
execFileSync(process.execPath,[join(root,'app/node_modules/vite/bin/vite.js'),'build','--outDir',dist],{cwd:join(root,'app'),env:{...process.env,VITE_SUPABASE_URL:origin+'/backend',VITE_SUPABASE_PUBLISHABLE_KEY:c.key},stdio:['ignore','ignore','pipe']});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
const fail=(res,status)=>{res.writeHead(status,{'cache-control':'no-store'});res.end();};
const server=httpsServer({key:readFileSync(join(dir,'server.key')),cert:readFileSync(join(dir,'server.pem'))},(req,res)=>{
 if(req.headers.host!==`${host}:5443`)return fail(res,403);
 const u=new URL(req.url,origin);
 if(u.pathname==='/device-check'){res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});return res.end(JSON.stringify({entry:origin+'/winwin/core',backend:'isolated-local',physicalDeviceVerified:false}));}
 if(u.pathname.startsWith('/backend/')){
  if(req.headers.origin&&req.headers.origin!==origin)return fail(res,403);
  const p=u.pathname.slice('/backend'.length);
  if(!(/^\/auth\/v1\/(token|signup|logout|verify|recover|resend|user|settings|health)$/.test(p)||/^\/rest\/v1\//.test(p)))return fail(res,404);
  const headers={...req.headers,host:'127.0.0.1:59621'};delete headers.connection;delete headers['x-forwarded-for'];
  const upstream=request({hostname:'127.0.0.1',port:59621,path:p+u.search,method:req.method,headers},r=>{res.writeHead(r.statusCode,{...r.headers,'cache-control':'no-store'});r.pipe(res);});
  upstream.on('error',()=>{if(!res.headersSent)fail(res,502);else res.destroy();});req.pipe(upstream);return;
 }
 if(req.method!=='GET'&&req.method!=='HEAD')return fail(res,405);
 let path=resolve(dist,'.'+decodeURIComponent(u.pathname));if(!path.startsWith(dist+'/'))return fail(res,404);
 try{if(!statSync(path).isFile())path=join(dist,'index.html');}catch{path=join(dist,'index.html');}
 res.writeHead(200,{'content-type':mime[extname(path)]??'application/octet-stream','referrer-policy':'no-referrer','cache-control':'no-store'});res.end(req.method==='HEAD'?undefined:readFileSync(path));
});
server.listen(5443,host);
const download=httpServer((req,res)=>{if(req.headers.host!==`${host}:5080`||req.url!=='/winwin-test-ca.cer')return fail(res,404);res.writeHead(200,{'content-type':'application/x-x509-ca-cert','content-disposition':'attachment; filename="winwin-test-ca.cer"','cache-control':'no-store'});res.end(ca);});
download.listen(5080,host);
const metadata={createdAt:new Date().toISOString(),entry:origin+'/winwin/core',certificateDownload:`http://${host}:5080/winwin-test-ca.cer`,certificateSha256:fingerprint,privateDirectory:dir,deviceVerified:false};
writeFileSync(join(dir,'entry.json'),JSON.stringify(metadata,null,2));console.log(JSON.stringify(metadata,null,2));
for(const s of ['SIGINT','SIGTERM'])process.on(s,()=>{server.close();download.close();});
