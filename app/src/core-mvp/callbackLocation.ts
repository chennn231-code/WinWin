/** Keep Auth return URLs and credential cleanup inside the deployed app base. */
export function coreCallbackPath(base='/') {
 if(!base.startsWith('/')||base.startsWith('//')||/[?#\\]/.test(base))throw new Error('INVALID_BASE_PATH');
 return `${base.endsWith('/')?base:base+'/'}winwin/core/callback`;
}
export function coreCallbackUrl(origin:string,base='/') { return new URL(coreCallbackPath(base),origin).href; }

export function isCoreCallbackRoute(path:string){return ['/winwin/core/callback','/winwin/core/callback.html','/winwin/core/callback/'].includes(path);}

export type ConfirmationReturn = { kind: 'confirmation'; accessToken: string | null } | { kind: 'error' } | null;
/** Capture before Auth SDK initialization so confirmation credentials never become a persisted session. */
export function captureConfirmationReturn(location: { href: string }, history: Pick<History, 'replaceState'>, base='/'): ConfirmationReturn {
 const url=new URL(location.href);
 const path=url.pathname.startsWith(base)?'/'+url.pathname.slice(base.endsWith('/')?base.length:base.length+1):'';
 if(!isCoreCallbackRoute(path))return null;
 const hash=new URLSearchParams(url.hash.slice(1));
 if(url.searchParams.has('error')||hash.has('error')){history.replaceState(null,'',coreCallbackPath(base));return {kind:'error'};}
 // Recovery remains with the SDK, whose PASSWORD_RECOVERY event restricts it to resetting a password.
 if(hash.get('type')==='recovery'){
  if(url.search){history.replaceState(null,'',coreCallbackPath(base));return {kind:'error'};}
  return null;
 }
 if(hash.has('access_token')||url.searchParams.has('code')){
  const accessToken=['signup','email'].includes(hash.get('type')??'')?hash.get('access_token'):null;
  history.replaceState(null,'',coreCallbackPath(base));
  return {kind:'confirmation',accessToken};
 }
 return null;
}

export function isRecoveryCallback(url: URL, base='/') {
 const path=url.pathname.startsWith(base)?'/'+url.pathname.slice(base.endsWith('/')?base.length:base.length+1):'';
 return url.search==='' && isCoreCallbackRoute(path) && new URLSearchParams(url.hash.slice(1)).get('type')==='recovery';
}
