// SPDX-License-Identifier: Apache-2.0
// Exercise both views with isolated fixture APIs. No GitHub or running Milo required.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const {existsSync}=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'});
  const errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(4000);
  await page.addInitScript(()=>{
   window.EventSource=class extends EventTarget{static OPEN=1;readyState=1;close(){}};
  });
  const at=n=>new Date(Date.now()-n*60000).toISOString();
  const project={id:'example--project',repo:'example/project',name:'Example',provider:'github',observedAt:at(1)};
  const pr={id:'test',number:42,state:'OPEN',url:'https://github.com/example/project/pull/42',repo:project.repo,
   title:'Handle missing configuration in worker startup',updatedAt:at(4),observedAt:at(1),headRefOid:'abcdef123',baseRefName:'main',
   author:{login:'example'},isDraft:true,statusCheckRollup:[{name:'Unit tests',conclusion:'FAILURE'}]};
  const run={id:'repair',kind:'command',action:'repair',prIds:[pr.id],scope:[project.repo],status:'completed',
   agent:'codex',startedAt:at(15),finishedAt:at(5),spendMeter:{tokens:1234},progress:[],output:''};
  const other={...pr,id:'other',number:41,url:'https://github.com/example/project/pull/41',title:'Refresh worker defaults',updatedAt:at(2)};
  const state={projects:[project],prs:[other,pr],runs:[run],settings:{},monitor:{prs:{}},events:[],batches:[],celebrations:[],capabilities:{}};
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname;
   if(url.hostname==='phone.test'){
    if(path==='/status')return route.fulfill({json:{open:[{repo:pr.repo,number:42,status:'Snoozed'}],merged:[],active:2,automation:{monitorOnly:true}}});
    if(path==='/sw.js')return route.abort();
    const file=path==='/icon.svg'?'public/favicon.svg':'mobile'+(path==='/'?'/index.html':path);
    return existsSync(file)?route.fulfill({path:file}):route.abort();
   }
   if(url.hostname!=='milo.test')return route.abort();
   if(path.startsWith('/api/')){
    if(req.method()==='POST'&&path==='/api/prs/test/snooze'){
     const {mode}=req.postDataJSON();
     writes.push(mode);
     if(mode==='wake')delete pr.snooze;
     else pr.snooze={mode,until:at(-60)};
    }
    return route.fulfill({json:path==='/api/state'?state:path.endsWith('readiness')?{pr,readiness:{head:pr.headRefOid,rows:[]}}:{}});
   }
   const file='public'+(path==='/'?'/index.html':path);
   if(path==='/brand.js')return route.fulfill({contentType:'text/javascript',body:''});
   return existsSync(file)?route.fulfill({path:file}):route.abort();
  });
  try{
   await page.goto('http://milo.test/?page=mission');
   await page.locator('[data-do=missionActivity][data-id=test]').click();
   await page.locator('#mc-summary').waitFor();
   assert.match(await page.locator('#mc-summary').innerText(),/1,234/);
   await page.locator('#mc-summary [data-do=nudgeJourney]').click();
   await page.locator('#journey-live .jl-station').first().waitFor();
   assert.match(await page.locator('#tab-live').innerText(),/Agent Graph/);
   assert.equal(await page.locator('#journey-live .jl-pick[aria-pressed=true]').getAttribute('data-id'),pr.id);
   if(process.env.GRAPH_SHOT)await page.screenshot({path:process.env.GRAPH_SHOT});
   await page.goBack();
   await page.locator('#mc-summary').waitFor();
   await page.locator('#mc-summary [data-do=prDetail]').click();
   await page.locator('[data-do=snoozePR][data-mode="1h"]').click();
   await page.locator('[data-do=snoozePR][data-mode=wake]').click();
   await page.locator('[data-do=snoozePR][data-mode=activity]').waitFor();
   assert.deepEqual(writes,['1h','wake']);
   await page.setViewportSize({width:375,height:810});
   await page.goto('https://phone.test/');
   await page.getByText('Snoozed').waitFor();
   assert.equal(await page.locator('#agents').innerText(),'2');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.deepEqual(errors,[]);
   console.log('Agent Graph, snooze, wake and mobile rendering passed.');
  }catch(e){console.error(errors,(await page.locator('body').innerText()).slice(0,500));throw e;}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
