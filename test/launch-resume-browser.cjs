// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Fixture API only: no live commands or PR operations can leave this browser.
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
  const at=n=>new Date(Date.now()-n*60000).toISOString(),project={id:'example--project',repo:'example/project',name:'Fixture project',provider:'github',observedAt:at(1)};
  const saved={id:'saved',kind:'command',action:'launch',issueTask:'implement',issueUrls:['https://github.com/example/project/issues/694'],scope:[project.repo],prIds:[],status:'interrupted',error:'Local service stopped.',agent:'codex',startedAt:at(60),finishedAt:at(50),progress:[{stage:'checks',text:'Testing locally',at:at(51)}],output:''};
  const state={projects:[project],prs:[],runs:[saved],settings:{},monitor:{prs:{}},events:[],batches:[],celebrations:[],capabilities:{issueRecovery:true}};
  let reloading=true,blocker=false,polls=0;
  await page.route('**/api/**',async route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   if(req.method()==='POST'&&path==='/api/commands'){
    const data=req.postDataJSON();writes.push(data);
    if(reloading)return route.fulfill({status:503,json:{error:'Warp Speed is waiting for active runs to finish before reloading. Try again after it reloads.'}});
    if(blocker)return route.fulfill({status:507,json:{diskHold:true,error:'Not enough disk space to resume.'}});
    const next={...saved,id:'resumed',status:'running',finishedAt:undefined,error:undefined,resumeRunId:saved.id,resumeRequestId:data.resumeRequestId,startedAt:at(0)};
    state.runs.unshift(next);return route.fulfill({status:202,json:next});
   }
   if(path==='/api/state')return route.fulfill({json:state});
   if(path==='/api/dev/busy'){polls++;return route.fulfill({json:{busy:true,runs:1,reloading}});}
   if(path==='/api/issues/qa')return route.fulfill({json:{}});
   if(path==='/api/tidy')return route.fulfill({json:{plans:[]}});
   return route.fulfill({json:{}});
  });
  const url=`${process.env.BASE_URL||'http://localhost:4317'}/?page=workspace&project=example/project&tab=issues`;
  await page.goto(url);const button=page.locator('[data-do=resumeLaunch][data-id=saved]').first();
  await button.waitFor();assert.equal(await button.innerText(),'Resume');
  assert.equal(await page.getByRole('button',{name:/Restart/}).count(),0);
  await button.click();await page.getByText('Resume queued. It will start automatically after the update.',{exact:true}).waitFor();
  assert.equal(writes.length,1);assert.equal(await button.isDisabled(),true);assert.equal(await button.innerText(),'Resume queued');
  assert.equal(await page.getByText(/Try again after it reloads/).count(),0,'reload is not a red error');
  if(process.env.QUEUED_SCREENSHOT)await page.screenshot({path:process.env.QUEUED_SCREENSHOT,fullPage:true});
  const key=writes[0].resumeRequestId;assert.match(key,/^[a-f0-9-]{36}$/);
  await page.reload();await page.locator('[data-do=resumeLaunch][data-id=saved][disabled]').first().waitFor();
  await page.waitForFunction(()=>sessionStorage.getItem('warpspeed-pending-resumes')!==null);
  assert.equal(writes.length,1,'page restoration polls without POSTing during the hold');
  reloading=false;await page.reload();await page.getByText('Resuming saved work.',{exact:true}).waitFor();
  assert.equal(writes.length,2);assert.equal(writes[1].resumeRequestId,key);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('warpspeed-pending-resumes')),null);
  assert.ok(polls>0);assert.deepEqual(errors,[]);
  // Genuine admission errors are still shown and leave Resume enabled.
  state.runs=[saved];blocker=true;await page.reload();await button.waitFor();await button.click();
  await page.getByText('Not enough disk space to resume.',{exact:true}).waitFor();
  assert.equal(await button.isDisabled(),false);assert.equal(await button.innerText(),'Resume');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('warpspeed-pending-resumes')),null);
  assert.deepEqual(errors,[]);
  if(process.env.SCREENSHOT)await page.screenshot({path:process.env.SCREENSHOT,fullPage:true});
  console.log('PASS: one Resume, queued through server/page reload, stable request identity, automatic start, genuine blockers remain visible.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
