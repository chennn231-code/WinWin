import {expect,it} from 'vitest';
import {coreCallbackPath,coreCallbackUrl} from '../src/core-mvp/callbackLocation';
it('keeps root hosting callbacks unchanged',()=>expect(coreCallbackUrl('https://example.test')).toBe('https://example.test/winwin/core/callback'));
it('preserves the GitHub Pages base for Auth redirects and URL cleanup',()=>{expect(coreCallbackPath('/WinWin/')).toBe('/WinWin/winwin/core/callback');expect(coreCallbackUrl('https://example.test','/WinWin/')).toBe('https://example.test/WinWin/winwin/core/callback');});
it.each(['//example.test/','https://example.test/','/WinWin/?token=secret','/WinWin/#hash','/WinWin/\\else'])('rejects an invalid configured base without constructing a redirect',base=>expect(()=>coreCallbackPath(base)).toThrow('INVALID_BASE_PATH'));
