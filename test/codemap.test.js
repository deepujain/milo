// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {parseImports,resolveImport,buildMap,layoutMap,areaOf,isSource,codeOnly,tsOutDirs,classifyFile} from '../lib/codemap.js';
import {indexMap,prView,chainOf,overlapView,heatView,seedsOf,isTest,isE2E,testReach,coverageView,testsFor,churnView,folderTree,findFolder,squarify,layoutTree} from '../public/codemap.js';

const specs=(path,text)=>parseImports(path,text).map(x=>x.spec);

test('imports are read for each language the map draws',()=>{
 assert.deepEqual(specs('a.ts',`import x from './b';\nexport {y} from "../c.js";\nimport './side';\nconst z=require('./d');\nawait import('./e');`),['./b','../c.js','./side','./d','./e']);
 assert.deepEqual(specs('pkg/a.py','from .util import parse, Thing\nimport os, json\n'),['.util','.util.parse','.util.Thing','os','json']);
 assert.deepEqual(specs('pkg/b.py','from pkg.core import (\n  one,\n  two as t,\n)\nx = 1\n'),['pkg.core','pkg.core.one','pkg.core.two']);
 assert.deepEqual(specs('src/lib.rs','pub mod net;\nmod fs;\nuse crate::net::client;\n'),['net','fs','crate::net::client']);
 assert.deepEqual(specs('cmd/main.go','import (\n "fmt"\n "example.com/app/pkg/x"\n)\n'),['fmt','example.com/app/pkg/x']);
 assert.deepEqual(specs('scripts/run.sh','source ./lib/common.sh\n. lib/env.sh\n'),['./lib/common.sh','lib/env.sh']);
});

test('each import keeps the line its statement starts on',()=>{
 const got=parseImports('a.ts','// header\nimport {\n  a,\n  b,\n} from "./x";\n\nconst y = require("./y");\n');
 assert.deepEqual(got.map(x=>[x.spec,x.line]),[['./x',2],['./y',7]]);
});

test('imports in comments and generated code are not this file\'s imports',()=>{
 const ts='// see import x from "./not-a"\n/* import "./not-b" */\nconst script=`\nimport y from "./not-c";\nrequire("./not-d")\n${`nested ${"x"}`}`;\nconst re=/`/;\nimport z from "./real";\n';
 assert.deepEqual(specs('a.ts',ts),['./real']);
 assert.equal(parseImports('a.ts',ts)[0].line,8,'blanking keeps every line in place');
 assert.deepEqual(specs('a.py','# from x import y\n"""\nfrom docs import example\n"""\nfrom .real import z\n'),['.real','.real.z']);
 assert.equal(codeOnly('a\n// b\nc','ts').split('\n').length,3);
});

test('imports resolve to repository files and packages are left out',()=>{
 const files=new Set(['src/a.ts','src/b/index.ts','src/c.ts','src/d.cts','pkg/__init__.py','pkg/util.py','src/lib.rs','src/net.rs','src/net/client.rs']);
 assert.equal(resolveImport('src/a.ts',{spec:'./b'},files),'src/b/index.ts');
 assert.equal(resolveImport('src/a.ts',{spec:'./c.js'},files),'src/c.ts');
 assert.equal(resolveImport('src/a.ts',{spec:'./d.cjs'},files),'src/d.cts');
 assert.equal(resolveImport('src/a.ts',{spec:'react'},files),null);
 assert.equal(resolveImport('pkg/a.py',{spec:'.util',kind:'from'},files),'pkg/util.py');
 assert.equal(resolveImport('src/lib.rs',{spec:'net',kind:'mod'},files),'src/net.rs');
 assert.equal(resolveImport('src/lib.rs',{spec:'crate::net::client',kind:'use'},files),'src/net/client.rs');
 const go=new Map([['pkg/x','pkg/x/x.go']]);
 assert.equal(resolveImport('cmd/main.go',{spec:'example.com/app/pkg/x'},files,{goModule:'example.com/app',goDirs:go}),'pkg/x/x.go');
 assert.equal(resolveImport('cmd/main.go',{spec:'fmt'},files,{goModule:'example.com/app',goDirs:go}),null);
});

test('areas group by the folder that names a part of the code, and only vendored code is left out',()=>{
 assert.equal(areaOf('README.sh'),'(root)');
 assert.equal(areaOf('src/cli/run.ts'),'src/cli');
 assert.equal(isSource('src/a.ts'),true);
 assert.equal(isSource('test/e2e/fixtures/run.sh'),true,'fixtures are code that tests run');
 assert.equal(isSource('src/messaging/build/applier.mts'),true);
 assert.equal(isSource('node_modules/x/index.js'),false);
 assert.equal(isSource('src/types.d.ts'),false);
 assert.equal(isSource('docs/a.md'),false);
});

const repo=[
 {path:'src/core/base.ts',text:'export const x=1;\n'},
 {path:'src/core/util.ts',text:"import {x} from './base';\n"},
 {path:'src/cli/run.ts',text:"import '../core/util';\nimport '../core/base';\n"},
 {path:'src/api/serve.ts',text:"import '../core/util';\n"},
 {path:'scripts/go.sh',text:'echo hi\n'}
];

test('the map is file by file when it fits and by folder when it does not',()=>{
 const m=buildMap(repo);
 assert.equal(m.grain,'file');
 assert.equal(m.nodes.length,5);
 assert.deepEqual(m.edges.map(e=>e.slice(0,2)).sort(),[['src/api/serve.ts','src/core/util.ts'],['src/cli/run.ts','src/core/base.ts'],['src/cli/run.ts','src/core/util.ts'],['src/core/util.ts','src/core/base.ts']]);
 assert.ok(m.edges.every(e=>e[2]>=1),'every edge cites a line');
 const f=buildMap(repo,{maxNodes:4});
 assert.equal(f.grain,'folder');
 assert.ok(f.nodes.length<=4);
 assert.ok(f.edges.every(([a,b])=>a!==b),'imports inside one folder do not draw a loop');
});

test('coverage counts every in-repo import, followed or not, and keeps the misses as samples',()=>{
 const files=[
  {path:'bin/cli.js',text:"require('../dist/lib/core');\nrequire('./gone');\nrequire('../data/table.json');\nrequire('yaml');\n"},
  {path:'src/lib/core.ts',text:'export {}\n'}
 ];
 const m=buildMap(files,{tree:new Set([...files.map(f=>f.path),'data/table.json'])});
 assert.deepEqual(m.edges,[['bin/cli.js','src/lib/core.ts',1]],'build output is drawn to the source it is built from');
 const c=m.coverage;
 assert.deepEqual([c.local,c.followed,c.build,c.data,c.missed,c.external],[3,1,1,1,1,1]);
 assert.deepEqual(c.missed_samples,[['bin/cli.js',2,'./gone']]);
});

test('tsconfig outDir and rootDir become repository paths',()=>{
 assert.deepEqual(tsOutDirs([{path:'pkg/tsconfig.json',text:'{\n // built\n "compilerOptions": {"outDir": "dist", "rootDir": "src",},\n}'}]),[['pkg/dist','pkg/src']]);
 assert.deepEqual(tsOutDirs([{path:'tsconfig.json',text:'{"compilerOptions":{"noEmit":true}}'}]),[]);
});

test('height follows import depth, and the layout is the same every time',()=>{
 const a=layoutMap(buildMap(repo)),b=layoutMap(buildMap(repo)),at=id=>a.nodes.find(n=>n.id===id);
 assert.ok(at('src/core/base.ts').y<at('src/core/util.ts').y);
 assert.ok(at('src/core/util.ts').y<at('src/cli/run.ts').y);
 assert.equal(at('src/core/base.ts').usedBy,2);
 assert.deepEqual(a.nodes,b.nodes);
});

test('each PR file is placed against today\'s main, with the reason when it is not on the map',()=>{
 const map=layoutMap(buildMap(repo)),ids=new Set(map.nodes.map(n=>n.id));
 const tree=new Set([...repo.map(f=>f.path),'README.md','vendor/x.js','src/big.ts']),ctx={ids,tree,large:new Set(['src/big.ts'])};
 const kind=(f,open=true)=>classifyFile(f,{...ctx,open}).kind;
 assert.equal(kind({path:'src/core/base.ts',status:'modified'}),'map');
 assert.equal(kind({path:'src/new.ts',status:'added'}),'new');
 assert.equal(kind({path:'src/moved.ts',status:'renamed',prev:'src/core/util.ts'}),'map','an open rename is still at its old path on main');
 assert.equal(classifyFile({path:'src/core/base.ts',status:'removed'},{...ctx,open:true}).removing,true);
 assert.equal(kind({path:'src/old.ts',status:'removed'},false),'removed');
 assert.equal(kind({path:'src/later-deleted.ts',status:'modified'},false),'gone');
 assert.equal(kind({path:'README.md',status:'modified'}),'not-source');
 assert.equal(kind({path:'vendor/x.js',status:'modified'}),'vendored');
 assert.equal(kind({path:'src/big.ts',status:'modified'}),'too-large');
 assert.equal(classifyFile({path:'src/core/base.ts',status:'modified'},{...ctx,open:false,otherBase:true}).kind,'other-base','a PR into another branch is not placed on this branch\'s map');
 assert.equal(classifyFile({path:'src/new.ts',status:'added'},{...ctx,open:false,after:true}).kind,'after','a PR that landed after the map\'s commit is not called missing');
});

const on=(...paths)=>paths.map(p=>({path:p,kind:'map',node:p}));

test('a PR lights its footprint and the files that import it, and each reached file knows why',()=>{
 const map=layoutMap(buildMap(repo)),ix=indexMap(map);
 const v=prView(map,ix,[...on('src/core/base.ts'),{path:'docs/guide.md',kind:'not-source'}]);
 const hop=id=>v.hop.get(ix.at.get(id));
 assert.equal(v.changed,1);
 assert.equal(v.kinds['not-source'].length,1,'a changed doc is counted, not drawn');
 assert.deepEqual(['src/core/base.ts','src/core/util.ts','src/cli/run.ts','src/api/serve.ts','scripts/go.sh'].map(hop),[0,1,1,2,undefined]);
 assert.equal(v.reached,3);
 assert.deepEqual(chainOf(v,ix.at.get('src/api/serve.ts')).map(i=>map.nodes[i].id),['src/api/serve.ts','src/core/util.ts','src/core/base.ts']);
 assert.equal(ix.line.get(`${ix.at.get('src/api/serve.ts')}>${ix.at.get('src/core/util.ts')}`),1,'the chain cites the import line');
 assert.equal(prView(map,ix,on('src/core/base.ts'),{radius:false}).reached,0);
 assert.equal(prView(map,ix,on('src/core/base.ts'),{hops:1}).reached,2);
});

test('open PRs that change the same files are paired, and landed PRs add up as heat',()=>{
 const map=layoutMap(buildMap(repo)),ix=indexMap(map);
 const prs=[{files:on('src/core/util.ts','src/cli/run.ts')},{files:on('src/core/util.ts')},{files:on('scripts/go.sh')}];
 const o=overlapView(map,ix,prs);
 assert.equal(o.shared,1);
 assert.deepEqual(o.pairs.map(r=>r.prs),[[0,1]]);
 const h=heatView(map,ix,prs);
 assert.equal(h.files,3);
 assert.equal(map.nodes[h.top[0][0]].id,'src/core/util.ts');
 assert.equal(h.top[0][1].length,2);
 assert.deepEqual(seedsOf(ix,[{path:'x.md',kind:'not-source'}]),[]);
});

const tested=[
 {path:'src/core/base.ts',text:'export const x=1;\n'},
 {path:'src/core/util.ts',text:"import {x} from './base';\n"},
 {path:'src/cli/run.ts',text:"import '../core/util';\n"},
 {path:'src/cli/orphan.ts',text:"import '../core/base';\n"},
 {path:'src/cli/run.test.ts',text:"import './run';\n"},
 {path:'test/e2e/flow.ts',text:"import '../../src/cli/orphan';\n"},
 {path:'src/lone.ts',text:'export {};\n'},
];

test('tests are told apart by folder and name, and end-to-end tests by an e2e folder or name',()=>{
 for(const p of ['test/a.ts','tests/a.py','src/__tests__/a.js','src/a.test.ts','src/a.spec.mjs','pkg/a_test.go','pkg/test_a.py','test/e2e/flow.sh','e2e/run.ts'])assert.ok(isTest(p),p);
 for(const p of ['src/a.ts','src/testing-utils.ts','src/attest.ts','latest/a.ts','src/contest.py'])assert.ok(!isTest(p),p);
 assert.ok(isE2E('test/e2e/flow.ts'));assert.ok(isE2E('test/e2e-sandbox.sh'));assert.ok(!isE2E('test/unit/a.ts'));
});

test('test reach follows imports from every test, and keeps end-to-end only reach apart',()=>{
 const map=layoutMap(buildMap(tested)),ix=indexMap(map),id=p=>ix.at.get(p),r=testReach(map,ix);
 assert.ok(r.unit.has(id('src/core/base.ts')),'reached through run and util');
 assert.ok(!r.unit.has(id('src/cli/orphan.ts'))&&r.e2e.has(id('src/cli/orphan.ts')),'only the end-to-end test imports it');
 const c=coverageView(map,ix);
 assert.deepEqual({source:c.source,tests:c.tests,reached:c.reached,unit:c.unit,e2eOnly:c.e2eOnly},{source:5,tests:2,reached:4,unit:3,e2eOnly:1});
 assert.deepEqual(c.gaps.map(i=>map.nodes[i].id),['src/lone.ts']);
 const v=prView(map,ix,on('src/core/base.ts','src/lone.ts')),t=testsFor(map,ix,v);
 assert.deepEqual(t.tests.map(i=>map.nodes[i].id).sort(),['src/cli/run.test.ts','test/e2e/flow.ts']);
 assert.equal(t.e2e,1);
 assert.deepEqual(t.untested.map(i=>map.nodes[i].id),['src/lone.ts']);
});

test('churn counts commits per file on the map, ranks hot files, and lists the untested ones',()=>{
 const map=layoutMap(buildMap(tested)),ix=indexMap(map);
 const files={'src/lone.ts':[9,3],'src/core/base.ts':[4,2],'src/cli/run.ts':[1,1],'docs/a.md':[7,2]};
 const v=churnView(map,ix,{days:90,files});
 assert.equal(v.touched,3);
 assert.deepEqual(v.top.map(([i,c])=>[map.nodes[i].id,c[0]]),[['src/lone.ts',9],['src/core/base.ts',4],['src/cli/run.ts',1]]);
 assert.deepEqual(v.risky.map(([i])=>map.nodes[i].id),['src/lone.ts'],'base is reached by a test, lone is not');
 assert.deepEqual(v.elsewhere,[['docs/a.md',[7,2]]]);
 assert.equal(v.level(9),3);assert.equal(v.level(1),0);
 const folders=layoutMap(buildMap(tested,{maxNodes:4})),fv=churnView(folders,indexMap(folders),{days:90,files});
 assert.equal(fv.elsewhere.length,1,'on a folder map each file counts toward its folder');
 assert.equal([...fv.by.values()].reduce((n,c)=>n+c[0],0),14);
});

test('the folder tree joins single-folder chains, and every box keeps its share of the area inside its parent',()=>{
 const map={nodes:[{id:'a/b/c/x.ts',lines:300},{id:'a/b/c/y.ts',lines:100},{id:'a/z.ts',lines:100},{id:'top.ts',lines:500}]};
 const t=folderTree(map),a=t.kids.get('a');
 assert.equal(t.size,1000);assert.equal(t.files,4);
 const bc=[...a.kids.values()].find(c=>c.leaf==null);
 assert.deepEqual([bc.name,bc.path],['b/c','a/b/c'],'a/b/c has one folder per level, shown as one box');
 assert.equal(findFolder(t,'a/b/c'),bc);
 const items=[{size:6},{size:3},{size:2},{size:1}],r=squarify(items,0,0,120,80);
 r.forEach((b,k)=>assert.ok(Math.abs(b.w*b.h-120*80*items[k].size/12)<1e-6,'area matches size'));
 for(const b of r){assert.ok(b.x>=-1e-9&&b.y>=-1e-9&&b.x+b.w<=120+1e-9&&b.y+b.h<=80+1e-9);}
 for(let i=0;i<r.length;i++)for(let j=i+1;j<r.length;j++){const p=r[i],q=r[j];assert.ok(p.x+p.w<=q.x+1e-9||q.x+q.w<=p.x+1e-9||p.y+p.h<=q.y+1e-9||q.y+q.h<=p.y+1e-9,'no overlap');}
 const boxes=layoutTree(t,0,0,400,300),leaves=boxes.filter(b=>b.t.leaf!=null);
 assert.equal(leaves.length,4);
 assert.ok(boxes.find(b=>b.t===a).head>0,'a top folder big enough gets a name strip');
});

test('the page draws no browser dropdowns',async()=>{
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.doesNotMatch(app,/<select\b/,'dropdowns use themedPick');
});

test('a hidden map tooltip is not displayed, though its own rule sets a display',async()=>{
 const css=await readFile(new URL('../public/styles.css',import.meta.url),'utf8');
 assert.match(css,/\.codemap-tip\{[^}]*display:grid/);
 assert.match(css,/\.codemap-tip\[hidden\]\{display:none\}/);
});
