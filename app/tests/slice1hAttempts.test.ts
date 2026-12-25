import { describe, expect, it } from 'vitest';
import { clearReassignmentAttempts, newReassignmentAttempt, readReassignmentAttempt, reassignmentStorageKey, removeReassignmentAttempt, storeReassignmentAttempt } from '../src/slice1h/reassignmentAttempts';
import panelSource from '../src/slice1h/ActionResponsibilityPanel.tsx?raw';
import assignmentSource from '../src/slice1c/ActionAssignmentPanel.tsx?raw';
import providerSource from '../src/slice1b/Slice1BProvider.tsx?raw';
const id=(n:number)=>`b2000000-0000-4000-8000-00000000000${n}`;
const command={selector:{identityId:id(1),caseId:id(2)},actionId:id(3),cycleId:id(4),expectedVersion:3,assigneeIdentityId:id(5),assigneeMembershipId:id(6)};
function storage() {
  const data=new Map<string,string>();
  return {get length(){return data.size;},key:(index:number)=>[...data.keys()][index]??null,getItem:(key:string)=>data.get(key)??null,
    setItem:(key:string,value:string)=>{data.set(key,value);},removeItem:(key:string)=>{data.delete(key);}};
}
describe('reassignment UI retry and isolation',()=>{
  it('scopes retry by account, selected Identity, Case and Action, not current leaf',()=>{
    const key=reassignmentStorageKey(id(7),command);
    const changedLeaf={...command,cycleId:id(8)};
    expect(reassignmentStorageKey(id(7),changedLeaf)).toBe(key);
    for(const changed of [reassignmentStorageKey(id(8),command),reassignmentStorageKey(id(7),{...command,actionId:id(8)}),
      reassignmentStorageKey(id(7),{...command,selector:{...command.selector,identityId:id(8)}}),reassignmentStorageKey(id(7),{...command,selector:{...command.selector,caseId:id(8)}})]) expect(changed).not.toBe(key);
  });
  it('persists only opaque selectors/CAS/key and reconstructs original retry after leaf change',()=>{
    const store=storage(),key=reassignmentStorageKey(id(7),command),attempt=newReassignmentAttempt(command);
    store.setItem(key,JSON.stringify(attempt)); expect(readReassignmentAttempt(store,key)).toEqual(attempt);
    expect(Object.keys(attempt).sort()).toEqual(['assigneeIdentityId','assigneeMembershipId','cycleId','expectedVersion','key']);
    expect(attempt.cycleId).toBe(command.cycleId); expect(attempt.expectedVersion).toBe(3);
  });
  it('fails malformed, extra-payload, wrong-version and non-UUID metadata closed',()=>{
    const store=storage(),attempt=newReassignmentAttempt(command);
    for(const value of ['bad JSON','null','[]',JSON.stringify({...attempt,expectedVersion:4}),JSON.stringify({...attempt,cycleId:'raw'}),JSON.stringify({...attempt,displayName:'private'}),JSON.stringify({...attempt,key:null})]) {
      store.setItem('key',value); expect(readReassignmentAttempt(store,'key')).toBeNull();
    }
  });
  it('logout clears all reassignment metadata, not unrelated storage',()=>{
    const store=storage(); store.setItem(reassignmentStorageKey(id(7),command),'metadata'); store.setItem(reassignmentStorageKey(id(8),command),'metadata'); store.setItem('other','keep');
    clearReassignmentAttempts(store); expect(store.length).toBe(1); expect(store.getItem('other')).toBe('keep');
  });
  it('restricted storage cannot prevent account cleanup',()=>{
    const store=storage(); store.key=()=>{throw new Error('restricted');}; store.setItem('key','value'); expect(()=>clearReassignmentAttempts(store)).not.toThrow();
  });
  it('writes a strict allowlist even when a runtime value has extra payload',()=>{
    const store=storage(),attempt=newReassignmentAttempt(command),withPayload={...attempt,displayName:'not persisted'};
    expect(storeReassignmentAttempt(store,'key',withPayload)).toBe(true); expect(store.getItem('key')).not.toContain('displayName');
    expect(readReassignmentAttempt(store,'key')).toEqual(attempt);
  });
  it('failed persistence prevents sending; failed removal does not throw',()=>{
    const store=storage();store.setItem=()=>{throw new Error('restricted');};store.removeItem=()=>{throw new Error('restricted');};
    expect(storeReassignmentAttempt(store,'key',newReassignmentAttempt(command))).toBe(false);expect(()=>removeReassignmentAttempt(store,'key')).not.toThrow();
    expect(panelSource.indexOf('if (!storeReassignmentAttempt')).toBeLessThan(panelSource.indexOf('await repository.reassign'));
  });
  it('is default-off/lazy and refreshes server facts without optimistic responsibility',()=>{
    expect(assignmentSource).toContain("VITE_ENABLE_WINWIN_SLICE_1H === 'true'");
    expect(assignmentSource).toContain("lazy(() => import('../slice1h/ActionResponsibilityPanel')");
    expect(panelSource).toContain('if (submitting.current || !active.current) return');
    expect(panelSource).toContain('await onReassigned()'); expect(panelSource).not.toContain('setActions(');
    expect(panelSource).toContain('if (!historyOpen) return');
  });
  it('invalidates read/mutation generations and clears metadata on account changes',()=>{
    expect(panelSource).toContain('gate.current.invalidate(); clearReassignmentAttempts()');
    expect(panelSource).toContain('if (!active.current || !gate.current.isCurrent(token)) return');
    expect(providerSource).toContain('writePendingAttempt(null); clearReassignmentAttempts()');
    expect(panelSource).not.toContain('.from(');
  });
});
