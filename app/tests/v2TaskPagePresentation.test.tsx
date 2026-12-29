import { createInitialPrototypeState, selectDemoActor } from '../src/v2/state/prototypeState';
import type { PrototypeState } from '../src/v2/types/prototype';
// @vitest-environment jsdom
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import {it,expect} from 'vitest';
import {PrototypeProvider} from '../src/v2/state/PrototypeProvider';
import {PrototypeActionsPage} from '../src/v2/pages/PrototypeActionsPage';
function view(hash='', initialState?: PrototypeState){
 const html=renderToStaticMarkup(<MemoryRouter initialEntries={['/v2/prototype/cases/demo-case/actions'+hash]}><PrototypeProvider initialState={initialState}><Routes><Route path="/v2/prototype/cases/:caseId/actions" element={<PrototypeActionsPage/>}/></Routes></PrototypeProvider></MemoryRouter>);
 return new DOMParser().parseFromString(html,'text/html');
}
it('keeps the current work operation visible while secondary details start closed',()=>{
 const doc=view(),card=doc.getElementById('action-action-meal-followup')!;
 expect(card).not.toBeNull();expect(card.querySelector('details')?.open).toBe(false);
 const operation=[...card.querySelectorAll('button')].find(e=>e.textContent==='標示處理完成');expect(operation).toBeDefined();expect(operation?.closest('details')?.className).toBe('v2-work-group');expect(operation?.closest('details')?.open).toBe(true);
});
it('opens details for a linked question so timeline navigation remains usable',()=>{
 const doc=view('#question-skin-question');expect(doc.getElementById('question-skin-question')?.closest('details')?.open).toBe(true);
});
it('opens the explicitly linked action without expanding every action',()=>{
 const doc=view('#action-action-meal-followup');expect(doc.getElementById('action-action-meal-followup')?.querySelector('details')?.open).toBe(true);
 expect(doc.getElementById('action-action-skin-check')?.querySelector('details')?.open).toBe(false);
});
it('keeps urgent help reminders outside the collapsed recovery instructions',()=>{
 const doc=view(),card=doc.getElementById('action-action-transport-declined');
 const reminders=[...doc.querySelectorAll('small')].filter(e=>e.textContent?.includes('緊急或立即安全問題'));
 expect(reminders.length).toBeGreaterThan(0);expect(reminders.every(e=>e.closest('details')===null)).toBe(true);
});


it('never labels pending work as an accepted responsibility or a committed deadline',()=>{
 const doc=view(),card=doc.getElementById('action-action-skin-check')!;
 expect(card.textContent).toContain('已邀請陳護理師，還沒有人接手');
 expect(card.textContent).not.toMatch(/承接者|負責人|期限/);
 expect([...card.querySelectorAll('button')].some(button=>button.textContent==='接受並接手')).toBe(false);
});
it('uses recipient wording and offers equally simple accept and decline decisions only to the exact recipient',()=>{
 const state=selectDemoActor(createInitialPrototypeState(),'demo-case',{identityId:'demo-identity-nurse',membershipId:'demo-membership-nurse'},'NURSE');
 const doc=view('',state),card=doc.getElementById('action-action-skin-check')!;
 expect(card.textContent).toContain('等你回覆');
 expect(card.textContent).toContain('接手後，這件事由你負責');
 expect([...card.querySelectorAll('button')].map(button=>button.textContent)).toEqual(expect.arrayContaining(['接受並接手','這次沒辦法']));
});
it('keeps personal notification settings after the work list and emergency guidance outside the disclosure',()=>{
 const doc=view(),settings=[...doc.querySelectorAll('summary')].find(summary=>summary.textContent==='我方便收到提醒的時段')!;
 expect(settings).toBeDefined();
 expect(doc.querySelector('.v2-action-list')!.compareDocumentPosition(settings)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 expect([...doc.querySelectorAll('small')].some(text=>text.textContent?.includes('緊急或立即安全問題')&&!text.closest('details'))).toBe(true);
});
