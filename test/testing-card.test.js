// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import {writeFileSync,mkdtempSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {testingCard} from '../lib/testing-card.js';
import {commandSpec,commandPrompt} from '../lib/commands.js';
import {testingComment} from '../lib/testing.js';

const transcript=['## A. Rebuild a name that is not registered','$ nemoclaw nope rebuild --yes','Sandbox \'nope\' does not exist.','[exit=1]','$ # registry unchanged','plain <output> & more',''].join('\n');

test('a testing card shows scenarios, commands, results and the changed lines in the before or after tone',()=>{
 const html=testingCard({side:'before',title:'BEFORE · PR #7 base abc1234',setup:'A throwaway home',verdict:'Framed: no',bad:['does not exist'],good:['preflight failed'],transcript});
 assert.match(html,/<div class="t">BEFORE · PR #7 base abc1234<\/div><div class="b bad">Framed: no<\/div>/);
 assert.match(html,/<div class="s">A throwaway home<\/div>/);
 assert.match(html,/<div class="q">A\. Rebuild a name that is not registered<\/div>/);
 assert.match(html,/<div class="cmd">\$ nemoclaw nope rebuild --yes<\/div>/);
 assert.match(html,/<div class="out bad">Sandbox 'nope' does not exist\.<\/div>/);
 assert.match(html,/<div class="meta">\[exit=1\]<\/div>/);
 assert.match(html,/<div class="note"># registry unchanged<\/div>/);
 assert.match(html,/plain &lt;output&gt; &amp; more/,'output is escaped');
 assert.match(testingCard({side:'after',verdict:'Framed: yes',transcript:''}),/<div class="b good">Framed: yes<\/div>/);
});

test('the card script renders a transcript file from the command line',()=>{
 const dir=mkdtempSync(join(tmpdir(),'card-')),file=join(dir,'t.txt');writeFileSync(file,transcript);
 const out=execFileSync(process.execPath,[new URL('../scripts/testing-card.js',import.meta.url).pathname,'--side','after','--title','AFTER · PR #7 at def5678','--good','does not','--good','other',file],{encoding:'utf8'});
 assert.match(out,/AFTER · PR #7 at def5678/);assert.match(out,/<div class="out good">Sandbox 'nope' does not exist\.<\/div>/);
});

test('before and after testing makes two pictures with the card and a plain comment',()=>{
 const known=[{id:'p1',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/7'}];
 const p=commandPrompt(commandSpec({command:'repair',intent:'testing',target:'a',prIds:['p1']},[{id:'a',name:'A',repo:'owner/a'}],'',known),'/ws',{testingDir:'/d'});
 assert.match(p,/exactly two pictures, 7-before\.png and 7-after\.png, never more/);
 assert.match(p,/each is a lettered scenario/);
 assert.match(p,/node \/ws\/scripts\/testing-card\.js --side before\|after --title "BEFORE · PR #7 base <short merge base SHA>"/);
 assert.match(p,/"Before \(base of this PR\): \.\.\." and "After \(this PR\): \.\.\."/);
 assert.match(p,/no headings, lists, tables, tool versions, picture file names or reproduction scripts/);
 assert.match(p,/do not wrap paragraphs in Markdown quote markers \(>\) or add an AI-assisted opening/);
 assert.doesNotMatch(p,/before-2/);
 assert.match(p,/put it in the same transcript as a line !\[what it shows\]\(that-file\.png\)/,'a product page goes through the same card');
 assert.match(p,/Never write your own HTML header for a picture\./);
});

test('a page screenshot sits in the card with the same header, framed in the side tone and embedded from its file',()=>{
 const t=['## A. Open Settings and try the update','$ # Settings → Updates','![Update status](shot.png)'].join('\n');
 assert.match(testingCard({side:'before',verdict:'Kept: no',transcript:t}),/<figure class="shot bad"><img src="shot\.png" alt="Update status"><figcaption>Update status<\/figcaption><\/figure>/);
 const dir=mkdtempSync(join(tmpdir(),'card-')),file=join(dir,'t.txt');writeFileSync(file,t);writeFileSync(join(dir,'shot.png'),Buffer.from([137,80,78,71]));
 const out=execFileSync(process.execPath,[new URL('../scripts/testing-card.js',import.meta.url).pathname,'--side','after','--verdict','Kept: yes',file],{encoding:'utf8'});
 assert.match(out,/<figure class="shot good"><img src="data:image\/png;base64,iVBORw==" alt="Update status">/);
 assert.match(out,/<div class="b good">Kept: yes<\/div>/);
});

test('a page screenshot shows at its CSS size, never stretched to the card, and the comment reads whole without pictures',()=>{
 const t='![Guide](g.png)',png=Buffer.alloc(24);png.writeUInt32BE(0x89504e47,0);png.write('IHDR',12,'latin1');png.writeUInt32BE(1080,16);png.writeUInt32BE(400,20);
 assert.match(testingCard({transcript:t,image:()=>({src:'g.png',width:1080})}),/<img src="g\.png" alt="Guide" style="width:540px">/,'a 2x shot shows at half its pixels');
 assert.match(testingCard({transcript:t}),/<img src="g\.png" alt="Guide">/);
 assert.match(testingCard({transcript:''}),/\.shot img\{display:block;max-width:100%;height:auto\}/,'never enlarged past its size');
 const dir=mkdtempSync(join(tmpdir(),'card-')),file=join(dir,'t.txt');writeFileSync(file,t);writeFileSync(join(dir,'g.png'),png);
 assert.match(execFileSync(process.execPath,[new URL('../scripts/testing-card.js',import.meta.url).pathname,file],{encoding:'utf8'}),/style="width:540px"/);
 const known=[{id:'p1',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/7'}];
 const p=commandPrompt(commandSpec({command:'repair',intent:'testing',target:'a',prIds:['p1']},[{id:'a',name:'A',repo:'owner/a'}],'',known),'/ws',{testingDir:'/d'});
 assert.match(p,/1100px-wide viewport and deviceScaleFactor 2/);
 assert.match(p,/never mention pictures, screenshots, images or attachments, and never say anything will follow/);
 assert.equal(testingComment('> I ran it — twice.\n>\n> Before (base of this PR): failed.'),'I ran it, twice.\n\nBefore (base of this PR): failed.');
});

test('macOS renders a real terminal transcript to a joinable PNG without a browser',{skip:process.platform!=='darwin'},async()=>{
 const {decodePng}=await import('../lib/png-join.js');
 const file=join(mkdtempSync(join(tmpdir(),'milo-native-')),'sample.txt');
 writeFileSync(file,transcript);
 const image=execFileSync(process.execPath,[new URL('../scripts/testing-card.js',import.meta.url).pathname,'--png','--side','before','--title','BEFORE','--bad','does not exist',file]);
 const decoded=decodePng(image);
 assert.equal(decoded.width,2200);
 assert.ok(decoded.height>200);
});
