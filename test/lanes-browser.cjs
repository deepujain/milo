// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Rendering only. Never start work or change settings on the live server.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'no-preference'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   localStorage.setItem('warpspeed-hidden-projects',JSON.stringify(['active','quiet','idle']));
   window.EventSource=class extends EventTarget{static OPEN=1;readyState=1;constructor(){super();setTimeout(()=>this.dispatchEvent(new Event('open')),0);}close(){}};
  });
  const projects=[{id:'quiet',name:'Quiet project with a deliberately long name',repo:'example/quiet'},{id:'active',name:'Active project',repo:'example/active'},{id:'core',name:'Core project',repo:'example/core'}];
  const at=new Date().toISOString();
  const prs=projects.map((p,i)=>({id:p.id,repo:p.repo,number:i+1,title:p.name,state:'OPEN',isDraft:false,headRefOid:p.id,baseRefName:'main',mergeable:'MERGEABLE',url:`https://github.com/${p.repo}/pull/${i+1}`,author:{login:'fixture'},createdAt:at,updatedAt:at,reviews:[],comments:[],statusCheckRollup:[],readiness:{head:p.id,state:'blocked',detail:'Validation incomplete',rows:[]}}));
  // Project sync totals can lag individual PR updates in either direction.
  Object.assign(projects[1],{observedAt:at,openCount:0,contributionLimit:5});
  const idle={id:'idle',name:'Idle project',repo:'example/idle',observedAt:at,openCount:2};
  const state={projects:[...projects,idle],prs,runs:[{id:'repair',kind:'command',action:'goal',status:'running',agentExecuting:true,prIds:['core'],scope:['example/core'],startedAt:at},{id:'wait',kind:'command',action:'goal',status:'running',agentExecuting:false,prIds:['active'],scope:['example/active'],startedAt:at,goal:{state:'waiting',waitingFor:'Fork proof is queued'}}],settings:{quotaProtection:{priorityProjects:['core']},projectPriorities:{active:'hot'}},monitor:{prs:{core:{state:'working'},active:{state:'working'},quiet:{state:'stalled'}}},batches:[],events:[],celebrations:[],capabilities:{}};
  const lanes=projects.map(p=>({...p,lane:p.id==='core'?'own':'upstream',open:p.id==='quiet'?18:1,cap:20,auto:true,next:{wait:"lane's cap"}}));
  let stateReads=0,deltas=false;
  const syncs=[],logs=[];
  await page.route('**/api/**',route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   if(path==='/api/client-log'&&req.postDataJSON().tag==='refresh'){
    logs.push(req.postDataJSON());return route.fulfill({json:{ok:true}});
   }
   const sync=path.match(/^\/api\/projects\/([^/]+)\/sync$/);
   if(sync&&req.method()==='POST'){
    const id=sync[1];
    syncs.push(id);
    return route.fulfill({json:{id,error:id==='core'?'Fixture sync failure':null}});
   }
   if(req.method()!=='GET'){writes.push(path);return route.abort();}
   if(path==='/api/state'){
    stateReads++;
    if(deltas&&new URL(req.url()).searchParams.has('since')){
     return route.fulfill({headers:{'X-State-Delta':'1'},json:{rev:stateReads,keys:Object.keys(state),set:{},prs:{ids:prs.map(p=>p.id),items:prs}}});
    }
    return route.fulfill({json:state,headers:deltas?{'X-State-Epoch':'test','X-State-Rev':String(stateReads)}:{}});
   }
   if(path==='/api/lanes')return route.fulfill({json:{lanes}});
   if(path==='/api/events')return route.abort();
   return route.fulfill({json:{}});
  });
  await page.goto(`${process.env.BASE_URL||'http://localhost:4317'}/?page=projects`);
  await page.getByRole('button',{name:'Open Active project',exact:true}).waitFor();
  assert.equal(await page.locator('.project-grid .project-card').count(),3,'projects with open PRs remain visible despite saved hide preferences');
  assert.equal(await page.locator('.project-grid .is-hidden').count(),0,'visible open projects are not dimmed or labelled hidden');
  const activeCard=page.locator('.project-card[data-id=active]');
  const openCount=activeCard.locator('.project-card-stats b').first();
  assert.equal(await openCount.innerText(),'1');
  assert.equal(await activeCard.locator('.capacity i').evaluate(el=>el.style.width),'20%');
  const extra=Array.from({length:4},(_,i)=>({...prs[1],id:'extra'+i,number:10+i,url:'https://github.com/example/active/pull/'+(10+i)}));
  prs.push(...extra);
  const refresh=page.locator('[data-do=homeRefresh]');
  const order=await page.locator('.project-grid .project-card').evaluateAll(cards=>cards.map(c=>c.dataset.id));
  await page.evaluate(()=>{
   window.steps=[];
   new MutationObserver(records=>{
    for(const {target} of records){
     if(!target.hasAttribute('aria-busy'))continue;
     const button=document.querySelector('[data-do=homeRefresh]');
     window.steps.push([target.dataset.id,target.querySelector('small').textContent,button.textContent.trim(),button.disabled,document.querySelectorAll('.project-card[aria-busy=true]').length]);
    }
   }).observe(document.querySelector('.project-grid'),{subtree:true,attributes:true,attributeFilter:['aria-busy']});
  });
  const beforeRefresh=stateReads;
  await refresh.click();
  await page.waitForSelector('[data-do=homeRefresh]:enabled',{timeout:3000});
  assert.deepEqual(await page.evaluate(()=>window.steps),order.map((id,i)=>[id,'Refreshing…',`Refreshing ${i+1}/${order.length}`,true,1]));
  assert.equal(await page.locator('.project-card[aria-busy=true]').count(),0);
  assert.equal(await refresh.innerText(),'Refresh');
  assert.deepEqual(syncs,order,'each visible repository syncs in order, continuing past a failure');
  assert.equal(stateReads,beforeRefresh+1,'without delta support only read the full state once');
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('Refreshed 2 of 3 projects.'));
  for(const [i,id] of order.entries()){
   const prefix=`${i+1}/3 ${projects.find(p=>p.id===id).name}`;
   assert.ok(logs.some(l=>l.message===prefix+' refreshing.'));
   assert.ok(logs.some(l=>id==='core'?l.level==='error'&&l.message.includes('Fixture sync failure'):l.message===prefix+' refreshed.'));
  }
  await activeCard.locator('.capacity.full').waitFor({timeout:3000});
  assert.equal(await openCount.innerText(),'5');
  await page.reload();
  assert.equal(await openCount.innerText(),'5');
  await activeCard.click();
  assert.equal(await page.locator('[data-do=prFilter][data-value=open] .count').innerText(),'5');
  prs.splice(-extra.length);
  await page.goto(`${process.env.BASE_URL||'http://localhost:4317'}/?page=projects`);
  assert.equal(await openCount.innerText(),'1');
  const counter=page.locator('.hero-gems [data-page="projects"]');
  assert.equal(await counter.locator('strong').innerText(),'4');
  assert.equal(await counter.locator('em').innerText(),'3 shown');
  await counter.click();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'home-view-button');
  const chooseView=async value=>{
   await page.locator('#home-view-button').click();
   await page.locator(`[data-tpick="home-view"] [data-pick-value="${value}"]`).click();
  };
  await page.locator('#home-view-button').click();
  const hiddenFilter=page.locator('[data-tpick="home-view"] [data-pick-value="hidden"]');
  assert.match(await hiddenFilter.innerText(),/Hidden\s*1/,'only the project without open PRs is hidden');
  await hiddenFilter.click();
  assert.equal(await page.getByRole('button',{name:'Open Idle project',exact:true}).count(),1);
  assert.equal(await page.locator('.project-grid .project-card').count(),1,'the Hidden filter shows only hidden projects');
  assert.equal(await counter.locator('em').innerText(),'1 shown');
  await chooseView('lanes');
  const rows=page.locator('.swim-row');await rows.first().waitFor();
  assert.equal(await counter.locator('em').innerText(),'3 shown');
  await page.setViewportSize({width:360,height:800});
  assert.ok(await page.locator('.hero-gems').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth));
  await page.setViewportSize({width:1440,height:1100});
  assert.deepEqual(await rows.evaluateAll(xs=>xs.map(x=>x.dataset.id)),['core','active','quiet'],'priority takes precedence over PR volume');
  assert.deepEqual(await page.locator('.swim-project-meta .badge').allTextContents(),['Core','Active','Quiet']);
  assert.equal(await page.locator('.swim-project-meta .badge').evaluateAll(xs=>new Set(xs.map(x=>getComputedStyle(x).color)).size),3,'each tier has a distinct theme color');
  assert.doesNotMatch(await page.locator('.swim-head').innerText(),/working|found no ready issue/i);
  assert.match(await page.locator('.swim-head').innerText(),/20 of 60 PR slots used/);
  const core=page.locator('.swim-row[data-id=core]'),active=page.locator('.swim-row[data-id=active]');
  assert.equal(await core.locator('.swim-slots i.is-fix').count(),1);
  assert.equal(await core.locator('.swim-slots i.is-fix').evaluate(e=>getComputedStyle(e).animationName),'swim-repair-pulse');
  assert.equal(await active.locator('.swim-slots i.is-fix').count(),0,'hosted waiting must not blink as Repair');
  assert.equal(await active.locator('.swim-slots i.is-wait').count(),1);
  for(const width of [1440,900]){
   await page.setViewportSize({width,height:1100});
   for(const row of await rows.all())assert.equal(await row.locator('.swim-project').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,'project name remains contained');
  }
  await page.setViewportSize({width:1440,height:1100});
  await page.waitForTimeout(350);
  if(process.env.SCREENSHOT)await page.screenshot({path:process.env.SCREENSHOT,fullPage:true,animations:'disabled'});
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await core.locator('.swim-slots i.is-fix').evaluate(e=>getComputedStyle(e).animationName),'none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  state.settings.reducedMotion=true;
  Object.assign(prs.find(p=>p.id==='core'),{reviewDecision:'REVIEW_REQUIRED',readiness:{head:'core',state:'handoff',rows:[]}});
  await page.reload();await rows.first().waitFor();
  assert.equal(await core.locator('.swim-slots i.is-fix').count(),1,'an executing Repair takes precedence over prior readiness');
  assert.equal(await core.locator('.swim-slots i.is-fix').evaluate(e=>getComputedStyle(e).animationName),'none','in-app motion preference is respected');
  await core.focus();await page.keyboard.press('Enter');
  await page.waitForURL(u=>u.searchParams.get('project')==='example/core');
  await page.goto(`${process.env.BASE_URL||'http://localhost:4317'}/?page=settings`);
  assert.ok((await page.locator('.priority-project strong').allTextContents()).includes('Active project'),'dashboard hide preferences never hide project settings');
  // A branch and main card share a GitHub read. Unsupported projects stay local.
  deltas=true;syncs.length=0;logs.length=0;
  state.projects.push({id:'branch',branchOf:'active',branch:'release',name:'Branch',repo:'example/active'},
   {id:'gitlab',name:'GitLab project',repo:'example/gitlab',provider:'gitlab'});
  await page.evaluate(()=>localStorage.setItem('warpspeed-project-sort','merged'));
  await page.goto(`${process.env.BASE_URL||'http://localhost:4317'}/?page=projects`);
  await activeCard.waitFor();
  prs.push(...extra);
  await refresh.click();
  await page.waitForSelector('[data-do=homeRefresh]:enabled',{timeout:5000});
  assert.equal(await openCount.innerText(),'5');
  assert.deepEqual(syncs,['active','core','quiet']);
  assert.ok(logs.some(l=>l.message.includes('Branch refreshed.')));
  assert.ok(logs.some(l=>l.message.includes('GitLab project skipped.')));
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log('PASS: Refresh syncs and logs visible projects in order and continues after errors. Open projects stay visible in cards, lanes and Settings; idle hiding, priorities, actual Repair pulses, reduced motion, layout and keyboard navigation remain intact.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
