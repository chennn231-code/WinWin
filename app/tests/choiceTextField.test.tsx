// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {ChoiceTextField} from '../src/components/ChoiceTextField';
import {DraftScope,MemoryDrafts,useFormDraft} from '../src/core-mvp/memoryDrafts';
let root:Root,host:HTMLDivElement,store:MemoryDrafts;const submit=vi.fn();
function Form({disabled=false,choices=['本人觀察','家人告知']}:{disabled?:boolean;choices?:string[]}){const draft=useFormDraft('source');return <form ref={draft.ref} onInput={draft.capture} onSubmit={e=>{e.preventDefault();submit(new FormData(e.currentTarget).get('source'));draft.saved();}}><fieldset disabled={disabled}><ChoiceTextField label="資訊來源" name="source" maxLength={200} choices={choices}/><button type="submit">保存</button></fieldset></form>;}
beforeEach(()=>{Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});submit.mockReset();store=new MemoryDrafts();host=document.createElement('div');document.body.append(host);root=createRoot(host);});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();});
const input=()=>host.querySelector('input')!;
const button=(label:string)=>[...host.querySelectorAll('button')].find(b=>b.textContent===label)!;
const click=async(label:string)=>act(async()=>button(label).click());
const render=async(scope='a',disabled=false,choices?:string[])=>act(async()=>root.render(<DraftScope store={store} scope={scope}><Form disabled={disabled} choices={choices}/></DraftScope>));
async function type(value:string){await act(async()=>{input().value=value;input().dispatchEvent(new Event('input',{bubbles:true}));});}
it('fills a routine choice without submitting and retains it across a remount',async()=>{await render();await click('本人觀察');expect(input().value).toBe('本人觀察');expect(submit).not.toHaveBeenCalled();await act(async()=>root.render(null));await render();expect(input().value).toBe('本人觀察');await click('家人告知');expect(input().value).toBe('家人告知');});
it('requires explicit replacement of custom text and allows keeping it',async()=>{await render();await type('妹妹電話告知');await click('家人告知');expect(input().value).toBe('妹妹電話告知');expect(host.textContent).toContain('已保留你寫的內容');await click('保留原內容');expect(input().value).toBe('妹妹電話告知');await click('家人告知');await click('改用這個');expect(document.activeElement).toBe(button('家人告知'));expect(input().value).toBe('家人告知');expect(submit).not.toHaveBeenCalled();});
it('clears a saved field and any pending choice without reviving another scope draft',async()=>{await render();await type('自訂來源');await click('家人告知');await click('保存');expect(submit).toHaveBeenCalledWith('自訂來源');expect(input().value).toBe('');expect(host.textContent).not.toContain('改用這個');await act(async()=>root.render(null));await render('b');expect(input().value).toBe('');await act(async()=>root.render(null));await render();expect(input().value).toBe('');});
it('does not truncate oversized choices or allow disabled forms to fill values',async()=>{await render('a',false,['字'.repeat(201)]);expect(host.querySelectorAll('.text-choice-options button')).toHaveLength(0);await render('a',true);await click('本人觀察');expect(input().value).toBe('');});
