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
  await page.addInitScript(()=>{window.EventSource=class{static OPEN=1;readyState=1;addEventListener(){}close(){}};});
  const projects=['a/one','b/two'].map(repo=>({id:repo.replace('/','--'),name:repo,repo,provider:'github'}));
  const state={projects,prs:[],runs:[],batches:[],events:[],celebrations:[],settings:{},monitor:{prs:{}},capabilities:{}};
  const payload={hourly:{at:new Date().toISOString(),fixes:[{problem:'Repair timeout',evidence:'one instance'}],worked:1,handoffs:0,last:{at:new Date().toISOString(),status:'completed',results:[{state:'applied',commit:'123456789',why:'Recovered the repair'}]}},afterLand:true,automatic:true,automaticTop:3,projects:projects.map(p=>({...p,automatic:true,pending:1})),findings:[
   {fix:'engine',sources:[{projectId:'a--one'}],pr:7,url:'https://github.com/a/one/pull/7',problem:'Resume saved work after a recoverable provider interruption instead of losing the existing conversation',proposal:'Preserve and resume the current work.',savesMins:120,state:'queued'},
   {fix:'library',sources:[{projectId:'b--two'}],pr:7,url:'https://github.com/b/two/pull/7',problem:'Keep the automatic queue after an admission failure',proposal:'Consume attempts only when a worker starts.',savesMins:90,state:'applied'},
   {fix:'project',sources:[{projectId:'b--two'}],pr:8,url:'https://github.com/b/two/pull/8',problem:'Covered by the current dispatcher',proposal:'Verify the current implementation.',state:'skipped'}
  ],runs:[{id:'done',kind:'self-apply',auto:'engine',status:'completed',startedAt:new Date().toISOString(),prs:[7],fixes:3,verifiedApplied:1}]};
  await page.route('**/api/**',async route=>{
   const req=route.request(),url=new URL(req.url());requests.push(url.pathname+url.search);
   if(req.method()!=='GET'){writes.push(url.pathname);return url.pathname.endsWith('/sync')?route.fulfill({json:{openCount:0}}):route.abort();}
   if(url.pathname==='/api/state')return route.fulfill({json:state});
   if(url.pathname==='/api/factory/improve'){const id=url.searchParams.get('project');return route.fulfill({json:{...payload,findings:id?payload.findings.filter(f=>f.sources.some(s=>s.projectId===id)):payload.findings}});}
   return route.fulfill({json:{}});
  });
  const base=`http://127.0.0.1:${server.address().port}`;
  await page.goto(base+'/?page=improve');await page.locator('[data-panel=improve]').waitFor();
  await page.getByText(/Hourly factory check/).click();
  assert.match(await page.locator('[data-panel=improve]').innerText(),/Recovered the repair/);
  assert.ok(requests.includes('/api/factory/improve'),'All projects loads the global endpoint');
  assert.equal(await page.locator('.fx-save-pr a[href="https://github.com/a/one/pull/7"]').count(),1);
  assert.equal(await page.locator('.fx-save-pr a[href="https://github.com/b/two/pull/7"]').count(),1);
  assert.equal(await page.locator('.fx-stat').first().locator('strong').innerText(),'1','only verified fixes count as applied');
  assert.match(await page.locator('.fx-stat').nth(1).innerText(),/3.*top fixes per project/s);
  assert.doesNotMatch(await page.locator('[data-panel=improve]').innerText(),/waiting for you|Pick a project/i);
  assert.equal(await page.locator('.fx-imp-cols').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2,'engine and skill fixes have separate columns');
  assert.match(await page.locator('.fx-tl-dot').getAttribute('data-tip'),/1 verified fix/);
  await page.goto(base+'/?page=improve&project=a--one');await page.locator('[data-panel=improve]').waitFor();
  assert.ok(requests.includes('/api/factory/improve?project=a--one'));
  assert.equal(await page.locator('.fx-save-pr a[href="https://github.com/a/one/pull/7"]').count(),1,'project fixes remain visible in their project view');
  assert.equal(await page.locator('.fx-imp-cols').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1,'a single layer uses the full panel');
  for(const width of [960,390]){
   await page.setViewportSize({width,height:960});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'the page fits the window');
   for(const badge of await page.locator('.fx-save-state').all())assert.equal(await badge.evaluate(el=>el.scrollWidth>el.clientWidth),false,'state badges never clip');
  }
  if(process.env.SCREENSHOT)await page.screenshot({path:process.env.SCREENSHOT,fullPage:true});
  payload.automatic=false;
  await page.reload();await page.locator('[data-panel=improve]').waitFor();
  assert.match(await page.locator('.fx-stat').nth(1).innerText(),/Off/);
  assert.doesNotMatch(await page.locator('[data-panel=improve]').innerText(),/Top 3 fixes per project apply automatically/);
  assert.deepEqual(errors,[]);assert.ok(writes.every(p=>p==='/api/projects/a--one/sync'),'only the existing automatic project refresh was requested, and it was intercepted');
  console.log('PASS: All projects and scoped views, correct source links, verified applied count, automatic/off state, full-width queue, visible badges and narrow layout.');
 }finally{if(browser)await browser.close();await new Promise(ok=>server.close(ok));}
})().catch(e=>{console.error(e);process.exitCode=1;});
