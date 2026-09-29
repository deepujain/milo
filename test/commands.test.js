import test from 'node:test';import assert from 'node:assert/strict';import {commandSpec,commandPrompt,commandNames} from '../lib/commands.js';
const projects=[{id:'a',name:'A',repo:'owner/a'},{id:'b',name:'B',repo:'owner/b',repairOnly:true},{id:'c',name:'C',repo:'owner/c'}],registry='| C | owner/c | Untracked | ignored |';
test('command scopes preserve untracked and repair-only restrictions',()=>{
 assert.deepEqual(commandSpec({command:'repair',target:'all'},projects,registry).scope.map(p=>p.id),['a','b']);
 assert.deepEqual(commandSpec({command:'launch',target:'all'},projects,registry).scope.map(p=>p.id),['a']);
 assert.throws(()=>commandSpec({command:'launch',target:'b'},projects,registry),/does not allow/);
 assert.throws(()=>commandSpec({command:'status',target:'c'},projects,registry),/untracked/);
 assert.throws(()=>commandSpec({command:'fill',target:'a'},projects),/supported/);
});
test('status cannot grant writes; landing requires explicit publication and mode',()=>{
 const s=commandSpec({command:'status',target:'a',publish:true,merge:true},projects);assert.equal(s.publish,false);assert.equal(s.merge,false);assert.match(commandPrompt(s,'/root'),/Read-only status/);
 assert.equal(commandSpec({command:'loop',target:'a',publish:true,merge:true},projects).merge,false);
 assert.equal(commandSpec({command:'autopilot',target:'a',publish:true,merge:true},projects).merge,true);
 assert.match(commandPrompt(commandSpec({command:'repair',target:'a'},projects),'/root'),/no pushes/);
});
test('chain and bootstrap validate explicit repository inputs; all modes route',()=>{
 assert.throws(()=>commandSpec({command:'chain',prUrls:'https://github.com/owner/a/pull/1'},projects),/two ordered/);
 assert.throws(()=>commandSpec({command:'bootstrap',repository:'file:///tmp'},projects),/GitHub/);
 for(const command of commandNames){const data={command,target:'a',repository:'https://github.com/owner/a',prUrls:command==='chain'?'https://github.com/owner/a/pull/1 https://github.com/owner/a/pull/2':''};assert.equal(commandSpec(data,projects).command,command);}
});

test('bootstrap scope comes only from the repository URL, not a stale selection',()=>{const spec=commandSpec({command:'bootstrap',target:'a',repository:'https://github.com/new/project'},projects);assert.deepEqual(spec.scope,[]);assert.match(commandPrompt(spec,'/root'),/EXACTLY these repositories: https:\/\/github.com\/new\/project/);});
test('selected PRs constrain Repair and Learn and reject cross-project or closed repairs',()=>{
 const prs=[{id:'one',repo:'owner/a',number:1,url:'https://github.com/owner/a/pull/1',state:'OPEN'},{id:'two',repo:'owner/a',number:2,url:'https://github.com/owner/a/pull/2',state:'CLOSED'},{id:'other',repo:'owner/b',url:'https://github.com/owner/b/pull/3',state:'OPEN'}];
 const repair=commandSpec({command:'repair',target:'a',prIds:['one']},projects,'',prs);
 assert.equal(repair.prs.length,1);assert.match(commandPrompt(repair,'/root'),/Only operate on these selected PRs/);
 const learn=commandSpec({command:'learn',target:'a',prIds:['one','two']},projects,'',prs);assert.equal(learn.prs.length,2);
 assert.throws(()=>commandSpec({command:'repair',target:'a',prIds:['two']},projects,'',prs),/open PRs/);
 assert.throws(()=>commandSpec({command:'repair',target:'a',prIds:['other']},projects,'',prs),/current project/);
 assert.throws(()=>commandSpec({command:'repair',target:'a',prIds:['missing']},projects,'',prs),/no longer available/);
 assert.throws(()=>commandSpec({command:'repair',target:'a',prIds:['one','one']},projects,'',prs),/only be selected once/);
});
test('Chain preserves explicit order and a dashboard-visible paused project permits only Status',()=>{
 const prs=[{id:'one',repo:'owner/a',url:'https://github.com/owner/a/pull/1',state:'OPEN'},{id:'two',repo:'owner/a',url:'https://github.com/owner/a/pull/2',state:'OPEN'}];
 assert.deepEqual(commandSpec({command:'chain',target:'a',prIds:['two','one']},projects,'',prs).prs.map(p=>p.number),[2,1]);
 const registry='| A | owner/a | Untracked | N/A | Dashboard visible |';
 assert.equal(commandSpec({command:'status',target:'a'},projects,registry).command,'status');
 assert.throws(()=>commandSpec({command:'repair',target:'a',prIds:['one']},projects,registry,prs),/untracked/);
});

test('Explain PR is scoped and read-only even when write flags are supplied',()=>{
 const projects=[{id:'p',name:'P',repo:'owner/repo'}],prs=[{id:'one',repo:'owner/repo',url:'https://github.com/owner/repo/pull/1',state:'OPEN'}];
 const spec=commandSpec({command:'status',intent:'explain',target:'p',prIds:['one'],publish:true,merge:true},projects,'',prs);
 assert.equal(spec.explain,true);assert.equal(spec.publish,false);assert.equal(spec.merge,false);assert.equal(spec.readOnly,true);
 assert.throws(()=>commandSpec({command:'status',intent:'explain',target:'p'},projects),/Select PRs/);
});
