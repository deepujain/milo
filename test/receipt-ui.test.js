import test from 'node:test';
import assert from 'node:assert/strict';
import {createReceiptUI,outputState,TEAR_ANIM_MS} from '../public/receipt-ui.js';
import {printJob,jobPhase} from '../public/receipt.js';

test('Share and Download wait for the tear-off animation to finish',()=>{
  const job=printJob({rows:6,now:0}),printed=job.warm+job.total,torn=printed+job.tearAfter;
  const at=(t,after)=>outputState(jobPhase(job,t),after);
  assert.equal(outputState(null).shown,false);
  for(const t of [0,job.warm+1,printed,torn-1])assert.equal(at(t).shown,false,`hidden at ${t} ms`);
  assert.deepEqual(at(torn),{shown:false,since:0,wait:TEAR_ANIM_MS});
  assert.deepEqual(at(torn+TEAR_ANIM_MS+250),{shown:true,since:250,wait:null});
  assert.equal(at(torn,0).shown,true,'reduced motion shows them as soon as the paper is torn');
});

// A headless host: enough document and window for html() and the click handler, no DOM.
const oneItem=async()=>({items:[{repo:'o/r',number:1,title:'One',mergedAt:new Date().toISOString(),additions:1,deletions:0}]});
function machine(fetchMerged=oneItem){
  let click=null,range='today',out='';
  const doc={hidden:false,head:{append(){}},querySelector:()=>null,addEventListener:(type,fn)=>{if(type==='click')click=fn;}};
  const win={addEventListener(){},requestAnimationFrame:()=>1,scrollBy(){},innerHeight:800};
  const ui=createReceiptUI({doc,win,storage:null,styles:false,chrome:{},reducedMotion:()=>false,
    getRange:()=>range,setRange:r=>{range=r;},requestRender:()=>{out=ui.html();},
    fetchMerged});
  const press=(rc,value)=>click({target:{closest:sel=>sel==='[data-rc]'?{dataset:{rc,value},disabled:false,closest:s=>s==='.receipt-stage'?{}:null}:null}});
  const button=rc=>ui.html().match(new RegExp(`<button[^>]*data-rc="${rc}"[^>]*>`))?.[0]||'';
  const hidden=rc=>{const b=button(rc);return /is-hidden/.test(b)&&/ disabled/.test(b)&&/ inert/.test(b);};
  return {ui,press,button,hidden,get out(){return out;}};
}

test('the toolbar hides Share and Download until a print is torn off, then again for a new range',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:Date.UTC(2026,8,30,17)});
  const m=machine();
  await m.ui.load('today');
  assert.ok(m.hidden('share')&&m.hidden('download'),'hidden before PRINT');
  assert.doesNotMatch(m.button('record'),/rc-out|disabled/,'Record stays available');
  assert.doesNotMatch(m.ui.html(),/rc-pill|is-gathered/,'no pill before PRINT');
  m.press('printKey');
  assert.ok(m.hidden('share'),'hidden while warming');
  const gathered=m.ui.html();
  assert.match(gathered,/rc-island is-gathered/);assert.match(gathered,/class="receipt-controls" inert aria-hidden="true"/,'collapsed controls take no focus or clicks');
  const pill=gathered.match(/<div class="rc-pill"[\s\S]*?<\/div>/)[0];
  assert.match(pill,/role="status"/);assert.match(pill,/<span style="position:absolute;width:1px;[^"]*">Printing the receipt<\/span>/,'status is for screen readers only');
  assert.equal(pill.replace(/<span style="position:absolute[^"]*">[^<]*<\/span>/,'').replace(/<[^>]+>/g,'').trim(),'','the pill shows no words');
  const job=printJob({rows:1,now:0}),walk=ms=>{for(let x=0;x<ms;x+=100)t.mock.timers.tick(100);};
  walk(job.warm+1000);
  assert.match(m.out,/rm-printing|rm-ready/);assert.ok(m.hidden('download'),'hidden while printing');
  walk(20000);
  assert.match(m.out,/is-torn/);
  assert.match(m.out,/rc-island is-bubbled/);assert.doesNotMatch(m.out,/class="receipt-controls" inert/,'bubbled back out after the tear-off');
  assert.doesNotMatch(m.out,/Printing the receipt|role="status">/,'no pill status once expanded');
  const share=m.button('share');
  assert.match(share,/is-shown/);assert.doesNotMatch(share,/ disabled| inert|aria-hidden/);
  assert.match(m.button('download'),/--rc-i:1/,'Download follows Share');
  m.press('range','week');
  assert.ok(m.hidden('share')&&m.hidden('download'),'hidden again for a new range');
  assert.doesNotMatch(m.ui.html(),/rc-pill|is-gathered|is-bubbled/,'a new range starts with plain controls');
});

test('a failed print bubbles the controls back out once the VOID slip is printed',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:Date.UTC(2026,8,30,17)});
  const m=machine(async()=>{throw new Error('GitHub could not be reached.');});
  await m.ui.load('today');
  m.press('printKey');
  assert.match(m.out,/is-gathered/);
  for(let x=0;x<12000;x+=100)t.mock.timers.tick(100);
  assert.match(m.out,/rm-(ready|error)|is-torn/);assert.match(m.out,/rc-island is-bubbled/);
  assert.ok(m.hidden('share'),'nothing to share from a VOID slip');
});
