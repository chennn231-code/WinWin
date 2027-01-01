import { describe,it,expect,vi } from 'vitest';
import { captureConfirmationReturn, isRecoveryCallback } from '../src/core-mvp/callbackLocation';
const base='/WinWin/app/';
const capture=(suffix:string,path='winwin/core/callback')=>{const history={replaceState:vi.fn()};return{value:captureConfirmationReturn({href:'https://example.test'+base+path+suffix},history,base),history};};
describe('confirmation return before SDK initialization',()=>{
 it('captures confirmation access token and clears all credentials immediately',()=>{const r=capture('#access_token=opaque&refresh_token=private&type=signup');expect(r.value).toEqual({kind:'confirmation',accessToken:'opaque'});expect(r.history.replaceState).toHaveBeenCalledWith(null,'','/WinWin/app/winwin/core/callback');});
 it('keeps recovery credentials for SDK PASSWORD_RECOVERY handling',()=>{const r=capture('#access_token=opaque&type=recovery');expect(r.value).toBeNull();expect(r.history.replaceState).not.toHaveBeenCalled();});
 it('PKCE or unknown token returns cannot assert verification',()=>{expect(capture('?code=opaque').value).toEqual({kind:'confirmation',accessToken:null});expect(capture('#access_token=opaque&type=unknown').value).toEqual({kind:'confirmation',accessToken:null});});
 it('captures errors and clears aliases without accepting a session',()=>{const r=capture('#error=access_denied&error_code=otp_expired','winwin/core/callback.html');expect(r.value).toEqual({kind:'error'});expect(r.history.replaceState).toHaveBeenCalledOnce();});
 it('only permits SDK recovery on the exact callback family',()=>{expect(isRecoveryCallback(new URL('https://example.test/WinWin/app/winwin/core/callback#type=recovery'),base)).toBe(true);expect(isRecoveryCallback(new URL('https://example.test/WinWin/app/winwin/core#type=recovery'),base)).toBe(false);expect(isRecoveryCallback(new URL('https://example.test/WinWin/app/winwin/core/callback#type=signup'),base)).toBe(false);});
 it('rejects mixed query and recovery hash before SDK initialization',()=>{const r=capture('?type=signup#access_token=opaque&type=recovery');expect(r.value).toEqual({kind:'error'});expect(r.history.replaceState).toHaveBeenCalledOnce();expect(isRecoveryCallback(new URL('https://example.test/WinWin/app/winwin/core/callback?type=signup#type=recovery'),base)).toBe(false);});
 it('leaves token-hash verification and noncallback URLs unchanged',()=>{expect(capture('?token_hash=abc&type=email').value).toBeNull();expect(capture('#access_token=opaque&type=signup','winwin/core').history.replaceState).not.toHaveBeenCalled();});
});
