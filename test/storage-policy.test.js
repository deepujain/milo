import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectUsesExternalStorage} from '../public/project-priority.js';
import {worktreeHome} from '../lib/checkouts.js';
import {addProgress} from '../public/run-progress.js';

const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');
function fixture(){
 const project={id:'active',repo:'owner/project'},core={id:'core',repo:'owner/core'};
 const store={state:{projects:[project,core],settings:{externalStorage:{id:'drive',autoCold:true},quotaProtection:{priorityProjects:['core']},workspaces:{'owner/project':'/internal/owner/project/checkout','owner/core':'/internal/owner/core/checkout'}}},save(){}};
 const pending=new Function('store','root','worktreeBase','worktreeHome','projectUsesExternalStorage','existsSync',/function storageMovePending\(project\)\{[\s\S]*?\n\}/.exec(source)[0]+';return storageMovePending;')(store,'/engine',()=>'/internal',worktreeHome,projectUsesExternalStorage,()=>true);
 return {project,core,store,pending};
}

test('work waits for a verified external move and cannot fall back to an internal build',async()=>{
 const {project,core,store,pending}=fixture(),cleaningProjects=new Set();let moves=0,connected=true;
 const assertStorage=new Function('store','cleaningProjects','storageMovePending','assertExternal','autoStorageTick','busyError',/async function storageAssert\(spec,continuing=false\)\{[\s\S]*?\n\}/.exec(source)[0]+';return storageAssert;')(
  store,cleaningProjects,pending,async()=>{if(!connected)throw Object.assign(new Error('Drive disconnected'),{storageHold:true,busy:true});},()=>moves++,message=>Object.assign(new Error(message),{busy:true}));
 const spec={command:'goal',scope:[project]};
 await assert.rejects(assertStorage(spec),e=>e.storageHold&&/queued for the external drive/.test(e.message));assert.equal(moves,1);
 await assert.doesNotReject(assertStorage(spec,true),'an agent finishing its current turn is not displayed as storage-blocked');
 connected=false;await assert.rejects(assertStorage(spec),/Drive disconnected/);
 await assert.doesNotReject(assertStorage({...spec,scope:[core]}),'Core keeps working without the external drive');
 store.state.settings.projectStorage={'owner/project':{location:'external'}};
 await assert.rejects(assertStorage(spec),/Drive disconnected/);
 connected=true;await assert.doesNotReject(assertStorage(spec));assert.equal(moves,1,'verified placement releases the admission hold');
 cleaningProjects.add(project.repo);await assert.rejects(assertStorage(spec),e=>e.storageHold&&/moving or recovering/.test(e.message));
 cleaningProjects.clear();delete store.state.settings.projectStorage;
 store.state.settings.externalStorage.autoCold=false;
 await assert.doesNotReject(assertStorage(spec),'turning automatic placement off preserves internal work');
});

test('a Repair yields only between agent turns and retains its conversation, publication permission and evidence',()=>{
 const {project,store,pending}=fixture();let saves=0,events=0;store.save=()=>saves++;
 const yieldStorage=new Function('storageMovePending','addProgress','store','broadcast',/function yieldGoalForStorage\(run,spec\)\{[\s\S]*?\n\}/.exec(source)[0]+';return yieldGoalForStorage;')(pending,addProgress,store,()=>events++);
 const rounds=[{round:1,head:'candidate',ended:'now'}],permissions={publish:true},evidence={commit:'candidate'};
 const run={id:'repair',status:'running',agentExecuting:true,threadId:'saved-thread',goal:{round:2,state:'working',rounds},permissions,evidence};
 const spec={command:'goal',scope:[project]};
 assert.equal(yieldStorage(run,spec),false);assert.equal(run.status,'running');assert.equal(saves,0,'an executing agent is never interrupted');
 run.agentExecuting=false;assert.equal(yieldStorage(run,spec),true);
 assert.equal(run.status,'interrupted');assert.equal(run.resumeGoal,true);assert.equal(run.goal.state,'waiting');
 assert.equal(run.threadId,'saved-thread');assert.equal(run.goal.rounds,rounds);assert.equal(run.permissions,permissions);assert.equal(run.evidence,evidence);
 assert.equal(saves,1);assert.equal(events,1);
 store.state.settings.projectStorage={'owner/project':{location:'external'}};
 assert.equal(yieldStorage({...run,status:'running'},spec),false,'a verified external project does not yield repeatedly');
});
