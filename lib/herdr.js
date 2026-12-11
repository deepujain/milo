// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {execFile} from 'node:child_process';
import {existsSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runLogPath} from './run-log.js';

/* Herdr mirrors each live agent run in its own tab of a "Warp Speed" space: the tab follows the run's full log, and when
   the run ends it drops to a shell in the run's folder. The run itself stays headless; Herdr only watches it. */
export const HERDR_SPACE='Warp Speed';
const APP='/Applications/Herdr.app/Contents/MacOS/Herdr';
const FOLLOW=join(dirname(fileURLToPath(import.meta.url)),'..','scripts','herdr-follow.mjs');
export const doneMarker=(dataDir,id)=>`${runLogPath(dataDir,id)}.done`;

const call=(file,args)=>new Promise((ok,no)=>execFile(file,args,{timeout:15000},(e,out)=>e?no(e):ok(String(out))));
export function herdrEnabled(env=process.env){return env.WARPSPEED_HERDR!=='off'&&!env.NODE_TEST_CONTEXT;}
function hcPath(env=process.env){return [env.HERDR_HC,join(homedir(),'.local','bin','hc'),'/opt/homebrew/bin/hc','/usr/local/bin/hc'].find(p=>p&&existsSync(p))||'';}
const appOpen=()=>call('/usr/bin/pgrep',['-x','Herdr']).then(()=>existsSync(APP),()=>false);
// Herdr answers on its socket only once a window is up, a few seconds after the process starts.
const spaces=()=>call(APP,['ls']).then(out=>JSON.parse(out).spaces||[]);
async function answering(ms=20000){
 for(const end=Date.now()+ms;;){try{return await spaces();}catch(e){if(Date.now()>end)throw e;}await new Promise(r=>setTimeout(r,400));}
}

/* One space per project, named after the repository, and one tab per run named by what it works on: "#14253 · repair",
   "issue #14074 · launch". Runs that touch no single PR or issue go to the Warp Speed space. */
export const herdrSpace=repo=>repo?String(repo).split('/').pop():HERDR_SPACE;
export function herdrTitle(run,{pr=null,issue=null,command=''}={}){
 const raw=String(command||run.command||'run').split(/\s+/)[0],what={goal:'repair'}[raw]||raw;
 return (pr?`#${pr.number} · ${what}`:issue?`issue #${issue} · ${what}`:`${what} · ${String(run.id).slice(0,8)}`).slice(0,48);
}
export const herdrName=(run,pr)=>`ws-${pr?pr.number:'run'}-${String(run.id).replace(/[^a-z0-9]/gi,'').slice(0,8).toLowerCase()}`.slice(0,32);

export function followArgv(dataDir,run,title=''){return [process.execPath,FOLLOW,runLogPath(dataDir,run.id),doneMarker(dataDir,run.id),...(title?[title]:[])];}

// Opens the run's tab. Never throws: Herdr is a window onto the run, and a run never waits on it or fails because of it.
// `previous` are the tabs of this PR's earlier runs that have finished; they close so a PR keeps one tab.
export async function herdrOpen({run,pr=null,issue=null,command='',repo='',dataDir,folder,home,previous=[]}){
 if(!herdrEnabled())return null;
 try{
  const name=herdrTitle(run,{pr,issue,command}),argv=followArgv(dataDir,run,`${herdrSpace(repo||pr?.repo)} ${name}`),cwd=folder&&existsSync(folder)?folder:homedir();
  if(await appOpen()&&await spaces().then(()=>true,()=>false)){
   for(const tab of previous)await call(APP,['do','tab.close',JSON.stringify({id:tab,confirmed:true})]).catch(()=>{});
   const title=herdrSpace(repo||pr?.repo),root=home&&existsSync(home)?home:cwd;
   const space=(await spaces()).find(s=>s.name===title);
   const made=JSON.parse(await call(APP,['do',space?'tab.new':'space.new',JSON.stringify(space?{name,space:space.id,folder:cwd,argv}:{name:title,folder:root,tab:name,argv})]));
   return made.terminal?{terminal:made.terminal,tab:made.tab,space:title}:null;
  }
  const hc=hcPath();if(!hc)return null;
  const made=JSON.parse(await call(hc,['run','--bg','--no-parent','--no-notify','--json','--name',herdrName(run,pr),'--cwd',cwd,'--label',`warpspeed=${run.id}`,'--',...argv]));
  return made.address?{terminal:made.address}:null;
 }catch{return null;}
}

export async function herdrStatus(){
 const installed=existsSync(APP),hc=hcPath(),open=installed&&await appOpen();
 let tabs=0;if(open)try{tabs=(await spaces()).flatMap(s=>s.tabs).filter(runTab).length;}catch{}
 return {installed,open,hc:Boolean(hc),tabs,enabled:herdrEnabled()};
}
const runTab=t=>(t.terminals||[]).some(x=>x.app==='warpspeed');
// Brings Herdr forward on a space holding Warp Speed runs, a working one first, opening the app when it is closed.
export async function herdrShow(){
 if(!existsSync(APP))return {ok:false,error:'Herdr is not installed. Get it from herdr.dev.'};
 try{
  let all=await spaces().catch(()=>null);
  if(!all){await call('/usr/bin/open',['-a','Herdr']);all=await answering();}
  const runs=all.filter(s=>s.tabs.some(runTab));
  const space=runs.find(s=>s.tabs.some(t=>t.terminals.some(x=>x.app==='warpspeed'&&x.status==='working')))||runs[0];
  if(space)await call(APP,['do','space.select',JSON.stringify({id:space.id})]);
  await call('/usr/bin/open',['-a','Herdr']);
  return {ok:true,space:Boolean(space)};
 }catch{return {ok:false,error:'Herdr did not answer after opening. Open Herdr once from Applications, then try again.'};}
}

export function herdrDone(dataDir,run){if(!herdrEnabled())return Promise.resolve();return writeFile(doneMarker(dataDir,run.id),`${run.status||'finished'}\n`).catch(()=>{});}
