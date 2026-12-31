import {expect,it} from 'vitest';
import {coreCallbackPath,coreCallbackUrl,isCoreCallbackRoute} from '../src/core-mvp/callbackLocation';
it('keeps root hosting callbacks unchanged',()=>expect(coreCallbackUrl('https://example.test')).toBe('https://example.test/winwin/core/callback'));
it('preserves the GitHub Pages base for Auth redirects and URL cleanup',()=>{expect(coreCallbackPath('/WinWin/')).toBe('/WinWin/winwin/core/callback');expect(coreCallbackUrl('https://example.test','/WinWin/')).toBe('https://example.test/WinWin/winwin/core/callback');});
it.each(['//example.test/','https://example.test/','/WinWin/?token=secret','/WinWin/#hash','/WinWin/\\else'])('rejects an invalid configured base without constructing a redirect',base=>expect(()=>coreCallbackPath(base)).toThrow('INVALID_BASE_PATH'));

it('supports static callback aliases without accepting arbitrary callback-like paths',()=>{for(const path of ['/winwin/core/callback','/winwin/core/callback.html','/winwin/core/callback/'])expect(isCoreCallbackRoute(path)).toBe(true);for(const path of ['/winwin/core/callback/other','/winwin/core/callback?token=secret','/winwin/core/callback.evil'])expect(isCoreCallbackRoute(path)).toBe(false);});
