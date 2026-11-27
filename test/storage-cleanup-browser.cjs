// Run against a local Warp Speed server. API writes are intercepted, so real worktrees stay untouched.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:1100}}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  const GiB=2**30,offers=[{repo:'idle/project',path:'/fixture/idle/checkout',title:'Project checkout',state:'IDLE_PROJECT',kind:'checkout',bytes:2*GiB,keep:null,verified:true},{repo:'example/project',path:'/fixture/issue-8',title:'issue-8',state:'IDLE',bytes:GiB,keep:'Has uncommitted changes',verified:true}];
  const disk={at:new Date().toISOString(),projects:[{repo:'example/project',checkout:GiB,active:0,older:GiB,cache:0,trees:offers.filter(o=>!o.kind).map(o=>({path:o.path,name:o.title,bytes:o.bytes,kind:'loose'}))},{repo:'idle/project',checkout:2*GiB,active:0,older:0,cache:0,trees:[]}]};
  let remaining=[...offers],legacy=false;
  await page.route('**/api/**',async route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   if(path==='/api/disk')return route.fulfill({json:disk});
   if(path==='/api/cleanup'){
    if(req.method()==='GET')return route.fulfill({json:{offers:remaining,idleProjects:[{repo:'example/project',bytes:GiB,reason:'Has local changes',reclaimable:0}],...(legacy?{}:{checkedAt:new Date().toISOString()}),errors:[]}});
    const body=req.postDataJSON();writes.push(body);
    const removed=remaining.filter(o=>body.paths.includes(o.path));remaining=remaining.filter(o=>!body.paths.includes(o.path));
    return route.fulfill({json:{removed,offers:remaining,failed:[],freed:removed.reduce((n,o)=>n+o.bytes,0)}});
   }
   if(req.method()!=='GET')return route.abort();
   return route.continue();
  });
  await page.goto(`${process.env.BASE_URL||'http://localhost:4317'}/?page=settings`);
  const card=page.locator('.fx-card').filter({hasText:'Project storage'});
  await card.getByRole('button',{name:'Free up 2.0 GB',exact:true}).waitFor({timeout:30000});
  assert.equal(await card.locator('.pc-strip').count(),1,'Overview keeps the Orbit usage bar');
  assert.match(await card.innerText(),/Idle project files/,'the usage bar identifies reclaimable idle checkouts');
  await card.locator('.disk-tabs [data-view="cleanup"]').click();
  assert.equal(await card.locator('.disk-cleanup-row').count(),2);
  await card.getByRole('heading',{name:'Projects without open PRs'}).waitFor();
  assert.match(await card.innerText(),/Published code can be downloaded again/);
  await card.getByRole('button',{name:'Select safe folders',exact:true}).click();
  assert.equal(await card.locator('.disk-cleanup-row[aria-pressed="true"]').count(),1,'local changes are not selected in bulk');
  await card.getByRole('button',{name:/Delete 1 folder/}).click();
  assert.equal(writes.length,0,'the first click shows confirmation');
  await card.getByRole('button',{name:'Confirm: delete 1 folder',exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll('.disk-cleanup-row').length===1);
  assert.deepEqual(writes,[{paths:['/fixture/idle/checkout'],discardChanges:false}]);
  assert.match(await card.innerText(),/Has uncommitted changes/);
  await page.setViewportSize({width:390,height:844});
  await card.scrollIntoViewIfNeeded();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Cleanup fits a narrow window');
  assert.deepEqual(errors,[]);
  await page.waitForFunction(()=>!document.querySelector('.disk-progress'));
  if(process.env.SCREENSHOT)await page.screenshot({path:process.env.SCREENSHOT,clip:await card.boundingBox()});
  legacy=true;await card.locator('.disk-cleanup-heading [data-do="cleanupScan"]').click();
  await card.getByText(/Cleanup check failed: Server update pending/).waitFor();
  assert.equal(await card.locator('.disk-cleanup-row').count(),0,'an older backend cannot offer unverified folders for deletion');
  assert.equal(writes.length,1);
  console.log('PASS: Orbit overview, cleanup rows, safe selection, confirmation, deletion totals, narrow layout, backend compatibility and no browser errors.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
