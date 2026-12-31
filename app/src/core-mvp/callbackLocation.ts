/** Keep Auth return URLs and credential cleanup inside the deployed app base. */
export function coreCallbackPath(base='/') {
 if(!base.startsWith('/')||base.startsWith('//')||/[?#\\]/.test(base))throw new Error('INVALID_BASE_PATH');
 return `${base.endsWith('/')?base:base+'/'}winwin/core/callback`;
}
export function coreCallbackUrl(origin:string,base='/') { return new URL(coreCallbackPath(base),origin).href; }

export function isCoreCallbackRoute(path:string){return ['/winwin/core/callback','/winwin/core/callback.html','/winwin/core/callback/'].includes(path);}
