// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Read-only browser fixture. Every API request is intercepted.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:1000}}),errors=[];let reads=0;
  page.on('pageerror',e=>errors.push(e.message));
  const at=new Date().toISOString(),version='a'.repeat(64),report='Saved report\n\n'+'Verified historical evidence. '.repeat(200)+'END-SAVED-REPORT';
  const message='Saved message\n'+'Full command and message history. '.repeat(100)+'END-SAVED-MESSAGE';
  const run={id:'history',kind:'command',action:'repair',scope:['example/relay'],status:'completed',startedAt:at,finishedAt:at,detailsFile:true,detailsVersion:version,report:'Saved report\n…',output:'Saved report\n…',progress:[{at,stage:'review',kind:'message',text:'Saved message\n…',slim:message.length,preview:true}]};
  const state={projects:[{id:'example--relay',name:'Relay',repo:'example/relay',provider:'github',queueTracked:true,contributionPaused:true,observedAt:at}],prs:[],runs:[run,...Array.from({length:24},(_,i)=>({...run,id:`history-${i}`}))],catalog:{},events:[],celebrations:[],settings:{},batches:[],reviewRequests:[],monitor:{on:true,prs:{},log:[]},capabilities:{}};
  const old=new Date(Date.now()-8*864e5).toISOString();
  state.prs=['OPEN','MERGED'].map((status,i)=>({id:'p'+i,number:i+1,repo:'example/relay',state:status,title:'Test '+i,url:'https://github.com/example/relay/pull/'+(i+1)}));
  state.runs.unshift({...run,id:'expired',status:'failed',startedAt:old,finishedAt:old},
   {id:'wait',kind:'nudge',scope:run.scope,startedAt:at,finishedAt:at,status:'failed',refused:true,output:'**Could not start the agent:** Tests wait for a maintainer to approve running workflows for this fork.'});
  await page.route('**/api/**',route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/api/state')return route.fulfill({json:state});
   if(/^\/api\/runs\/history(?:-\d+)?\/details$/.test(path)){reads++;return route.fulfill({json:{report,output:report,progress:[{at,stage:'review',kind:'message',text:message}],detailsVersion:version}});}
   if(path==='/api/events')return route.fulfill({contentType:'text/event-stream',body:'data: {"type":"connected"}\n\n'});
   if(path==='/api/live')return route.fulfill({json:{items:[]}});
   return route.fulfill({json:{}});
  });
  await page.goto(`${process.env.BASE_URL||'http://localhost:4317'}/?page=activity`);
  const button=page.locator('[data-do="toggleRun"][data-id="history"]');await button.waitFor();assert.equal(reads,0);
  assert.equal(await page.locator('.space-prs').innerText(),'1 PR');
  assert.equal(await page.locator('.space-flag,[data-do="toggleRun"][data-id="expired"]').count(),0);
  assert.match(await page.locator('[data-do="toggleRun"][data-id="wait"]').innerText(),/Maintainer Approval Required/i);
  await page.locator('[data-do="moreActivity"]').click();
  await button.click();await page.getByText(/END-SAVED-REPORT/).waitFor();assert.equal(reads,1,'opening one run fetches only its body');
  await page.locator('.agent-log summary').first().click();await page.getByText(/END-SAVED-MESSAGE/).waitFor();
  for(let i=0;i<24;i++)await page.locator(`[data-do="toggleRun"][data-id="history-${i}"]`).click();
  await page.waitForFunction(()=>document.querySelectorAll('.run-result').length===25);
  await page.waitForTimeout(300);assert.equal(reads,25,'displaying more than the cold-cache limit must not repeatedly evict and fetch visible reports');
  assert.deepEqual(errors,[]);console.log('PASS: full reports and messages load on demand; 25 open runs each fetch once without browser errors.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
