// API writes are intercepted. No real project or external drive is changed.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:1000}}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  const now=Date.now(),home={id:'nvidia--nemoclaw',repo:'NVIDIA/NemoClaw',name:'NemoClaw',provider:'github'},cold={id:'quiet',repo:'a/quiet',name:'Quiet project',provider:'github',historyFull:true};
  const state={projects:[cold,home],prs:[{id:'p',repo:cold.repo,number:7,state:'OPEN',createdAt:new Date(now-30*864e5).toISOString(),author:{login:'me'},headRefOid:'abc',baseRefName:'main',statusCheckRollup:[],reviews:[],comments:[]}],runs:[],batches:[],events:[],settings:{priorityRepairOnly:true,workspaces:{'a/quiet':'/fixture/quiet'},quotaProtection:{priorityProjects:[home.id]}},celebrations:[],monitor:{prs:{}},capabilities:{}};
  const volume={name:'External drive',path:'/Volumes/Fixture',freeBytes:1.5*2**40,totalBytes:2*2**40};let external={configured:false,connected:false};
  await page.route('**/api/**',async route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   if(req.method()==='POST'){
    const body=req.postDataJSON();writes.push({path,body});
    if(path==='/api/settings'){Object.assign(state.settings,body);return route.fulfill({json:state.settings});}
    if(path==='/api/storage/external'){if(body.autoCold!==undefined)external.autoCold=body.autoCold;else external={configured:true,connected:true,autoCold:true,...volume,volume:volume.path,root:volume.path+'/WarpSpeed'};return route.fulfill({json:external});}
    if(path==='/api/storage/move')return route.fulfill({status:202,json:{moving:true}});
    return route.abort();
   }
   if(path==='/api/state')return route.fulfill({json:state});
   if(path==='/api/storage')return route.fulfill({json:{volumes:[volume],external,placements:{},moves:{}}});
   if(path==='/api/tidy')return route.fulfill({json:{plans:[]}});
   if(path==='/api/disk')return route.fulfill({json:{projects:[],at:new Date().toISOString()}});
   if(path==='/api/cleanup')return route.fulfill({json:{offers:[],checkedAt:new Date().toISOString()}});
   return route.continue();
  });
  await page.goto(`${process.env.BASE_URL||'http://localhost:4317'}/?page=settings`);
  await page.locator('#settings-priorities').waitFor();
  assert.equal(await page.locator('.callout').filter({hasText:'Priority PR repair focus'}).count(),0,'focus stays in Settings, without a repeated page banner');
  assert.deepEqual(await page.locator('.settings-tabs button').allTextContents(),['Projects and storage','Agents and allowance','Personal']);
  assert.equal(await page.locator('#settings-agent').count(),0,'agent details do not clutter project settings');
  assert.match(await page.locator('.priority-tier').first().innerText(),/Home.*NemoClaw/s);
  const coldGroup=page.locator('.priority-tier').filter({has:page.locator('summary').filter({hasText:/^Cold/})});
  await coldGroup.locator('summary').click();
  await page.getByRole('button',{name:'Use drive',exact:true}).click();
  await page.locator('#settings-external .pc-strip').waitFor();
  assert.match(await page.locator('#settings-external').innerText(),/1.5 TB free/);
  await coldGroup.getByText('Moves automatically',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Move to drive',exact:true}).count(),0,'cold storage does not ask the user to do the moving');
  await page.locator('label').filter({has:page.getByRole('switch',{name:/Move cold projects automatically/})}).click();
  await page.getByRole('button',{name:'Move to drive',exact:true}).click();
  assert.ok(writes.some(w=>w.path==='/api/storage/move'&&w.body.projectId===cold.id&&w.body.location==='external'));
  await page.getByRole('button',{name:'Agents and allowance',exact:true}).click();await page.locator('#settings-agent').waitFor();
  assert.equal(await page.locator('#settings-priorities').count(),0);
  await page.getByRole('button',{name:'Personal',exact:true}).click();await page.locator('#settings-appearance').waitFor();
  await page.getByRole('button',{name:'Projects and storage',exact:true}).click();
  const script=await page.evaluate(async()=>(await import('/page-scripts.js')).PAGE_SCRIPTS.settings);
  for(const step of script.steps){if(step.press)await page.locator(step.press).click();await page.getByRole('heading',{name:step.heading,exact:true}).waitFor();}
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'settings fits a narrow window');
  assert.deepEqual(errors,[]);
  if(process.env.SCREENSHOT)await page.screenshot({path:process.env.SCREENSHOT,fullPage:true});
  console.log('PASS: settings sections, home/cold groups, external Orbit chart, move action, responsive layout and no JS errors.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
