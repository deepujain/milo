// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// API writes are intercepted. No real project or external drive is changed.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:1000}}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  const now=Date.now(),home={id:'nvidia--nemoclaw',repo:'NVIDIA/NemoClaw',name:'NemoClaw',provider:'github'},cold={id:'quiet',repo:'a/quiet',name:'Quiet project',provider:'github',historyFull:true};
  const hot={id:'engaged',repo:'a/engaged',name:'Engaged project',provider:'github'};
  const state={projects:[cold,home,hot],prs:[{id:'hot',repo:hot.repo,state:'MERGED',mergedAt:new Date(now-2*864e5).toISOString()},{id:'p',repo:cold.repo,number:7,state:'OPEN',createdAt:new Date(now-30*864e5).toISOString(),author:{login:'me'},headRefOid:'abc',baseRefName:'main',statusCheckRollup:[],reviews:[],comments:[]}],runs:[],batches:[],events:[],settings:{priorityRepairOnly:true,workspaces:{'a/quiet':'/fixture/quiet','a/engaged':'/fixture/engaged'},quotaProtection:{priorityProjects:[home.id]}},celebrations:[],monitor:{prs:{}},capabilities:{}};
  const volume={name:'External drive',path:'/Volumes/Fixture',freeBytes:1.5*2**40,totalBytes:2*2**40},moves={};let external={configured:false,connected:false};
  await page.route('**/api/**',async route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   if(req.method()==='POST'){
    const body=req.postDataJSON();writes.push({path,body});
    if(path==='/api/settings'){Object.assign(state.settings,body);return route.fulfill({json:state.settings});}
    if(path==='/api/storage/external'){if(body.autoCold!==undefined)external.autoCold=body.autoCold;else external={configured:true,connected:true,autoCold:true,...volume,volume:volume.path,root:volume.path+'/Warp Speed'};return route.fulfill({json:external});}
    if(path==='/api/storage/move')return route.fulfill({status:202,json:{moving:true}});
    return route.abort();
   }
   if(path==='/api/state')return route.fulfill({json:state});
   if(path==='/api/storage')return route.fulfill({json:{volumes:[volume],external,placements:{},moves}});
   if(path==='/api/tidy')return route.fulfill({json:{plans:[]}});
   if(path==='/api/disk')return route.fulfill({json:{projects:[],at:new Date().toISOString()}});
   if(path==='/api/cleanup')return route.fulfill({json:{offers:[],checkedAt:new Date().toISOString()}});
   return route.continue();
  });
  await page.goto(`${process.env.BASE_URL||'http://localhost:4317'}/?page=settings`);
  const checkLabels=async()=>{
   assert.equal(await page.locator('.project-priority-list .badge').count(),0,'the group heading identifies the tier');
   const labels=await page.locator('.priority-tier[open] .pick-label').evaluateAll(nodes=>nodes.map(n=>[n.textContent,n.scrollWidth,n.clientWidth]));
   assert.ok(labels.length);
   for(const [label,width,available] of labels)assert.ok(width<=available,`${label} needs ${width}px but only has ${available}px`);
  };
  await page.locator('#settings-priorities').waitFor();
  await checkLabels();
  assert.ok(await page.locator('.brand-text').evaluate(el=>el.querySelector('.brand-tag').getBoundingClientRect().top-el.querySelector('.brand-word').getBoundingClientRect().bottom>=3),'title and tagline have a separate gap');
  assert.equal(await page.locator('[data-key=priority-help]').count(),0,'the redundant priority explanation is removed');
  assert.equal(await page.locator('#repair-focus').inputValue(),'home','legacy Home focus is preserved');
  await page.locator('#repair-focus-button').click();
  await page.getByRole('option',{name:'Core + Active',exact:true}).click();
  await page.getByRole('button',{name:'Change focus',exact:true}).click();
  await page.waitForFunction(()=>document.getElementById('repair-focus')?.value==='hot');
  assert.ok(writes.some(w=>w.path==='/api/settings'&&w.body.priorityRepairOnly===true&&w.body.priorityRepairScope==='hot'));
  assert.deepEqual(state.settings.quotaProtection.priorityProjects,[home.id],'focus leaves Home identity unchanged');
  assert.equal(await page.locator('.callout').filter({hasText:'Priority PR repair focus'}).count(),0,'focus stays in Settings, without a repeated page banner');
  assert.deepEqual(await page.locator('.settings-tabs button').allTextContents(),['Projects','Agents','Personal']);
  assert.equal(await page.locator('#settings-external, #settings-code').count(),0,'storage lives on Resources');
  assert.equal(await page.locator('#settings-agent').count(),0,'agent details do not clutter project settings');
  assert.equal(await page.locator('.global-automation').count(),1);
  assert.match(await page.locator('.priority-tier').first().innerText(),/Core.*NemoClaw/s);
  const coldGroup=page.locator('.priority-tier').filter({has:page.locator('summary').filter({hasText:/^Quiet/})});
  await page.goto(`${process.env.BASE_URL||'http://localhost:4317'}/?page=resources`);
  await page.getByRole('button',{name:'Storage',exact:true}).click();
  await page.getByRole('button',{name:'Use drive',exact:true}).click();
  await page.locator('#settings-external .pc-strip').waitFor();
  assert.match(await page.locator('#settings-external').innerText(),/1.5 TB free/);
  await page.goto(`${process.env.BASE_URL||'http://localhost:4317'}/?page=settings`);await page.locator('#settings-priorities').waitFor();
  await coldGroup.locator('summary').click();
  await coldGroup.getByText('Internal disk',{exact:true}).first().waitFor();
  assert.equal(await coldGroup.getByText('Moves automatically',{exact:true}).count(),0,'agents run from whichever disk holds a checkout, so nothing moves on its own');
  assert.equal(await page.getByRole('switch',{name:/Store Active and Quiet projects/}).count(),0);
  assert.equal(await page.locator('#project-disk-nvidia--nemoclaw-button').count(),0,'Core storage is fixed');
  await checkLabels();
  const chooseDrive=async()=>{
   await page.locator('#project-disk-quiet-button').click();
   await page.getByRole('option',{name:'External drive',exact:true}).click();
   await page.getByRole('dialog',{name:/external drive for Quiet project/}).waitFor();
  };
  await chooseDrive();await page.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal(await page.locator('#project-disk-quiet').inputValue(),'internal');
  const requests=()=>writes.filter(w=>w.path==='/api/storage/move');
  await chooseDrive();assert.equal(requests().length,0);
  await page.getByRole('button',{name:'Move when idle',exact:true}).click();
  await page.locator('#setting-title').waitFor({state:'detached'});
  assert.deepEqual(requests().map(w=>w.body),[{projectId:'quiet',location:'external'}]);
  const slider=page.getByRole('slider',{name:'Activity window'});
  assert.equal(await slider.inputValue(),'7');await slider.focus();await slider.press('ArrowRight');
  await page.waitForFunction(()=>document.getElementById('project-activity-value')?.textContent==='8 days');
  assert.ok(writes.some(w=>w.path==='/api/settings'&&w.body.projectActivityDays===8));
  assert.equal(await page.locator('#settings-priorities').getByText('Unknown',{exact:true}).count(),0);
  assert.equal(await page.locator('.priority-tier>summary').filter({hasText:/^Active/}).count(),1,'recent merges are Hot even with incomplete history');
  const rail=page.locator('.bottom-nav');let navCaptured=false;
  const checkRail=async()=>{
   await rail.hover({position:{x:20,y:220}});
   await page.waitForFunction(()=>document.querySelector('.bottom-nav').getBoundingClientRect().width>220);
   const visible=await rail.evaluate(nav=>{const r=nav.getBoundingClientRect();return nav.contains(document.elementFromPoint(r.right-20,r.top+240));});
   assert.equal(visible,true,'expanded navigation stays above page cards and their open pickers');
   if(process.env.NAV_SCREENSHOT&&!navCaptured){await page.screenshot({path:process.env.NAV_SCREENSHOT});navCaptured=true;}
   await page.mouse.move(700,90);
  };
  assert.equal(await page.locator('#settings-priorities').evaluate(el=>getComputedStyle(el).zIndex),'auto','closed pickers do not elevate the entire card');
  await checkRail();
  await page.locator('#repair-focus-button').click();await checkRail();
  await page.locator('#repair-focus-button').click();
  await page.getByRole('button',{name:'Agents',exact:true}).click();await page.locator('#settings-agent').waitFor();
  await checkRail();
  assert.equal(await page.locator('#settings-priorities').count(),0);
  assert.equal(await page.locator('.global-automation').count(),0);
  await page.getByRole('button',{name:'Personal',exact:true}).click();await page.locator('#settings-appearance').waitFor();
  assert.equal(await page.locator('.global-automation').count(),0);
  await page.locator('.settings-tabs').getByRole('button',{name:'Projects',exact:true}).click();
  const script=await page.evaluate(async()=>(await import('/page-scripts.js')).PAGE_SCRIPTS.settings);
  for(const step of script.steps){if(step.press)await page.locator(step.press).click();await page.getByRole('heading',{name:step.heading,exact:true}).waitFor();}
  moves[cold.repo]={phase:'copying',error:'Command failed: rsync -a /Users/private/project/ /Volumes/Fixture/stage/\nlocked.md: Permission denied\n'.repeat(20)};
  await page.reload();await page.locator('#settings-priorities').waitFor();
  const quiet=page.locator('[data-key=priority-cold]');if(!await quiet.evaluate(el=>el.open))await quiet.locator('summary').click();
  await quiet.getByText('Move paused',{exact:true}).waitFor();
  assert.match(await quiet.innerText(),/File permissions interrupted the move\. Retrying automatically\./);
  assert.doesNotMatch(await quiet.innerText(),/rsync|\/Users\/private|locked\.md/);
  await page.setViewportSize({width:390,height:844});
  await checkLabels();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'settings fits a narrow window');
  assert.deepEqual(errors,[]);
  if(process.env.SCREENSHOT)await page.screenshot({path:process.env.SCREENSHOT,fullPage:true});
  console.log('PASS: Core/Active/Quiet, concise focus, activity slider, automatic storage, external Orbit chart, navigation layering with open/closed pickers, narrow layout and no JS errors.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
