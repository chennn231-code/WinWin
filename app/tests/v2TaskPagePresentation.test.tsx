// @vitest-environment jsdom
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import {it,expect} from 'vitest';
import {PrototypeProvider} from '../src/v2/state/PrototypeProvider';
import {PrototypeActionsPage} from '../src/v2/pages/PrototypeActionsPage';
function view(hash=''){
 const html=renderToStaticMarkup(<MemoryRouter initialEntries={['/v2/prototype/cases/demo-case/actions'+hash]}><PrototypeProvider><Routes><Route path="/v2/prototype/cases/:caseId/actions" element={<PrototypeActionsPage/>}/></Routes></PrototypeProvider></MemoryRouter>);
 return new DOMParser().parseFromString(html,'text/html');
}
it('keeps the current work operation visible while secondary details start closed',()=>{
 const doc=view(),card=doc.getElementById('action-action-meal-followup')!;
 expect(card).not.toBeNull();expect(card.querySelector('details')?.open).toBe(false);
 const operation=[...card.querySelectorAll('button')].find(e=>e.textContent==='標示處理完成');expect(operation).toBeDefined();expect(operation?.closest('details')).toBeNull();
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
