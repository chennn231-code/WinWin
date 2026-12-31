import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from 'react';

// Care text stays in this mounted app instance only. Never serialize this store.
export class MemoryDrafts {
  private values = new Map<string, Record<string, string | string[]>>();
  private capabilities = new Map<string,string>();
  private baselines = new WeakMap<HTMLFormElement,Record<string,string | string[]>>();
  private justSaved = new WeakSet<HTMLFormElement>();
  private forms = new Map<string, HTMLFormElement>();
  private owner: string | null = null;
  private identity: string | null = null;
  private authority: string | null = null;
  guard(account: string | null, phase: string, identity: string | null, authority?: string, denied = false) {
    if (account !== this.owner || denied || ['SIGNED_OUT','LOCKED','PASSWORD_RECOVERY','ENROLLMENT_REQUIRED','RECOVERY_REQUIRED','CONFIRMATION'].includes(phase)) {
      this.clear(); this.identity = null; this.authority = null;
    }
    this.owner = account;
    if (phase === 'READY') {
      if ((this.identity && this.identity !== identity) || (this.authority && this.authority !== authority)) this.clear();
      this.identity = identity; this.authority = authority ?? null;
    }
  }
  confirmCapabilities(scope:string, signature:string) {
    const previous=this.capabilities.get(scope);
    if(previous && previous!==signature)this.clear();
    this.capabilities.set(scope,signature);
  }
  clear() { this.capabilities.clear(); this.values.clear(); for (const form of this.forms.values()) {form.reset();this.justSaved.add(form);} }
  private read(form: HTMLFormElement) {
    const fields: Record<string,string | string[]> = {};
    for (const input of Array.from(form.elements)) {
      if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement || input instanceof HTMLSelectElement) || !input.name) continue;
      if(input instanceof HTMLInputElement && ['password','file','hidden'].includes(input.type))continue;
      if(input instanceof HTMLInputElement && ['radio','checkbox'].includes(input.type)) {
        const selected=fields[input.name]??[];
        if(Array.isArray(selected)){if(input.checked)selected.push(input.value);fields[input.name]=selected;}
      } else fields[input.name]=input.value;
    }
    return fields;
  }
  save(key: string, form: HTMLFormElement) {
    this.justSaved.delete(form);
    const fields=this.read(form), baseline=this.baselines.get(form)??{};
    const changed=Object.fromEntries(Object.entries(fields).filter(([name,value])=>JSON.stringify(value)!==JSON.stringify(baseline[name])));
    if(Object.keys(changed).length)this.values.set(key,changed);else this.values.delete(key);
  }
  capture() { for (const [key, form] of this.forms) if(!this.justSaved.has(form))this.save(key, form); }
  mount(key: string, form: HTMLFormElement) {
    this.forms.set(key, form);
    this.baselines.set(form,this.read(form));
    const draft = this.values.get(key);
    if (draft) for (const input of Array.from(form.elements)) {
      if ((input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement || input instanceof HTMLSelectElement) && Object.hasOwn(draft,input.name)) {
        const value=draft[input.name];
        if(input instanceof HTMLInputElement && ['radio','checkbox'].includes(input.type)) input.checked=Array.isArray(value)&&value.includes(input.value);
        else if(typeof value==='string')input.value=value;
      }
    }
    if(draft&&Object.values(draft).some(value=>Array.isArray(value)?value.length>0:value.trim()!=='')) { const disclosure=form.closest('details');if(disclosure)disclosure.open=true; }
    return () => { if (this.forms.get(key) === form) this.forms.delete(key); };
  }
  saved(key: string) { this.values.delete(key); const form=this.forms.get(key);if(form){form.reset();this.justSaved.add(form);} }
}
const DraftContext = createContext<{store:MemoryDrafts;scope:string} | null>(null);
export function DraftScope({store,scope,children}:{store:MemoryDrafts;scope:string;children:ReactNode}) {
  return <DraftContext.Provider value={{store,scope}}>{children}</DraftContext.Provider>;
}
export function useFormDraft(id: string) {
  const context = useContext(DraftContext), ref = useRef<HTMLFormElement>(null);
  const key = context ? JSON.stringify([context.scope,id]) : id;
  useLayoutEffect(() => { if (ref.current && context) return context.store.mount(key,ref.current); },[context?.store,key]);
  return {ref, key, capture:() => { if(ref.current) context?.store.save(key,ref.current); }, saved:() => context?.store.saved(key)};
}
export function isDefiniteDraftDenial(error: unknown) {
  const code = error instanceof Error ? error.message : '';
  return code.startsWith('WINWIN_') && !['WINWIN_INVALID_INPUT','WINWIN_INVALID_RESPONSE','WINWIN_RECIPIENT_NOT_READY','WINWIN_INVITATION_NOT_ELIGIBLE','WINWIN_INVITATION_WITHDRAWN','WINWIN_PREVIEW_EXPIRED','WINWIN_UPGRADE_SOURCE_NOT_ELIGIBLE'].includes(code) && !code.includes('CONFLICT');
}
