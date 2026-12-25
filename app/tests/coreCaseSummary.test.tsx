import {expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {CaseSummary,compareEventTime} from '../src/core-mvp/CaseSummary';

it('counts open questions separately from completed work and counts each eligible action once',()=>{
 const flags={can_accept:false,can_start:false,can_complete:false};
 const html=renderToStaticMarkup(<CaseSummary questions={[{state:'OPEN'},{state:'RESOLVED'}]}
 actions={[{state:'COMPLETED',...flags},{state:'NEEDS_REASSIGNMENT',...flags},
 {state:'ASSIGNED',...flags,can_accept:true,can_start:true},{state:'IN_PROGRESS',...flags,can_complete:true}]}/>);
 expect(html).toContain('待確認問題</span><strong>1');
 expect(html).toContain('我可處理的工作</span><strong>2');
 expect(html).toContain('需重新指派</span><strong>1');
});
it('keeps zero counts and navigation targets',()=>{
 const html=renderToStaticMarkup(<CaseSummary questions={[]} actions={[]}/>);
 expect(html.match(/<strong>0/g)).toHaveLength(3);
 expect(html).toContain('href="#core-actions"');
 expect(html).toContain('href="#core-questions"');
});
it('orders by actual instant across offsets',()=>{
 expect(compareEventTime({at:'2026-12-24T08:01:00+08:00'},{at:'2026-12-24T01:00:00Z'})).toBeLessThan(0);
});
it('puts unreadable times last without changing ties',()=>{
 expect(compareEventTime({at:''},{at:'2026-12-24T01:00:00Z'})).toBe(1);
 expect(compareEventTime({at:''},{at:''})).toBe(0);
});
