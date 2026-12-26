import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from 'react';

// Care text stays in this mounted app instance only. Never serialize this store.
export class MemoryDrafts {
  private values = new Map<string, Record<string, string>>();
  private capabilities = new Map<string,string>();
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
  clear() { this.capabilities.clear(); this.values.clear(); for (const form of this.forms.values()) form.reset(); }
  save(key: string, form: HTMLFormElement) {
    const fields: Record<string,string> = {};
    for (const input of Array.from(form.elements)) {
      if ((input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement || input instanceof HTMLSelectElement) && input.name && !(input instanceof HTMLInputElement && ['password','file','hidden'].includes(input.type))) fields[input.name] = input.value;
    }
    this.values.set(key, fields);
  }
  capture() { for (const [key, form] of this.forms) this.save(key, form); }
  mount(key: string, form: HTMLFormElement) {
    this.forms.set(key, form);
    const draft = this.values.get(key);
    if (draft) for (const input of Array.from(form.elements)) {
      if ((input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement || input instanceof HTMLSelectElement) && Object.hasOwn(draft,input.name)) input.value = draft[input.name];
    }
    return () => { if (this.forms.get(key) === form) this.forms.delete(key); };
  }
  saved(key: string) { this.values.delete(key); this.forms.get(key)?.reset(); }
}
const DraftContext = createContext<{store:MemoryDrafts;scope:string} | null>(null);
export function DraftScope({store,scope,children}:{store:MemoryDrafts;scope:string;children:ReactNode}) {
  return <DraftContext.Provider value={{store,scope}}>{children}</DraftContext.Provider>;
}
export function useFormDraft(id: string) {
  const context = useContext(DraftContext), ref = useRef<HTMLFormElement>(null);
  const key = context ? JSON.stringify([context.scope,id]) : id;
  useLayoutEffect(() => { if (ref.current && context) return context.store.mount(key,ref.current); },[context?.store,key]);
  return {ref, capture:() => { if(ref.current) context?.store.save(key,ref.current); }, saved:() => context?.store.saved(key)};
}
export function isDefiniteDraftDenial(error: unknown) {
  const code = error instanceof Error ? error.message : '';
  return code.startsWith('WINWIN_') && code !== 'WINWIN_INVALID_INPUT' && !code.includes('CONFLICT');
}
