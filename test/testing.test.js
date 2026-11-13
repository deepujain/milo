import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pngSize,readTesting,settleTesting,testingDir,TESTING_IMAGE} from '../lib/testing.js';

test('a testing run without pictures keeps the pictures an earlier run saved, and one with pictures replaces them', async()=>{
 const root=await mkdtemp(join(tmpdir(),'warpspeed-settle-')),dir=join(root,'testing'),next=join(root,'testing-next');
 await mkdir(dir);await writeFile(join(dir,'1-before.png'),'x');await writeFile(join(dir,'comment.md'),'old');
 await mkdir(next);await writeFile(join(next,'problem.md'),'blocked');
 assert.equal(await settleTesting(next,dir),false);
 assert.deepEqual((await readdir(dir)).sort(),['1-before.png','comment.md']);
 assert.deepEqual(await readdir(root),['testing']);
 await mkdir(next);await writeFile(join(next,'1-after.png'),'y');
 assert.equal(await settleTesting(next,dir),true);
 assert.deepEqual(await readdir(dir),['1-after.png']);
 await mkdir(next);await writeFile(join(next,'problem.md'),'blocked');
 const empty=join(root,'none');
 assert.equal(await settleTesting(next,empty),true);
 assert.deepEqual(await readdir(empty),['problem.md']);
});

test('testing evidence lists before before after, keeps the problem and the comment, and ignores other files', async()=>{
 const dir=await mkdtemp(join(tmpdir(),'warpspeed-testing-'));
 for(const n of ['14049-after.png','14049-before.png','notes.txt','extra.jpg'])await writeFile(join(dir,n),'x');
 await writeFile(join(dir,'comment.md'),'Before and after.\n');
 await writeFile(join(dir,'problem.md'),'Calls fail and the docs do not say why.\n');
 const t=await readTesting(dir);
 assert.deepEqual(t.images.map(f=>[f.name,f.side]),[['14049-before.png','before'],['14049-after.png','after'],['extra.jpg','']]);
 assert.equal(t.comment,'Before and after.');
 assert.equal(t.problem,'Calls fail and the docs do not say why.');
 assert.ok(t.at);
});

test('a PR with no testing folder has no evidence', async()=>{
 const t=await readTesting(join(tmpdir(),'warpspeed-testing-missing-'+Date.now()));
 assert.deepEqual([t.images,t.problem,t.comment,t.at],[[],'','',null]);
});

test('only plain image names can be served from the folder', ()=>{
 assert.ok(TESTING_IMAGE.test('14049-before.png'));
 for(const n of ['../pr.json','a/b.png','comment.md','x.svg'])assert.equal(TESTING_IMAGE.test(n),false,n);
 assert.match(testingDir('/d',{repo:'NVIDIA/NemoClaw',number:14049},[{id:'nvidia--nemoclaw',repo:'NVIDIA/NemoClaw'}]),/archive\/nvidia--nemoclaw\/14049\/testing$/);
});

test('a PNG header gives the picture size the window lays out with', ()=>{
 const buf=Buffer.alloc(24);buf.writeUInt32BE(0x89504e47,0);buf.write('IHDR',12,'latin1');buf.writeUInt32BE(2200,16);buf.writeUInt32BE(1102,20);
 assert.deepEqual(pngSize(buf),{width:2200,height:1102});
 assert.equal(pngSize(Buffer.from('not a png at all, really')),null);
});
