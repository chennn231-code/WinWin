/** Fixed Pages subsite; never carry authentication parameters through the demo fallback. */
export const FORMAL_BASE='/WinWin/app/';
export const FORMAL_ROUTE_KEY='winwin-formal-case-route';
export function safeFormalCasePath(value:unknown):string|null {
 if(typeof value!=='string')return null;
 return /^\/winwin\/core\/cases\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)?value:null;
}
export function restoreFormalCaseRoute(){
 let saved:string|null=null;try{saved=sessionStorage.getItem(FORMAL_ROUTE_KEY);sessionStorage.removeItem(FORMAL_ROUTE_KEY);}catch{return;}
 const path=safeFormalCasePath(saved);
 if(path&&[FORMAL_BASE,FORMAL_BASE+'winwin/core',FORMAL_BASE+'winwin/core/'].includes(location.pathname)&&!location.search&&!location.hash)history.replaceState(null,'',FORMAL_BASE.slice(0,-1)+path);
}
export const formal404RedirectScript=`(function(){
 var base='/WinWin/app/';if(location.pathname.indexOf(base)!==0)return;window.__winwinFormalRedirect=true;
 var match=/^\\/WinWin\\/app\\/winwin\\/core\\/cases\\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\\/?$/i.exec(location.pathname);
 try{sessionStorage.removeItem('winwin-formal-case-route');if(match&&!location.search&&!location.hash)sessionStorage.setItem('winwin-formal-case-route','/winwin/core/cases/'+match[1]);}catch(e){}
 location.replace(base+'winwin/core');
})();`;
