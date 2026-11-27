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
   if(path==='/api/state')return route.fulfill({json:{projects:[{id:'idle--project',repo:'idle/project',name:'Idle project',provider:'github'}],prs:[],runs:[],batches:[],events:[],settings:{workspaces:{'idle/project':'/fixture/idle/checkout'}},celebrations:[],capabilities:{}}});
   if(path==='/api/tidy')return route.fulfill({json:{plans:[]}});
   if(path==='/api/disk')return route.fulfill({json:disk});
   if(path==='/api/cleanup'){
    if(req.method()==='GET')return route.fulfill({json:{offers:remaining,idleProjects:[{repo:'example/project',bytes:GiB,reason:'Has local changes',reclaimable:0}],...(legacy?{}:{checkedAt:new Date().toISOString()}),errors:[]}});
    const body=req.postDataJSON();writes.push(body);
    const removed=remaining.filter(o=>body.paths.includes(o.path));remaining=remaining.filter(o=>!body.paths.includes(o.path));
    for(const o of removed){const project=disk.projects.find(p=>p.repo===o.repo);if(o.kind==='checkout')project.checkout=0;}
    return route.fulfill({json:{removed,offers:remaining,failed:[],freed:removed.reduce((n,o)=>n+o.bytes,0)}});
   }
   if(req.method()!=='GET')return route.abort();
   return route.continue();
  });
  await page.goto(`${process.env.BASE_URL||'http://localhost:4317'}/?page=settings`);
  const card=page.locator('.fx-card').filter({hasText:'Project storage'});
  await card.getByRole('button',{name:'Delete unused files · 2.0 GB',exact:true}).waitFor({timeout:30000});
  assert.equal(await card.locator('.pc-strip').count(),1,'Overview keeps the Orbit usage bar');
  assert.match(await card.innerText(),/Idle project files/,'the usage bar identifies reclaimable idle checkouts');
  assert.deepEqual(await card.locator('.disk-tabs button').allTextContents(),['Overview','Breakdown'],'cleanup stays in the existing views');
  assert.equal(await card.locator('.disk-cleanup-row').count(),2);
  const protectedFiles=card.locator('details.disk-idle-projects');
  assert.equal(await protectedFiles.getAttribute('open'),null,'protected projects do not fill the page by default');
  await protectedFiles.locator('summary').click();await protectedFiles.getByText('Kept',{exact:true}).waitFor();
  await card.locator('.disk-tabs [data-view="breakdown"]').click();
  assert.equal(await card.locator('.disk-map').count(),1);
  assert.equal(await card.locator('.disk-cleanup-row').count(),2,'Breakdown also keeps cleanup controls accessible');
  assert.equal(await protectedFiles.getAttribute('open'),'','expanded reasons survive rerenders');
  await card.locator('.disk-tabs [data-view="overview"]').click();
  assert.ok((await card.locator('.disk-actions').boundingBox()).y<(await card.locator('.disk-cleanup-list').first().boundingBox()).y,'delete controls appear above the list');
  if(process.env.SCREENSHOT)await card.screenshot({path:process.env.SCREENSHOT,animations:'disabled'});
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
  remaining=[];await card.locator('.disk-cleanup-heading [data-do="cleanupScan"]').click();
  await card.getByText('No removable files. Projects with local work are kept.',{exact:true}).waitFor();
  const emptyDelete=card.getByRole('button',{name:'Delete unused files',exact:true});
  await emptyDelete.waitFor();assert.equal(await emptyDelete.isDisabled(),true,'protected-only state keeps a visible disabled delete control');
  assert.match(await card.innerText(),/No removable files. Projects with local work are kept/);
  assert.equal(writes.length,1,'protected projects cannot be deleted');
  if(process.env.EMPTY_SCREENSHOT)await page.screenshot({path:process.env.EMPTY_SCREENSHOT,clip:await card.boundingBox()});
  legacy=true;await card.locator('.disk-cleanup-heading [data-do="cleanupScan"]').click();
  await card.getByText(/Cleanup check failed: Server update pending/).waitFor();
  assert.equal(await card.locator('.disk-cleanup-row').count(),0,'an older backend cannot offer unverified folders for deletion');
  assert.equal(writes.length,1);
  console.log('PASS: two storage views with inline cleanup, prominent delete controls, protected-only state, confirmation, progress, narrow layout and backend compatibility.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
