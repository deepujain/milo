const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 const context=await browser.newContext({viewport:{width:1512,height:1100},colorScheme:'dark'});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://localhost:4317');await page.waitForTimeout(800);await page.evaluate(()=>document.fonts.ready);
 assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'dark');
 assert.equal(await page.locator('.source-pill').innerText(),'Live GitHub');
 assert.equal(await page.evaluate(()=>document.fonts.check('16px Inter')),true);
 assert.equal(await page.locator('body').evaluate(e=>getComputedStyle(e).fontSize),'16px');
 await page.getByRole('button',{name:'Light mode',exact:true}).click();await page.reload();await page.waitForTimeout(600);
 assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'light');
 assert.equal(await page.getByRole('button',{name:'Light mode',exact:true}).getAttribute('aria-pressed'),'true');
 await page.locator('button.project-select').click();await page.getByRole('textbox',{name:'Find a project'}).fill('spark');
 assert.equal(await page.locator('.project-options [data-project-name]:visible').count(),1);
 await page.locator('.project-options [data-project="apache--spark"]').click();await page.waitForTimeout(300);
 assert.equal(await page.locator('.project-select strong').innerText(),'Spark');
 assert.ok((await page.locator('.pr-main').allTextContents()).every(text=>text.toLowerCase().includes('spark')));
 await page.reload();await page.waitForTimeout(700);assert.equal(await page.locator('.project-select strong').innerText(),'Spark');
 await page.getByRole('button',{name:'Projects',exact:true}).click();assert.equal(await page.locator('.project-card').count(),22);
 await page.locator('.project-card[data-project="ai-cli--ai-pim-utils"]').click();await page.getByText('This project uses GitLab. Its adapter is available, but live GitLab tracking is not connected.').waitFor();
 await page.locator('.project-select').click();await page.locator('.project-options [data-project="nvidia--nemoclaw"]').click();
 await page.getByRole('button',{name:'Dark mode',exact:true}).click();await page.waitForTimeout(250);
 await page.screenshot({path:'artifacts/starfighter-dark-v2.png',fullPage:true});
 await page.getByRole('button',{name:'Connection settings',exact:true}).click();await page.getByText('Credentials saved',{exact:true}).waitFor();await page.screenshot({path:'artifacts/starfighter-settings-dark.png'});await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Light mode',exact:true}).click();await page.waitForTimeout(250);await page.screenshot({path:'artifacts/starfighter-light-v2.png',fullPage:true});
 for(const theme of ['light','dark']){
   await page.getByRole('button',{name:theme==='light'?'Light mode':'Dark mode',exact:true}).click();
   for(const width of [390,768,1280,1512]){
    await page.setViewportSize({width,height:1000});await page.waitForTimeout(200);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${theme} overflow at ${width}`);
    assert.ok(parseFloat(await page.locator('.pr-main strong').first().evaluate(e=>getComputedStyle(e).fontSize))>=14);
    if(width===390)await page.screenshot({path:`artifacts/starfighter-mobile-${theme}-v2.png`,fullPage:true});
   }
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: local font, 16px body, persistent themes, real-data default, project discovery/search/switching/persistence, GitLab boundary, readable PRs and both palettes at four widths.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
