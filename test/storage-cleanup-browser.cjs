// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Run against a local Warp Speed server. API writes are intercepted, so real worktrees stay untouched.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:1100}}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   window.EventSource=class extends EventTarget{static OPEN=1;readyState=1;constructor(){super();setTimeout(()=>this.dispatchEvent(new Event('open')),0);}close(){}};
  });
  const GiB=2**30,offers=[{repo:'idle/project',path:'/fixture/idle/checkout',title:'Project checkout',state:'IDLE_PROJECT',kind:'checkout',bytes:3*GiB,keep:null,verified:true},{repo:'example/project',path:'/fixture/issue-8',title:'issue-8',state:'IDLE',bytes:GiB,keep:'Has uncommitted changes',verified:true}];
  const disk={at:new Date().toISOString(),projects:[{repo:'example/project',checkout:GiB,active:0,older:GiB,cache:0,trees:offers.filter(o=>!o.kind).map(o=>({path:o.path,name:o.title,bytes:o.bytes,kind:'loose'}))},{repo:'idle/project',checkout:3*GiB,active:0,older:0,cache:0,trees:[]}]};
  let remaining=[...offers],legacy=false,holdScan=false,releaseScan;
  await page.route('**/api/**',async route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   if(path==='/api/state')return route.fulfill({json:{projects:[{id:'idle--project',repo:'idle/project',name:'Idle project',provider:'github'}],prs:[{id:'open-pr',repo:'example/project',number:8,state:'OPEN'}],runs:[],batches:[],events:[],settings:{workspaces:{'idle/project':'/fixture/idle/checkout'},externalStorage:{volume:'/Volumes/Fixture'},projectStorage:{'idle/project':{location:'external'}}},storageMoves:{'example/project':{location:'external',phase:'verifying'}},celebrations:[],capabilities:{}}});
   if(path==='/api/storage')return route.fulfill({json:{volumes:[],external:{configured:true,connected:true,volume:'/Volumes/Fixture'},placements:{'idle/project':{location:'external'}},moves:{}}});
   if(path==='/api/tidy')return route.fulfill({json:{plans:[]}});
   if(path==='/api/disk')return route.fulfill({json:disk});
   if(path==='/api/cleanup'){
    if(req.method()==='GET'&&holdScan)await new Promise(resolve=>releaseScan=resolve);
    if(req.method()==='GET')return route.fulfill({json:{offers:remaining,idleProjects:[{repo:'example/project',bytes:GiB,reason:'Has local changes',reclaimable:0}],...(legacy?{}:{checkedAt:new Date().toISOString()}),errors:[]}});
    const body=req.postDataJSON();writes.push(body);
    const removed=remaining.filter(o=>body.safe?!o.keep:body.paths.includes(o.path));remaining=remaining.filter(o=>!removed.includes(o));
    for(const o of removed){const project=disk.projects.find(p=>p.repo===o.repo);if(o.kind==='checkout')project.checkout=0;}
    return route.fulfill({json:{removed,offers:remaining,idleProjects:[{repo:'example/project',bytes:GiB,reason:'Has local changes',reclaimable:0}],checkedAt:new Date().toISOString(),failed:[],freed:removed.reduce((n,o)=>n+o.bytes,0)}});
   }
   if(req.method()!=='GET')return route.abort();
   return route.fulfill({json:{}});
  });
  await page.goto(`${process.env.BASE_URL||'http://localhost:4317'}/?page=resources`);
  await page.getByRole('button',{name:'Storage',exact:true}).click();
  const card=page.locator('.fx-card').filter({hasText:'Project storage'});
  await card.getByRole('button',{name:'Free up space · 3.0 GB',exact:true}).waitFor({timeout:30000});
  const drive=which=>card.locator(`[data-do="diskDrive"][data-drive="${which}"]`),view=which=>card.locator(`[data-do="diskView"][data-view="${which}"]`);
  const amount=()=>card.locator('.fx-head .fx-num').getAttribute('data-to');
  assert.equal(await page.locator('#settings-code>.panel-head h3').innerText(),'Storage');
  assert.equal(await drive('internal').getAttribute('aria-pressed'),'true','storage opens on the Mac, not a combined total');
  assert.equal(await amount(),'2');assert.match(await card.locator('.fx-caption').innerText(),/1 project on this Mac/);
  assert.match(await card.locator('.disk-cleanup-state small').innerText(),/Both drives/);
  assert.equal(await card.locator('.pc-strip').count(),1,'Overview keeps the Orbit usage bar');
  assert.doesNotMatch(await card.locator('.disk-summary').innerText(),/Can be freed/,'external cleanup offers cannot change the internal usage bar');
  assert.deepEqual(await card.locator('.disk-drive-tabs button').allTextContents(),['Internal','External']);
  assert.deepEqual(await card.locator('[data-do="diskView"]').allTextContents(),['Overview','Breakdown'],'cleanup stays in the existing views');
  assert.equal(await card.locator('.disk-cleanup-row').count(),2);
  const protectedFiles=card.locator('details.disk-idle-projects');
  assert.equal(await protectedFiles.getAttribute('open'),null,'protected projects do not fill the page by default');
  await protectedFiles.locator('summary').click();await protectedFiles.getByText('Kept',{exact:true}).waitFor();
  await view('breakdown').click();
  assert.equal(await card.locator('.disk-map').count(),1);
  assert.deepEqual(await card.locator('.disk-group-head').allTextContents(),['project2.0 GB · Mac · 1 open PR · Verifying external move']);
  await drive('external').click();assert.equal(await amount(),'3');
  assert.match(await card.locator('.fx-caption').innerText(),/1 project on Fixture/);
  assert.equal(await view('breakdown').getAttribute('aria-pressed'),'true','the view is preserved when switching drives');
  assert.deepEqual(await card.locator('.disk-group-head').allTextContents(),['project3.0 GB · External · 0 open PRs']);
  assert.equal(await card.locator('.disk-cleanup-row').count(),2,'Breakdown also keeps cleanup controls accessible');
  assert.equal(await protectedFiles.getAttribute('open'),'','expanded reasons survive rerenders');
  await view('overview').click();
  assert.match(await card.locator('.disk-summary').innerText(),/Can be freed/);
  assert.doesNotMatch(await card.locator('.disk-summary').innerText(),/Leftovers/,'internal leftovers cannot change the external usage bar');
  if(process.env.EXTERNAL_SCREENSHOT)await card.screenshot({path:process.env.EXTERNAL_SCREENSHOT,animations:'disabled'});
  await drive('internal').click();assert.equal(await amount(),'2');
  assert.ok((await card.locator('.disk-actions').boundingBox()).y<(await card.locator('.disk-cleanup-list').first().boundingBox()).y,'delete controls appear above the list');
  if(process.env.SCREENSHOT)await card.screenshot({path:process.env.SCREENSHOT,animations:'disabled'});
  assert.match(await card.innerText(),/Git history stays/);
  await card.getByRole('button',{name:'Free up space · 3.0 GB',exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll('.disk-cleanup-row').length===1);
  assert.equal(await amount(),'2','shared cleanup of the external drive leaves the internal measurement alone');
  await drive('external').click();assert.equal(await amount(),'0');
  assert.match(await card.locator('.disk-empty').innerText(),/No project files on Fixture/);
  assert.equal(await card.locator('.disk-map, .disk-summary').count(),0,'an empty drive does not render the other drive’s usage');
  assert.equal(await card.locator('.disk-cleanup').count(),1,'cleanup is still shared when the selected drive is empty');
  assert.deepEqual(writes,[{safe:true}],'one click cleans safe files without a review or confirmation step');
  await page.waitForFunction(()=>!document.querySelector('.disk-progress'));
  await drive('internal').click();
  await card.locator('.disk-cleanup-row').click();
  await drive('external').click();
  assert.equal(await card.locator('.disk-cleanup-row.is-picked').count(),1,'switching drives preserves the shared selection');
  await card.getByRole('button',{name:'Free up 1.0 GB',exact:true}).click();
  await card.getByRole('button',{name:'Confirm: delete 1 folder',exact:true}).waitFor();
  assert.equal(writes.length,1,'local source changes still require explicit discard consent');
  await card.getByRole('button',{name:'Clear',exact:true}).click();
  assert.match(await card.innerText(),/Has uncommitted changes/);
  await page.setViewportSize({width:390,height:844});
  await card.scrollIntoViewIfNeeded();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Cleanup fits a narrow window');
  assert.deepEqual(errors,[]);
  await page.waitForFunction(()=>!document.querySelector('.disk-progress'));
  remaining=[];await card.locator('.disk-cleanup-heading [data-do="cleanupScan"]').click();
  await card.getByText('No removable files. Projects with local work are kept.',{exact:true}).waitFor();
  const emptyDelete=card.getByRole('button',{name:'Free up space',exact:true});
  await emptyDelete.waitFor();assert.equal(await emptyDelete.isEnabled(),true,'the cleanup action remains available to recheck and free files');
  assert.match(await card.innerText(),/No removable files. Projects with local work are kept/);
  assert.equal(writes.length,1,'protected projects cannot be deleted');
  if(process.env.EMPTY_SCREENSHOT)await page.screenshot({path:process.env.EMPTY_SCREENSHOT,clip:await card.boundingBox()});
  holdScan=true;await card.locator('.disk-cleanup-heading [data-do="cleanupScan"]').click();
  await card.getByText('Checking what can be freed…',{exact:true}).waitFor();assert.equal(await emptyDelete.isEnabled(),true,'a scan does not disable cleanup');
  await emptyDelete.click();await page.waitForFunction(()=>document.querySelector('.disk-progress'));
  assert.deepEqual(writes[1],{safe:true},'cleanup can start while the inventory scan is in progress');
  holdScan=false;releaseScan();await page.waitForFunction(()=>!document.querySelector('.disk-progress'));
  legacy=true;await card.locator('.disk-cleanup-heading [data-do="cleanupScan"]').click();
  await card.getByText(/Cleanup check failed: Server update pending/).waitFor();
  assert.equal(await card.locator('.disk-cleanup-row').count(),0,'an older backend cannot offer unverified folders for deletion');
  assert.equal(writes.length,2);
  console.log('PASS: internal/external totals, usage bars and breakdowns stay separate; cleanup, selection, source protection and progress are shared across drives.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
