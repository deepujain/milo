// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* A project's deterministic checks, declared in checks.json beside its adapter. Every correction that can be a check is
   one here rather than a sentence of guidance: Warp Speed runs the preflight commands on this machine before each push
   it makes, and a commit they fail is not pushed, so a mechanical problem costs a local rerun instead of a CI round.
   {files} is the changed files a check's pattern selects, and a check none of them match is skipped; {base} is the
   remote-tracking ref of the PR's base, as origin/<branch>. The title and body rules hold every PR Warp Speed opens to
   the repository's own linters. Stations map each CI check (matched by a piece of its name) to the local command that
   reproduces it, with {tests} as the failing test files, so an agent runs the check instead of working out how. */
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {requirementsFor,verifyRequirements} from './verification.js';

export const PREFLIGHT_MS=15*60000,PREFLIGHT_TRIES=3;
const quote=s=>`'${String(s).replace(/'/g,`'\\''`)}'`;
const regex=s=>{try{return new RegExp(s);}catch{return null;}};
const ANSI=/\x1b\[[0-9;?]*[A-Za-z]/g;

const rule=t=>t&&(t.run||(t.pattern&&regex(t.pattern)))?{...(t.run?{run:String(t.run)}:{}),...(t.pattern?{pattern:String(t.pattern)}:{}),hint:String(t.hint||'')}:null;
export function parseChecks(text){
 let v;try{v=JSON.parse(text);}catch{return null;}
 if(!v||typeof v!=='object')return null;
 const issues=[];
 const requires=o=>{
  if(o.requires===undefined)return {};
  if(!Array.isArray(o.requires)||o.requires.some(id=>typeof id!=='string'||!id.trim())){issues.push(`${o.name||o.check}: requires must be a list of prerequisite ids`);return {};}
  return {requires:o.requires};
 };
 const preflight=(Array.isArray(v.preflight)?v.preflight:[]).filter(c=>c?.name&&c?.run&&(!c.files||regex(c.files))).map(c=>({name:String(c.name),run:String(c.run),...(c.files?{files:String(c.files)}:{}),...requires(c)}));
 const stations=(Array.isArray(v.stations)?v.stations:[]).filter(s=>s?.check&&s?.run).map(s=>({check:String(s.check),run:String(s.run),...requires(s)}));
 const requirements=Array.isArray(v.requirements)?v.requirements.map(r=>({id:String(r?.id||''),name:String(r?.name||r?.id||''),run:String(r?.run||''),...(r?.hint?{hint:String(r.hint)}:{}),...(r?.optional?{optional:true}:{})})):[];
 if(v.requirements!==undefined&&!Array.isArray(v.requirements))issues.push('requirements must be a list');
 if(requirements.some(r=>!r.id||!r.run)||new Set(requirements.map(r=>r.id)).size!==requirements.length)issues.push('prerequisites need unique ids and commands');
 for(const c of [...preflight,...stations])for(const id of c.requires||[])if(!requirements.some(r=>r.id===id))issues.push(`Unknown prerequisite: ${id}`);
 const title=rule(v.title),body=rule(v.body);
 const report=v.openingReport;
 const openingReport=report?.validator&&report.workflow&&report.job&&report.step&&report.missing?
  {validator:String(report.validator),workflow:String(report.workflow),job:String(report.job),step:String(report.step),missing:String(report.missing),maintainers:report.maintainers===true}:null;
 return preflight.length||title||body||stations.length||openingReport||requirements.length||issues.length?{preflight,stations,...(title?{title}:{}),...(body?{body}:{}),...(openingReport?{openingReport}:{}),...(requirements.length?{requirements}:{}),...(issues.length?{issues}:{}),...(v.provenance?{provenance:v.provenance}:{})}:null;
}
export function loadChecks(adapter){
 if(!adapter)return null;
 try{return parseChecks(readFileSync(join(dirname(adapter),'checks.json'),'utf8'));}catch{return null;}
}

// The branch origin/HEAD names, so a repository whose default is master is not compared against a main it lacks.
export const checkoutBase=async run=>{try{return (await run('git',['symbolic-ref','--short','refs/remotes/origin/HEAD'])).stdout.trim().replace(/^origin\//,'');}catch{return '';}};
export function preflightPlan(checks,changed=[],{base='main',baseRef=`origin/${base}`}={}){
 if(checks?.issues?.length)return [{name:'Verification contract',unavailable:checks.issues.join('; ')}];
 return (checks?.preflight||[]).flatMap(c=>{
  const pick=c.files?changed.filter(f=>regex(c.files).test(f)):changed;
  if(c.files&&!pick.length)return [];
  const requirements=requirementsFor(checks,c);
  return [{name:c.name,command:c.run.replaceAll('{files}',pick.map(quote).join(' ')).replaceAll('{base}',quote(baseRef)),...(requirements.length?{requirements}:{})}];
 });
}

// A check that could not start or finish here (a tool not installed, a missing dependency, a timeout, Node out of heap) says nothing about the commit.
export const couldNotRun=(e,output)=>e?.code===127||e?.killed||/command not found|Cannot find module|ERR_MODULE_NOT_FOUND|Missing script:|spawn \S+ ENOENT|JavaScript heap out of memory|Reached heap limit/i.test(String(output||''));

export async function runPreflight({dir,plan,exec,env={},timeout=PREFLIGHT_MS}){
 const failed=[],skipped=[],cache=new Map();
 for(const c of plan){
  if(c.unavailable){skipped.push({...c,output:c.unavailable,kind:'contract'});continue;}
  const prerequisites=await verifyRequirements({dir,requirements:c.requirements,exec,env,cache});
  if(prerequisites.unavailable.length){skipped.push({...c,output:prerequisites.unavailable.map(r=>r.reason).join(' '),kind:'prerequisite'});continue;}
  try{await exec('sh',['-c',c.command],{cwd:dir,timeout,maxBuffer:32*1024*1024,env:{...process.env,...env}});}
  catch(e){
   const full=`${e.stdout||''}\n${e.stderr??e.message??''}`.replace(ANSI,'').trim(),output=full.split('\n').slice(-60).join('\n');
   (couldNotRun(e,full)?skipped:failed).push({...c,output});
  }
 }
 return {failed,skipped};
}

// The title and body patterns, checked here; their commands run through runPreflight with PR_TITLE and PR_BODY set.
const miss=(r,text,what)=>r?.pattern&&!new RegExp(r.pattern,'m').test(String(text||'').replace(/\r/g,''))?`the ${what} does not match ${r.pattern}${r.hint?` (${r.hint})`:''}`:'';
export const titleProblem=(checks,title)=>miss(checks?.title,title,'title');
const PLACEHOLDER=/\[insert [^\]\n]{1,80} here\]/i;
export const bodyProblem=(checks,body)=>{const left=PLACEHOLDER.exec(String(body||''));return left?`the description still has the template placeholder ${left[0]}; write that section`:miss(checks?.body,body,'description');};
export const titlePlan=checks=>[...(checks?.title?.run?[{name:'PR title',command:checks.title.run}]:[]),...(checks?.body?.run?[{name:'PR description',command:checks.body.run}]:[])];

export const stationFor=(checks,name)=>(checks?.stations||[]).filter(s=>String(name||'').toLowerCase().includes(s.check.toLowerCase())).sort((a,b)=>b.check.length-a.check.length)[0]||null;
export const stationCommand=(station,{tests=[],base='main'}={})=>station.run.replaceAll('{tests}',tests.map(quote).join(' ')).replaceAll('{base}',quote(`origin/${base}`)).replace(/\s+$/,'');
/* The local command for each failed check that has a station, for the round's message. tool is ws-check's path. */
export function stationHints(checks,failed=[],{tool='',project='',tests=[],base='main'}={}){
 const rows=[...new Map(failed.map(f=>[f.name,stationFor(checks,f.name)]).filter(([,s])=>s)).entries()];
 if(!rows.length)return '';
 return `\nReproduce each of these failed checks on this machine with the command CI runs, before and after the fix:\n${rows.map(([name,s])=>`- ${name}: \`${stationCommand(s,{tests,base})}\``).join('\n')}${tool?`\nOr run node ${tool} ${project} station "<check name>" in the worktree.`:''}`;
}

export const preflightKey=failed=>failed.map(f=>f.name).sort().join('|');

export function preflightMessage({commit,failed,tries}){
 return `Warp Speed ran the project's preflight checks on your commit ${commit.slice(0,7)} on this machine, and ${failed.length>1?'these fail':'this fails'}, so it is not pushed.
${failed.map(f=>`${f.name}: ${f.command}\nLast lines of its output:\n${f.output}`).join('\n\n')}
These are the same checks CI runs. Fix the cause in the code, run the same commands until they pass, and amend or add a signed commit. Then end with outcome local and next: wait-review; do not push. ${tries+1>=PREFLIGHT_TRIES?'This is the last try: if the same check fails again, the Goal stops on it.':'Warp Speed runs them again before pushing.'}`;
}

export function preflightPrompt(scope=[],tool=''){
 const lines=scope.filter(p=>p.checks).map(p=>{
  const c=p.checks,cmds=c.preflight.map(x=>`${x.name}: \`${x.run}\`${x.files?` (when files matching ${x.files} change)`:''}`);
  const title=c.title?` PR titles must pass ${c.title.run?`\`${c.title.run}\` with PR_TITLE set to the title`:`the pattern ${c.title.pattern}`}${c.title.hint?` (${c.title.hint})`:''}.`:'';
  const body=c.body?` PR descriptions must match ${c.body.pattern||`\`${c.body.run}\``}${c.body.hint?` (${c.body.hint})`:''}.`:'';
  const map=c.stations?.length?` Local commands for its CI checks: ${c.stations.map(s=>`${s.check}: \`${s.run}\``).join('; ')}.`:'';
  return `${p.repo}: ${cmds.join('; ')||'no commands'}.${title}${body}${map}`;
 });
 return lines.length?`\nPreflight: Warp Speed runs these checks on every commit before it pushes, and does not push a commit that fails them. Run them yourself in the worktree before you end, with {files} as the files your change touches and {tests} as the failing test files, and fix what they find:\n${lines.join('\n')}${tool?`\nnode ${tool} <project> preflight runs them all, and node ${tool} <project> station "<check name>" reproduces one CI check. Run doctor --station "<check name>" first to check its declared prerequisites without installing anything. Use compare "<check name>" --before <base-checkout> --after <candidate-checkout> --tests <focused-tests> --output <private-receipt.json> for the same command on both revisions. Only a clean, distinct before-fail/after-pass comparison demonstrates the fix. An unavailable prerequisite is missing evidence, not proof of an upstream blocker. Existing native and browser screenshot procedures still apply.`:''}`:'';
}
