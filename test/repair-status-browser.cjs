// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// All API writes and live events are blocked. This exercises dashboard rendering only.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   window.EventSource=class extends EventTarget{static OPEN=1;readyState=1;constructor(){super();setTimeout(()=>this.dispatchEvent(new Event('open')),0);}close(){}};
  });
  const at=n=>new Date(Date.now()-n*60000).toISOString();
  const project={id:'fixture',repo:'example/project',name:'Fixture project',provider:'github'};
  const prs=Array.from({length:5},(_,i)=>({id:'p'+(i+1),number:i+1,repo:project.repo,url:`https://github.com/${project.repo}/pull/${i+1}`,title:'Fixture '+(i+1),state:'OPEN',isDraft:false,author:{login:'fixture'},createdAt:at(40),updatedAt:at(1),headRefOid:'h'+(i+1),baseRefName:'main',mergeable:'MERGEABLE',statusCheckRollup:[],reviews:[],comments:[],readiness:{head:'h'+(i+1),state:'blocked',rows:[]}}));
  prs[4].readiness.state='handoff';
  prs[4].reviewDecision='REVIEW_REQUIRED';
  const goal=(n,status)=>({id:'g'+n,kind:'command',action:'goal',prIds:['p'+n],scope:[project.repo],agent:'codex',status,startedAt:at(20),...(status==='completed'?{finishedAt:at(10),goal:{end:{kind:n===5?'rfr':'blocked',head:'h'+n,reason:n===5?'Ready for review':'Local validation incomplete',owner:n===5?'reviewer':'you'}}}:{})});
  const state={projects:[project],prs,runs:[{id:'read',kind:'nudge',action:'nudge',prIds:['p3'],scope:[project.repo],status:'running',startedAt:at(2)},...prs.map((_,i)=>goal(i+1,i<2?'running':'completed'))],batches:[],events:[],settings:{priorityRepairOnly:true,priorityRepairScope:'hot',quotaProtection:{priorityProjects:[project.id]}},monitor:{on:true,prs:Object.fromEntries(prs.map(p=>[p.id,{state:'working',seenAt:at(30)}]))},diskPressure:{blocked:false,deferred:[{projects:['other'],prs:[{repo:'other/repo',number:10}]}]},celebrations:[],capabilities:{}};
  for(const id of ['p3','p4'])state.monitor.prs[id]={state:'held',seenAt:at(1),checkedAt:at(1),reason:'Repair still needs qualification',hold:'Read allowance used',retryAt:at(-60)};
  await page.route('**/api/**',route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   if(req.method()!=='GET'){writes.push(path);return route.abort();}
   if(path==='/api/state')return route.fulfill({json:state});
   if(path==='/api/events')return route.abort();
   if(path==='/api/tidy')return route.fulfill({json:{plans:[]}});
   if(path==='/api/usage')return route.fulfill({json:{usd:0,tokens:0,runs:0,models:[]}});
   return route.fulfill({json:{}});
  });
  await page.goto(`${process.env.BASE_URL||'http://localhost:4317'}/?page=projects`);
  await page.locator('[data-flow=repair]').waitFor();
  assert.equal(await page.locator('.hero-gem').filter({hasText:'agents running'}).locator('strong').innerText(),'3');
  assert.equal(await page.locator('[data-flow=repair] .flow-head strong').innerText(),'2','read-only Shepherd diagnosis is not Repair');
  assert.deepEqual(await page.locator('[data-flow=repair] .on-chip > span:last-child').allTextContents(),['#1','#2']);
  assert.equal(await page.locator('.hero-gem').filter({hasText:'stalled'}).locator('strong').innerText(),'2','completed local blockers replace stale working states');
  assert.equal(await page.locator('[data-flow=ready] .flow-head strong').innerText(),'1');
  assert.doesNotMatch(await page.locator('[data-flow=repair]').innerText(),/Priority PR repair focus/,'repair focus text is removed from the tile');
  assert.doesNotMatch(await page.locator('[data-flow=repair]').innerText(),/retries? held|eligible/i,'retry scheduling details stay out of the repair summary');
  assert.doesNotMatch(await page.locator('[data-flow=repair]').innerText(),/disk space/i,'a different PR disk deferral does not describe running Repair');
  Object.assign(state.runs.find(r=>r.id==='g2'),{goal:{state:'waiting',waitingFor:'Waiting for fork proof 123'}});
  await page.reload();await page.locator('[data-flow=repair]').waitFor();
  assert.equal(await page.locator('.hero-gem').filter({hasText:'agents running'}).locator('strong').innerText(),'2','one Repair and one diagnosis execute; the hosted wait owns no model process');
  assert.equal(await page.locator('[data-flow=repair] .flow-head strong').innerText(),'1');
  assert.deepEqual(await page.locator('[data-flow=repair] .on-chip > span:last-child').allTextContents(),['#1']);
  assert.equal(state.runs.find(r=>r.id==='g2').status,'running','waiting keeps its lifecycle lock');
  state.runs=state.runs.map(r=>r.status==='running'?{...r,status:'completed',finishedAt:at(0)}:r);
  await page.reload();await page.locator('[data-flow=repair]').waitFor();
  assert.equal(await page.locator('.hero-gem').filter({hasText:'agents running'}).locator('strong').innerText(),'0');
  assert.equal(await page.locator('[data-flow=repair] .flow-head strong').innerText(),'0');
  assert.equal(await page.locator('.hero-gem').filter({hasText:'stalled'}).locator('strong').innerText(),'2','zero workers does not hide unfinished retry-held repairs');
  const external={id:'external',repo:'owner/external',name:'External project'};
  state.projects.push(external);state.settings.projectPriorities={external:'hot'};state.settings.externalStorage={volume:'/Volumes/TimeMachine'};
  state.prs.push({...prs[0],id:'external-pr',repo:external.repo,executionHold:{kind:'storage',head:prs[0].headRefOid,reason:'External project storage is unavailable. Reconnect its drive; Warp Speed keeps the project paused and does not clone it internally.'}});
  await page.reload();await page.locator('[data-flow=repair]').waitFor();
  assert.match(await page.locator('[data-flow=repair]').innerText(),/External projects paused\. Reconnect TimeMachine\./,'zero running does not imply the repair queue is empty');
  delete state.prs.at(-1).executionHold;
  await page.reload();await page.locator('[data-flow=repair]').waitFor();
  assert.doesNotMatch(await page.locator('[data-flow=repair]').innerText(),/Reconnect TimeMachine/,'the note clears after storage recovery');
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  if(process.env.SCREENSHOT)await page.screenshot({path:process.env.SCREENSHOT,fullPage:true});
  console.log('PASS: worker/Repair counts agree; 2 retry-held failures stay stalled with zero workers; retry scheduling details stay out of the summary.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
