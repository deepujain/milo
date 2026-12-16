// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Serve the real frontend with intercepted APIs. No live service or GitHub writes.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const {readFile}=require('node:fs/promises');
const {resolve,extname,sep}=require('node:path');
(async()=>{
 const root=resolve(__dirname,'..'),server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://fixture').pathname;
  const base=resolve(root,'public'),file=resolve(base,'.'+(pathname==='/'?'/index.html':pathname));
  try{if(!file.startsWith(base+sep))throw Error('Invalid path');const data=await readFile(file);res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.ttf':'font/ttf'})[extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404);res.end();}
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
  const page=await browser.newPage({viewport:{width:1280,height:960}}),errors=[],requests=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.EventSource=class{constructor(){window.feed=this;}static OPEN=1;readyState=1;addEventListener(){}close(){}};});
  const projects=['a/one','b/two'].map(repo=>({id:repo.replace('/','--'),name:repo,repo,provider:'github'}));
  const state={projects,prs:[],runs:[],batches:[],events:[],celebrations:[],settings:{},monitor:{prs:{}},capabilities:{}};
  const trends=[0,2,6,5,4,8,5].map((runs,i)=>({
   day:Date.now()-(6-i)*86400000,runs,stable:Math.max(0,runs-1),measured:runs,first:Math.floor(runs*.8),
   ready:Math.max(0,runs-1),approval:runs?1:0,available:i?9:0,expected:i?10:0
  }));
  const controls={platform:true,projects:true,intervalHours:1,platformAllowed:true,projectAllowed:true,pausedProjects:[]};
  const payload={controls,trends,hourly:{model:'gpt-6.3-astra',runId:'scan1',at:new Date().toISOString(),fixes:[{problem:'Repair timeout',evidence:'one instance'}],worked:1,handoffs:0,last:{id:'scan1',at:new Date().toISOString(),status:'completed',results:[{problem:'Interrupted worker',state:'applied',commit:'123456789',why:'Recovered the repair'}]}},afterLand:true,platformAutomatic:true,automatic:true,automaticTop:3,projects:projects.map(p=>({...p,automatic:true,pending:1})),findings:[
   {fix:'engine',sources:[{projectId:'a--one'}],pr:7,url:'https://github.com/a/one/pull/7',problem:'Resume saved work after a recoverable provider interruption instead of losing the existing conversation',proposal:'Preserve and resume the current work.',savesMins:120,state:'queued'},
   {fix:'library',sources:[{projectId:'b--two',url:'https://github.com/b/two/pull/7',pr:7},{projectId:'b--two',url:'https://github.com/b/two/pull/10',pr:10}],pr:7,url:'https://github.com/b/two/pull/7',problem:'Keep the automatic queue after an admission failure',proposal:'Consume attempts only when a worker starts.',savesMins:90,state:'applied',commit:'abcdef1234',files:['lib/queue.js']},
   {fix:'project',sources:[{projectId:'b--two'}],pr:8,url:'https://github.com/b/two/pull/8',problem:'Covered by the current dispatcher',proposal:'Verify the current implementation.',state:'skipped'}
  ],runs:[{id:'done',kind:'self-apply',auto:'engine',status:'completed',startedAt:new Date().toISOString(),prs:[7],fixes:3,verifiedApplied:1}]};
  await page.route('**/api/**',async route=>{
   const req=route.request(),url=new URL(req.url());requests.push(url.pathname+url.search);
   if(req.method()==='POST'&&url.pathname==='/api/factory/improve/settings'){
    const patch=req.postDataJSON();writes.push(patch);
    if(patch.project)controls.pausedProjects=patch.projects?[]:[patch.project];
    else Object.assign(controls,patch);
    payload.platformAutomatic=controls.platform;payload.automatic=controls.projects;
    return route.fulfill({json:controls});
   }
   if(req.method()!=='GET'){writes.push(url.pathname);return url.pathname.endsWith('/sync')?route.fulfill({json:{openCount:0}}):route.abort();}
   if(url.pathname==='/api/state')return route.fulfill({json:state});
   if(url.pathname==='/api/factory/improve'){const id=url.searchParams.get('project');return route.fulfill({json:{...payload,automatic:payload.automatic&&!controls.pausedProjects.includes(id),hourly:id?null:payload.hourly,findings:id?payload.findings.filter(f=>f.sources.some(s=>s.projectId===id)):payload.findings}});}
   return route.fulfill({json:{}});
  });
  const base=`http://127.0.0.1:${server.address().port}`;
  await page.goto(base+'/?page=improve');await page.locator('[data-panel=improve]').waitFor();
  const scan=page.locator('.improve-scan'),panel=page.locator('[data-panel=improve]'),rows=panel.locator('.improve-finding');
  const filter=value=>panel.locator('[data-do=improveFilter][data-value='+value+']');
  const reload=async()=>{await page.reload();await panel.waitFor();};
  const checkWidth=async width=>{
   await page.setViewportSize({width,height:960});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'the page fits the window');
   for(const label of await panel.locator('.rsi-controls .pick-label').all())assert.ok(await label.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'RSI values never clip');
   for(const badge of await page.locator('.improve-badge').all())assert.equal(await badge.evaluate(el=>el.scrollWidth>el.clientWidth),false,'state badges never clip');
  };
  assert.ok(requests.includes('/api/factory/improve'),'All projects loads the global endpoint');
  assert.match(await scan.innerText(),/GPT-6.3 Astra/);
  assert.equal(await page.locator('nav [data-page="improve"] span').first().textContent(),'RSI');
  assert.equal(await page.locator('h1').textContent(),'Recursive Self-improvement');
  assert.equal(await page.locator('h1 > .page-icon').innerHTML(),await page.locator('nav [data-page="improve"] svg').first().innerHTML());
  assert.deepEqual(await page.locator('.rsi-chart h3').allTextContents(),['Stability','Reliability','Throughput','Availability']);
  assert.equal(await page.locator('.rsi-day').count(),28);
  assert.equal(await page.locator('.rsi-chart.available strong').textContent(),'90%');
  assert.equal(await page.locator('.rsi-chart.available b').first().textContent(),'—');
  assert.equal(await page.locator('.rsi-chart').evaluateAll(els=>new Set(els.map(el=>el.offsetTop)).size),1,'all four charts share one desktop row');
  assert.equal(await page.locator('.rsi-chart.stable strong').textContent(),'80%');
  assert.equal(await page.locator('.rsi-chart.reliable strong').textContent(),'73%');
  assert.equal(await page.locator('.rsi-chart.throughput strong').textContent(),'30');
  assert.match(await page.locator('.rsi-chart.throughput p').textContent(),/24 RFR.*6/);
  assert.equal(await page.locator('.rsi-chart.stable b').first().textContent(),'—');
  assert.match(await scan.innerText(),/Interrupted worker.*Recovered the repair.*Verified local commit.*12345678/s);
  await scan.locator('summary').click();
  assert.match(await scan.innerText(),/one instance/);
  const backlog=panel.getByRole('table',{name:'Improvement backlog'});
  assert.deepEqual(await backlog.locator('thead th').allTextContents(),['Project','PR','Problem','Fix type','Status']);
  assert.equal(await backlog.locator('.rsi-row').count(),3);
  assert.equal(await rows.first().locator('.rsi-project').textContent(),'a/one');
  assert.equal(await rows.first().locator('.rsi-status').textContent(),'Queued');
  assert.equal(await rows.first().locator('.rsi-pr a').innerText(),'#7');
  assert.equal(await rows.nth(1).locator('.rsi-pr small').innerText(),'+1');
  assert.equal(await rows.locator('.rsi-evidence').count(),0);
  if(process.env.RSI_PREVIEW)await panel.screenshot({path:process.env.RSI_PREVIEW+'-desktop.png'});
  assert.equal(await panel.getByRole('link',{name:'a/one #7'}).getAttribute('href'),'https://github.com/a/one/pull/7');
  assert.equal(await panel.getByRole('link',{name:'b/two #7'}).getAttribute('href'),'https://github.com/b/two/pull/7');
  const picker=key=>panel.locator('#rsi-'+key+'-button');
  assert.equal(await picker('platform').getAttribute('aria-label'),'Platform: Auto-apply');
  assert.equal(await picker('projects').getAttribute('aria-label'),'Project skills and checks: Auto-apply');
  assert.equal(await picker('intervalHours').getAttribute('aria-label'),'RSI schedule: Hourly');
  await rows.first().getByRole('button').press('Enter');
  assert.match(await rows.first().innerText(),/Preserve and resume the current work/);
  await rows.first().getByRole('button').click();
  assert.equal(await rows.first().getByRole('button').getAttribute('aria-expanded'),'false');
  assert.doesNotMatch(await panel.innerText(),/waiting for you|Pick a project|Estimated savings/i);
  assert.match(await filter('applied').innerText(),/Applied\s*1/);
  for(const width of [960,390])await checkWidth(width);
  if(process.env.RSI_PREVIEW)await panel.screenshot({path:process.env.RSI_PREVIEW+'-mobile.png'});
  await filter('applied').click();
  assert.equal(await rows.count(),1);
  await rows.getByRole('button').click();
  assert.match(await rows.innerText(),/Shared skill.*Consume attempts.*abcdef12.*lib\/queue.js/s);
  assert.equal(await rows.getByRole('link',{name:'b/two #10'}).getAttribute('href'),'https://github.com/b/two/pull/10');
  await filter('skipped').click();
  assert.equal(await rows.count(),1);
  assert.match(await rows.innerText(),/Skipped/);
  await filter('pending').click();
  assert.equal(await rows.count(),1);
  assert.match(await rows.innerText(),/Queued/);
  assert.equal(requests.filter(path=>path.startsWith('/api/factory/improve')).length,1,'filters reuse the loaded findings');
  const choose=async(key,value,cancel=false)=>{
   await picker(key).click();
   await panel.getByRole('option',{name:value,exact:true}).click();
   const dialog=page.getByRole('dialog');await dialog.waitFor();
   await dialog.locator(cancel?'button.ghost':'button.primary').click();
   await dialog.waitFor({state:'detached'});await panel.waitFor();
  };
  await choose('intervalHours','Every 12 hours',true);
  assert.equal(controls.intervalHours,1);
  await choose('intervalHours','Every 12 hours');
  assert.equal(controls.intervalHours,12);
  assert.match(await scan.innerText(),/Every 12 hours/);
  await choose('platform','Pause');
  assert.equal(await picker('platform').getAttribute('aria-label'),'Platform: Paused');
  assert.equal(controls.projects,true);
  await choose('platform','Auto-apply');
  await choose('projects','Pause');
  assert.equal(controls.platform,true);assert.equal(controls.projects,false);
  await choose('projects','Auto-apply');
  await choose('intervalHours','Daily');
  await reload();
  assert.equal(await picker('intervalHours').getAttribute('aria-label'),'RSI schedule: Daily');
  await choose('intervalHours','Hourly');
  await panel.locator('.improve-runs summary').click();
  assert.match(await panel.innerText(),/1 verified fix/);
  await page.locator('#factory-project').click();
  await page.getByRole('option',{name:'a/one'}).click();
  await panel.waitFor();
  assert.equal(await filter('all').getAttribute('aria-pressed'),'true');
  assert.ok(requests.includes('/api/factory/improve?project=a--one'));
  assert.equal(await scan.count(),0);
  assert.equal(await rows.count(),1);
  assert.equal(await rows.locator('a').getAttribute('href'),'https://github.com/a/one/pull/7');
  await choose('projects','Pause');
  assert.deepEqual(controls.pausedProjects,['a--one']);
  await choose('projects','Auto-apply');
  assert.equal(controls.projects,true);
  payload.automatic=false;payload.platformAutomatic=false;
  await reload();
  assert.match(await picker('projects').getAttribute('aria-label'),/Paused/);
  assert.doesNotMatch(await panel.innerText(),/Queued|Top 3 hourly/);
  if(process.env.SCREENSHOT)await page.screenshot({path:process.env.SCREENSHOT,fullPage:true});
  payload.automatic=true;
  payload.error='Worker pool full (13/13). Wait for a free slot.';
  await reload();
  const notice=panel.locator('.rsi-notice');
  assert.match(await notice.innerText(),/RSI queued.*13 of 13 workers in use.*retry automatically/s);
  assert.doesNotMatch(await notice.innerText(),/Worker pool full|Wait for a free slot/);
  for(const width of [1280,390]){
   await checkWidth(width);
   assert.ok(await notice.evaluate(el=>el.getBoundingClientRect().top-el.previousElementSibling.getBoundingClientRect().bottom>=12),'notice has space below header');
  }
  delete payload.error;payload.automatic=false;
  payload.hourly.wait='Waiting for a free worker';
  payload.hourly.last={status:'failed',error:'Checkout unavailable',results:[]};
  payload.findings[0].url='javascript:alert(1)';
  await page.goto(base+'/?page=improve');await panel.waitFor();
  assert.match(await scan.innerText(),/RSI queued.*retry when a worker is available.*Checkout unavailable/s);
  assert.equal(await rows.first().locator('a').count(),0);
  payload.hourly.last={status:'running',results:[]};
  delete payload.hourly.wait;
  await reload();
  assert.match(await scan.innerText(),/Investigating/);
  const live=page.locator('nav [data-page=improve] .nav-live'),bars=page.locator('.rsi-track');
  const update=async()=>page.evaluate(()=>window.feed.onmessage());
  assert.equal(await live.count(),0,'cached status alone cannot activate the indicator');
  state.runs=[{id:'hour',action:'learn',intent:'self-apply',autoImprove:'hourly',status:'running',startedAt:new Date().toISOString(),phase:'Running local command'}];
  await update();
  await live.waitFor({state:'attached'});
  await bars.waitFor();
  assert.equal(await bars.getAttribute('role'),'progressbar');
  assert.equal(await bars.getAttribute('aria-valuenow'),null,'no invented percentage');
  assert.equal(await bars.getAttribute('aria-label'),'Platform check');
  assert.equal(await bars.getAttribute('aria-valuetext'),'Running local command');
  await checkWidth(390);
  state.runs[0].status='completed';
  payload.hourly.last={status:'completed',results:[]};
  await update();
  await bars.waitFor({state:'detached'});
  assert.equal(await live.count(),0);
  await scan.getByText('No verified change recorded.').waitFor();
  state.runs=[{id:'analysis',action:'learn',intent:'self-improve',scope:['a/one'],status:'running'},
   {id:'queued',action:'learn',intent:'self-apply',scope:['a/one'],status:'queued'},
   {id:'other',action:'learn',intent:'self-apply',scope:['b/two'],status:'running'}];
  await update();
  await bars.nth(1).waitFor();
  assert.equal(await bars.count(),2);
  assert.match(await bars.first().getAttribute('aria-label'),/Analyzing PRs.*a\/one/);
  await page.locator('#factory-project').click();
  await page.getByRole('option',{name:'a/one'}).click();
  await panel.waitFor();
  assert.equal(await bars.count(),1);
  state.runs=[];
  await page.goto(base+'/?page=improve');await panel.waitFor();
  assert.match(await picker('projects').getAttribute('aria-label'),/Paused/);
  payload.findings.push(...Array.from({length:4},(_,i)=>({...payload.findings[0],problem:'Another issue '+i,recurred:true,previousCommit:'987654321'})));
  await reload();
  assert.equal(await rows.count(),5);
  await panel.getByRole('button',{name:'Show all 7'}).click();
  assert.equal(await rows.count(),7);
  await rows.last().getByRole('button').click();
  assert.match(await rows.last().innerText(),/Recurred after.*98765432/);
  await panel.getByRole('button',{name:'Show top 5'}).click();
  assert.equal(await rows.count(),5);
  payload.findings=[{...payload.findings[1],sources:[...payload.findings[1].sources,{projectId:'a--one',pr:123456,url:'https://github.com/a/one/pull/123456'}]}];
  await page.locator('#factory-project').click();
  await page.getByRole('option',{name:'a/one'}).click();await panel.waitFor();
  assert.equal(await rows.first().locator('.rsi-project').innerText(),'a/one');
  assert.equal(await rows.first().locator('.rsi-pr a').innerText(),'#123456');
  await rows.first().getByRole('button').click();
  assert.equal(await rows.first().getByRole('link',{name:'b/two #10'}).count(),1);
  await page.goto(base+'/?page=improve');await panel.waitFor();
  payload.trends=trends.map(d=>({...d,runs:0,stable:0,measured:0,first:0,ready:0,approval:0,available:0,expected:0}));
  payload.findings=[];payload.runs=[];payload.hourly={model:'gpt-6.3-astra'};
  await reload();
  assert.match(await scan.innerText(),/First scan pending/);
  assert.deepEqual(await page.locator('.rsi-chart strong').allTextContents(),['—','—','0','—']);
  assert.match(await panel.innerText(),/No problems/);
  payload.hourly={at:new Date().toISOString(),fixes:[],last:{status:'completed',results:[]}};
  await reload();
  assert.match(await scan.innerText(),/No recurring issues.*No verified change recorded/s);
  assert.doesNotMatch(await scan.innerText(),/Applied/);
  // While the dev server drains, updated static assets see the previous API.
  delete payload.trends;delete payload.hourly;
  const at=new Date().toISOString();
  state.prs=projects.map((p,i)=>({id:'p'+i,repo:p.repo,state:'OPEN',number:7,headRefOid:'abc',url:'https://github.com/'+p.repo+'/pull/7'}));
  state.runs=state.prs.map((pr,i)=>({id:'turn'+i,kind:'command',action:'goal',prIds:[pr.id],startedAt:at,agentStartedAt:at,finishedAt:at,status:'completed',
   goal:{end:{kind:i?'blocked':'rfr',head:'abc'},...(i&&{approvalWait:{head:'abc'}})}}));
  await reload();
  assert.deepEqual(await page.locator('.rsi-chart strong').allTextContents(),['100%','100%','2','—']);
  assert.match(await page.locator('.rsi-chart.throughput p').textContent(),/1 RFR.*1/);
  await page.locator('#factory-project').click();
  await page.getByRole('option',{name:'a/one'}).click();
  await panel.waitFor();
  assert.equal(await page.locator('.rsi-chart.throughput strong').textContent(),'1');
  await checkWidth(390);
  assert.deepEqual(errors,[]);assert.ok(writes.filter(p=>typeof p==='string').every(p=>p==='/api/projects/a--one/sync'));
  assert.deepEqual(writes.filter(p=>typeof p==='object'),[{intervalHours:12},{platform:false},{platform:true},{projects:false},{projects:true},{intervalHours:24},{intervalHours:1},{projects:false,project:'a--one'},{projects:true,project:'a--one'}]);
  console.log('PASS: Hourly investigations, project filters, scoped PR links, verified changes, paused, waiting, failed and empty states, narrow layout.');
 }finally{if(browser)await browser.close();await new Promise(ok=>server.close(ok));}
})().catch(e=>{console.error(e);process.exitCode=1;});
