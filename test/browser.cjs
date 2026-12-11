// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Set PLAYWRIGHT_MODULE to an existing Playwright installation, or npm install --no-save playwright.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try {
 const page=await browser.newPage({viewport:{width:1512,height:1100},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{localStorage.setItem('warpspeed-data-version','2');localStorage.setItem('warpspeed-source','demo');});
 await page.goto('http://localhost:4317');await page.waitForTimeout(700);
 await page.getByRole('tab',{name:/Chain/}).click();await page.getByText('3 connected changes').waitFor();
 await page.getByRole('tab',{name:/Goal/}).click();await page.getByText('Your agent has the next move.').waitFor();
 await page.getByRole('tab',{name:/Autopilot/}).click();
 await page.getByRole('button',{name:/See it in motion/}).click();await page.getByText('DEMO COMPLETE',{exact:false}).waitFor({timeout:10000});
 assert.ok(await page.locator('#confetti i').count()>0,'demo merge celebrates');
 await page.getByRole('button',{name:/Replay journey/}).click();
 await page.getByRole('button',{name:/Pause preview/}).click();
 await page.getByRole('button',{name:/Add streaming responses/}).click();
 await page.getByRole('button',{name:'Reviews',exact:true}).click();await page.getByText('Handle a disconnected stream before sending chunks').waitFor();
 await page.getByRole('button',{name:'Close dialog'}).click();
 await page.getByRole('button',{name:'Pull requests',exact:false}).first().click();
 await page.getByRole('textbox',{name:'Search pull requests'}).fill('expired sessions');
 assert.equal(await page.locator('.pr-row').count(),1);
 await page.getByRole('button',{name:'Mission control'}).click();
 await page.getByRole('button',{name:'Add pull request'}).click();
 await page.locator('#pr-url').fill('https://evil.example/a/b/pull/1');
 await page.getByRole('button',{name:'Connect pull request'}).click();await page.locator('.form-error').filter({hasText:'Paste a GitHub'}).waitFor();
 await page.getByRole('button',{name:'Close dialog'}).click();
 await page.getByRole('button',{name:'Settings',exact:true}).click();assert.ok(await page.locator('#workspace').count());await page.keyboard.press('Escape');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.waitForTimeout(4500);await page.locator('h1').click();
 fs.mkdirSync('artifacts',{recursive:true});await page.screenshot({path:'artifacts/warpspeed-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(600);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'artifacts/warpspeed-mobile.png',fullPage:true});
 await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
 assert.deepEqual(errors,[]);console.log('PASS: modes, journey, celebration, details, search, invalid import, settings, responsive layout, no JS errors.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
