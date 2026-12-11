// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Review journey facts read from what a review run recorded: the code it read and the checks it ran.
import {openFindings,hasPolicy,CHECK_WORD,GATE_WORD} from './review-evidence.js';
import {publicOnly} from './public-text.js';
/* Review text in plain punctuation: a dash between words becomes a colon after a list label and a comma elsewhere.
   Number ranges keep their dash. */
export const plainDashes=t=>String(t??'').replace(/^(\s*(?:[-*]|\d+\.)\s+[^\n\u2014\u2013]{1,80}?)\s+[\u2014\u2013]\s+/gm,'$1: ').replace(/(\d)\u2013(\d)/g,'$1-$2').replace(/\s*[\u2014\u2013]\s*/g,', ');
const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
export const RJ_VALIDATE=/\b(npm|pnpm|yarn|bun)\s+(run\s+)?(test|check|checks|lint|typecheck|build|validate)[\w:-]*|\bnpx\s+(vitest|jest|tsc)\b|\b(vitest|jest|pytest)\s|\bmake\s+(test|check)\b|\b(go|cargo)\s+test\b/;
const RJ_SCRIPT=/\b(?:npm|pnpm|yarn|bun)\s+(?:--prefix\s+\S+\s+)?(?:run\s+)?([\w:.-]+)|\bnpx\s+(\w+)|\b(vitest|jest|pytest)\b|\b(go|cargo)\s+test/g;
export const rjScripts=c=>[...new Set([...c.matchAll(RJ_SCRIPT)].map(m=>m[1]||m[2]||m[3]||`${m[4]} test`))].filter(t=>!['config','install','ci','exec'].includes(t));
export const rjCheckIcon=s=>/build/.test(s)?'zap':/test|vitest|jest|pytest/.test(s)?'check':/lint|typecheck|tsc|validate/.test(s)?'file':'terminal';
// validate:pr and validate-pr.mts are one check run two ways.
const laneId=name=>name.toLowerCase().replace(/\.m?[jt]s$/,'').replace(/[:_-]/g,'');

/* What a recorded command ran: its first line, or for a Python wrapper the argument list it hands to subprocess, since
   agents wrap a check that way to control its environment. */
function invoked(text){
 const line=text.split('\n')[0];
 if(!/\bpython3?\b/.test(line))return line;
 const calls=[...text.matchAll(/subprocess\.(?:run|call|check_call|check_output|Popen)\(\s*\[([^\]]*)\]/g)].map(m=>[...m[1].matchAll(/['"]([^'"]+)['"]/g)].map(x=>x[1]).join(' '));
 const scripts=calls.flatMap(c=>RJ_VALIDATE.test(c)?[c]:[...c.matchAll(/scripts\/checks\/([\w-]+)\.m?[jt]s\b/g)].map(m=>`npm run ${m[1]}`));
 return scripts.length?`${line} ${scripts.join(' ; ')}`:line;
}
// A run whose output goes to a file named for the base (base-tests.log) or that runs inside a base worktree checks the base commit, not the PR.
const onBase=line=>/>\s*\S*\bbase[-_.]\S*|(?:\bcd|-C)\s+\S*\bbase\b/i.test(line);

const commandMemo=new WeakMap();
function commands(run){
 const list=run.progress,hit=commandMemo.get(run);
 if(hit?.list===list&&hit.n===list?.length)return hit.value;
 const value=parseCommands(run);commandMemo.set(run,{list,n:list?.length,value});return value;
}
function parseCommands(run){
 return (run.progress||[]).filter(s=>s.kind==='command').map(s=>{const t=String(s.text),line=t.split('\n')[0],m=t.match(/^Exit:\s*(-?\d+)\s*$/m);
  return {text:t,line,run:invoked(t),at:Date.parse(s.at)||0,exit:m?Number(m[1]):null};});
}

/* What a test run targeted: the test files or names it was given. A base run only says something about a head failure
   when it ran the same targets; a whole-suite run on the base says nothing about one new test file. */
const TARGET=/(?:^|\s)((?:[\w.@+-]+\/)*[\w.@+-]+\.(?:test|spec)\.[cm]?[jt]sx?|(?:[\w.@+-]+\/)*test_[\w-]+\.py|(?:[\w.@+-]+\/)*tests?\/[\w./-]+)(?=\s|$|[;&|)])|\s(?:-t|--testNamePattern|-k)\s+(['"]?)([^'"\s]+)\2/g;
const targets=line=>[...line.matchAll(TARGET)].map(m=>(m[1]||m[3]).replace(/^.*?\b(src|test|tests|lib|packages)\//,'$1/')).sort().join(' ');
const CHECK_STATE={passed:'pass',failed:'fail','defect-reproduced':'defect','env-blocked':'warn',pending:'warn',skipped:'skip','not-applicable':'skip'};

/* One island lane per check. When the review reported its checks, they are the record: a reproduced defect is its own
   state, never a pass, and a failure is inherited only with the same test failing on a named base commit. Older reviews
   fall back to the commands the run recorded: a command's exit code decides each run, a command chaining several checks
   only counts when it passed, and a head failure is set apart only when the same targets also failed on the base. */
export function rjChecks(run,result=null){
 if(result?.checks?.length)return result.checks.slice(0,10).map((c,i)=>{
  const state=CHECK_STATE[c.state]||'warn',at=Math.min(1,.15+i*.1),inherited=c.state==='failed'&&c.origin==='inherited';
  const why=[c.detail,c.state==='failed'&&c.origin==='inherited'?`Also fails on base ${c.base.slice(0,7)}: ${c.evidence}`:'',c.note||''].filter(Boolean).join(' ');
  const base={id:laneId(c.name)||`check${i}`,name:c.name,label:c.name,icon:rjCheckIcon(c.name),running:0,skipped:0,ticks:[],fticks:[],end:at,reason:why,check:c};
  if(inherited)return {...base,gate:true,state:'warn',word:'fails on base too',ran:1,passed:0,failed:1,fticks:[at]};
  if(state==='pass')return {...base,state:'pass',ran:1,passed:1,failed:0,ticks:[at]};
  if(state==='fail')return {...base,state:'fail',ran:1,passed:0,failed:1,fticks:[at],word:c.origin==='candidate'?'from this PR':c.note?'origin unproven':''};
  if(state==='defect')return {...base,gate:true,state:'fail',word:'defect reproduced',ran:0,passed:0,failed:0,defect:true};
  return {...base,gate:true,state,word:CHECK_WORD[c.state],ran:0,passed:0,failed:0};
 });
 const runs=commands(run).filter(c=>RJ_VALIDATE.test(c.run));
 if(!runs.length)return [];
 const t0=runs[0].at,span=Math.max(1,runs.at(-1).at-t0),pos=at=>runs.length>1?Math.max(.12,Math.min(1,(at-t0)/span)):1,lanes=new Map();
 for(const r of runs){const names=rjScripts(r.run),base=onBase(r.line),tg=targets(r.run);
  for(const name of names){const id=laneId(name),l=lanes.get(id)||{id,name,label:name,icon:rjCheckIcon(name),passed:0,failed:0,running:0,skipped:0,ran:0,ticks:[],fticks:[],end:0,seen:0,last:null,lastTargets:'',base:new Map()};lanes.set(id,l);
   const x=pos(r.at);l.seen++;l.end=Math.max(l.end,x);
   const exit=names.length>1&&r.exit!==0?null:r.exit;if(exit==null)continue;
   if(base){l.base.set(tg,exit);continue;}
   l.ran++;l.last=exit;l.lastTargets=tg;l.lastAt=x;if(exit===0)l.passed++;else l.failed++;}}
 // A lane counts once, by its last run, so the station's tally matches the lanes; reruns show on the lane.
 return [...lanes.values()].slice(0,8).map(l=>{
  if(!l.ran)return {...l,gate:true,state:'warn',word:l.base.size?'base only':'no exit code',reason:l.base.size?'Ran only on the base commit.':`Ran ${plural(l.seen,'time')}; the run did not record how it ended.`};
  const ok=l.last===0,again=l.ran>1,history=again?`Ran ${l.ran} times: ${l.passed} passed, ${l.failed} failed. The last run ${ok?'passed':'failed'}.`:'';
  const onBaseToo=!ok&&l.base.has(l.lastTargets)&&l.base.get(l.lastTargets)!==0;
  if(onBaseToo)return {...l,gate:true,state:'warn',word:'fails on base too',ran:1,passed:0,failed:1,ticks:[],fticks:[l.lastAt],end:l.lastAt,
   reason:`${history} The same ${l.lastTargets?`targets (${l.lastTargets})`:'run'} also failed on the base commit, so this PR did not cause it.`.trim()};
  const otherBase=!ok&&l.base.size?' A base run of other targets failed or passed, which says nothing about this failure.':'';
  return {...l,note:again?'rerun':'',ran:1,passed:ok?1:0,failed:ok?0:1,state:ok?'pass':'fail',ticks:ok?[l.lastAt]:[],fticks:ok?[]:[l.lastAt],end:l.lastAt,reason:(history+otherBase).trim()};});
}

/* The Reproduce & verify tally: passes out of every lane, then what the rest showed. A reproduced defect, a failure the
   base shares, an environment block and a step held by an open finding each say so instead of counting as passed. */
export function rjTally(lanes){
 const n={passed:0,failed:0,defect:0,inherited:0,blocked:0,open:0};
 for(const l of lanes){
  if(l.defect)n.defect++;else if(l.word==='fails on base too')n.inherited++;else if(l.word==='environment blocked'||l.word==='blocked by finding')n.blocked++;
  else if(l.state==='pass')n.passed++;else if(l.state==='fail')n.failed++;else n.open++;
 }
 const rest=[n.failed&&`${n.failed} failed`,n.defect&&`${n.defect} defect reproduced`,n.inherited&&`${n.inherited} fails on base too`,n.blocked&&`${n.blocked} blocked`,n.open&&`${n.open} not run`].filter(Boolean);
 return [`${n.passed}/${lanes.length} passed`,...rest].join(' · ');
}

const lane=(id,name,icon,state,{word='',reason='',at=1}={})=>state==='pass'||state==='fail'
 ?{id,name,label:name,icon,passed:state==='pass'?1:0,failed:state==='fail'?1:0,running:0,skipped:0,ran:1,state,ticks:state==='pass'?[at]:[],fticks:state==='fail'?[at]:[],end:at,reason}
 :{id,name,label:name,icon,passed:0,failed:0,running:0,skipped:0,ran:0,gate:true,state,word,reason,ticks:[],fticks:[],end:at};

/* The PR's own gates on GitHub, which a reviewer reads before the code. CI always; a review bot or advisor only where the
   review reported it, since which bots a repository runs is its own policy. A bot's status check and its review are
   separate facts: CodeRabbit can be green and paused, the Advisor stale or never started. Reviews from before gates were
   reported show only whether the run read each one. */
const CORE=[['ci','CI','github',/statusCheckRollup|\bgh\s+pr\s+checks\b|check-runs|\/status\b/],['coderabbit','CodeRabbit','message',/coderabbit/i],['advisor','PR Advisor','eye',/advisor/i]];
const gateState=g=>g.state==='passed'?'pass':g.state==='failed'?'fail':g.state==='not-applicable'?'skip':'warn';
const gateReason=g=>[g.detail,g.check?`Status check: ${g.check}.`:'',g.covers?`Its review covers ${g.covers.slice(0,7)}.`:'',g.prerequisite?`Waits on ${g.prerequisite}.`:'',g.note||''].filter(Boolean).join(' ');
export function rjGates(run,result=null){
 const reported=result?.gates||[],lines=commands(run).map(c=>c.line),key=n=>n.toLowerCase().replace(/[^a-z]/g,''),used=new Set();
 const is=(id,name,g)=>key(g.name)===key(name)||id==='advisor'&&/advisor/i.test(g.name)||id==='ci'&&/^ci\b|github actions/i.test(g.name);
 const out=CORE.flatMap(([id,name,icon,read],i)=>{
  const g=reported.find(x=>!used.has(x)&&is(id,name,x));if(g)used.add(g);
  const at=.35+i*.3;
  if(g)return [lane(id,name,icon,gateState(g),{word:GATE_WORD[g.state]||'',reason:gateReason(g),at})];
  if(id!=='ci')return reported.length||!lines.some(l=>read.test(l))?[]:[lane(id,name,icon,'warn',{word:'read, no result',reason:`The review read ${name} but did not report its result. Reviews now report each gate.`,at})];
  if(reported.length)return [lane(id,name,icon,'warn',{word:'not reported',reason:`The review did not report ${name} on this head.`,at})];
  return [lines.some(l=>read.test(l))?lane(id,name,icon,'warn',{word:'read, no result',reason:`The review read ${name} but did not report its result. Reviews now report each gate.`,at}):lane(id,name,icon,'warn',{word:'not checked',reason:`No command in the review read ${name}.`,at})];
 });
 for(const g of reported)if(!used.has(g))out.push(lane(key(g.name)||'gate',g.name,'check',gateState(g),{word:GATE_WORD[g.state]||'',reason:gateReason(g)}));
 return out.slice(0,10);
}

/* Proof that the change does what it claims, by its kind: a bug reproduced on the base and gone on the head, a feature
   exercised through its entry point, or a refactor shown to change nothing. */
const PROOF_NAME={bug:'bug reproduced, then fixed',feature:'feature exercised',refactor:'behavior unchanged',docs:'behavior unchanged',other:'change proven'};
const PROOF_STATE={'reproduced-and-fixed':['pass'],exercised:['pass'],unchanged:['pass'],'fixed-not-reproduced':['warn','not reproduced first'],'not-reproducible':['warn','could not reproduce'],'not-attempted':['warn','not attempted']};
const SAID_PROOF=/(?:fail\w*|reproduc\w*)[^.\n]*\bon (?:the )?base\b[^.\n]*\bpass\w*\b[^.\n]*\b(?:this )?head\b|\bpass\w*[^.\n]*\bon (?:this )?head\b[^.\n]*\bfail\w*[^.\n]*\bbase\b/i;
export function rjProof(result=null){
 const p=result?.proof;
 if(p){const [state,word=''] =PROOF_STATE[p.state]||['warn','unknown'];return lane('proof',PROOF_NAME[p.kind]||'change proven','check',state,{word,reason:p.detail,at:.2});}
 if(!result)return null;
 const said=String(`${result.comment||''}\n${result.summary||''}`).match(SAID_PROOF)?.[0];
 return said?lane('proof','bug reproduced, then fixed','check','pass',{reason:`The review reports: "${said.trim()}".`,at:.2})
  :lane('proof','proof of the change','check','warn',{word:'not recorded',reason:'The review did not report reproducing the problem or exercising the change.',at:.2});
}
/* The proof as ordered steps, one lane each: a bug is reproduced on the base and then fixed on the head; a feature is
   exercised through its entry point and meets the issue's acceptance criteria; a refactor or docs change leaves behavior
   unchanged. Steps the review reported come first-hand; otherwise they are read from the proof's overall state. */
export const PROOF_STEPS={reproduce:['Reproduced on base','alert'],fixed:['Fixed on head','check'],exercised:['Entry point exercised','play'],acceptance:['Acceptance criteria met','compass'],unchanged:['Behavior unchanged','layers']};
const KIND_STEPS={bug:['reproduce','fixed'],feature:['exercised','acceptance'],refactor:['unchanged'],docs:['unchanged'],other:['unchanged']};
const DERIVED={
 'reproduced-and-fixed':{reproduce:['pass'],fixed:['pass']},
 'fixed-not-reproduced':{reproduce:['warn','not reproduced first','The fix passes, but no test showed the bug on the base commit first.'],fixed:['pass']},
 'not-reproducible':{reproduce:['warn','could not reproduce'],fixed:['warn','unverified','Without reproducing the bug, the fix cannot be shown to remove it.']},
 exercised:{exercised:['pass'],acceptance:['pass','','Reported together with the entry point run.']},
 unchanged:{unchanged:['pass']},
};
const STEP_STATE={passed:'pass',failed:'fail','not-run':'warn'};
export function rjProofSteps(result=null){
 const p=result?.proof;
 if(!p){const one=rjProof(result);if(!one)return [];
  return one.state==='pass'?['reproduce','fixed'].map((s,i)=>lane(`proof-${s}`,PROOF_STEPS[s][0],PROOF_STEPS[s][1],'pass',{reason:one.reason,at:.1+i*.1})):[one];}
 const order=KIND_STEPS[p.kind]||KIND_STEPS.other;
 /* Every reported step counts: one failed acceptance check among five fails the lane. A lane that would read as met while
    a blocking finding is open shows as blocked instead, since the finding is the acceptance criterion that failed. */
 if(p.steps?.length){const open=openFindings(result).filter(f=>['blocking','major'].includes(f.severity));
  return [...new Set([...order.filter(s=>p.steps.some(x=>x.step===s)),...p.steps.map(x=>x.step)])].map((s,i)=>{
   const all=p.steps.filter(y=>y.step===s),n=all.length,ok=all.filter(x=>x.state==='passed').length,bad=all.filter(x=>x.state==='failed').length;
   const blockedEnv=all.some(x=>x.state==='env-blocked'),notRun=all.some(x=>x.state==='not-run');
   let state=bad?'fail':blockedEnv||notRun?'warn':'pass',word=bad?(n>1?`${bad} of ${n} failed`:''):blockedEnv?'environment blocked':notRun?'not run':'';
   const reason=all.map(x=>`${x.state==='passed'?'Passed':x.state==='failed'?'Failed':x.state==='env-blocked'?'Environment blocked':'Not run'}: ${x.detail}`).join(' ');
   if(state==='pass'&&open.length&&['acceptance','fixed'].includes(s)){state='warn';word='blocked by finding';}
   const l=lane(`proof-${s}`,PROOF_STEPS[s][0],PROOF_STEPS[s][1],state,{word,reason:state==='warn'&&word==='blocked by finding'?`${reason} Open: ${open.map(f=>f.title).join('; ')}.`:reason,at:.1+i*.1});
   return state==='pass'||state==='fail'?{...l,ran:n,passed:ok,failed:bad,word}:l;});}
 const got=DERIVED[p.state]||{};
 return order.map((s,i)=>{const [state,word='',why='']=got[s]||['warn',p.state==='not-attempted'?'not attempted':'not reported'];
  return lane(`proof-${s}`,PROOF_STEPS[s][0],PROOF_STEPS[s][1],state,{word,reason:[why,p.detail].filter(Boolean).join(' '),at:.1+i*.1});});
}

const SOURCE=/(?:^|[\s'"=:(])((?:[\w.@+-]+\/)*[\w.@+-]+\.(?:mts|cts|ts|tsx|js|mjs|cjs|jsx|py|go|rs|java|kt|rb|sh|ya?ml|json|toml|c|cc|cpp|h|hpp|swift|scala|sql|css|html|mdx?))(?=$|[\s'"`:;,)|>])/g;
const READS=/\b(?:sed|cat|nl|head|tail|less|bat|rg|grep|awk)\b|\bgit\s+(?:-C\s+\S+\s+)?(?:show|diff|blame|log\s+-p)\b|\bgh\s+pr\s+diff\b/;
const NOT_CODE=/(?:^|\/)(?:skills|agents|node_modules|\.git)\/|\.log$|(?:^|\/)(?:review-report|SKILL)\.md$/i;
const STAT=/^\s*((?:[\w.@+-]+\/)*[\w.@+-]+\.[\w]+)\s+\|\s+(?:\d+|Bin)/gm;

/* The code review itself: which of the PR's changed files the agent opened, whether it read the diff, and what the
   review found. Only what the run recorded; reading a file is not proof of judging every line of it. */
export function rjCodeReview(run,result=null,{files=null}={}){
 const cmds=commands(run),changed=new Set(Array.isArray(files)?files:[]);
 // A run that reviewed several PRs lists all their files, so only a single-PR run can stand in for GitHub's file list.
 if(!changed.size&&(run.reviewUrls||[]).length<=1)for(const c of cmds)if(/--stat\b|--name-only\b|--name-status\b/.test(c.line))for(const m of c.text.slice(c.line.length).matchAll(STAT))changed.add(m[1]);
 // Paths inside the clone carry its folder name (NemoClaw/src/x.ts or repo/src/x.ts); they are the same file as src/x.ts.
 const clone=String(run.scope?.[0]?.repo||run.scope?.[0]||'').split('/')[1],bare=p=>p.replace(new RegExp(`^(?:${clone?`${clone.replace(/[.]/g,'\\.')}|`:''}repo|head|candidate|pr)/`),'');
 const read=new Set();
 // Each part of a compound command counts on its own: wc -l on a file next to a sed of another file is not reading it.
 for(const c of cmds)for(const seg of c.line.split(/;|&&|\|\||\|/))if(READS.test(seg))for(const m of seg.matchAll(SOURCE))if(!NOT_CODE.test(m[1]))read.add(bare(m[1]));
 // A diff limited to paths (git diff base...HEAD -- file) shows only those files, which count as opened, not the whole diff.
 // A diff written to a file counts as read only when a later command opens that file.
 const DIFF=/\bgit\s+(?:-C\s+\S+\s+)?diff\b(?!.*--(?:stat|name-only|name-status|check)\b)(?!.*\s--\s)|\bgh\s+pr\s+diff\b(?!.*--name-only)/;
 const diff=cmds.some(c=>c.line.split(/;|&&|\|\|/).some(seg=>{if(!DIFF.test(seg))return false;const out=seg.match(/>\s*([^\s;|&>]+)/)?.[1];if(!out)return true;const file=out.split('/').pop();return cmds.some(o=>o!==c&&o.line.includes(file)&&READS.test(o.line));}));
 const hit=f=>[...read].some(r=>r===f||r.endsWith(`/${f}`)||f.endsWith(`/${r}`));
 // Without the PR's file list, only source files count: the agent's own JSON notes, docs and base copies are not the change.
 const opened=changed.size?[...changed].filter(hit):[...read].filter(f=>!/^(?:\.\.\/|\.tmp\/|base\/|trusted\/|advisor\/|template-source\/)|\.(?:json|md|ya?ml|toml)$/.test(f));
 const text=String(result?.comment||'');
 const section=h=>{const m=text.match(new RegExp(`^[ \\t]*\\**${h}\\**:?\\**[ \\t]*(.*)$`,'im'));if(!m)return null;
  if(/^none\b/i.test(m[1].trim()))return 0;
  const after=text.slice(text.indexOf(m[0])+m[0].length).split('\n'),items=[];for(const l of after.slice(1)){if(/^\s*[-*]\s/.test(l))items.push(l);else if(l.trim()||items.length)break;}
  return items.length||(m[1].trim()?1:0);};
 const fresh=section('New findings')??section('Findings'),earlier=section('Earlier findings'),fixed=(text.match(/^\s*[-*].*\bfixed\b/gim)||[]).length;
 if(!opened.length&&!diff&&!(changed.size&&run.status!=='running'))return null;
 const context=changed.size?[...read].filter(f=>!opened.includes(f)&&!NOT_CODE.test(f)).length:0;
 return {changed:changed.size,files:[...changed],opened,context,diff,findings:fresh,earlier,fixed:Math.min(fixed,earlier??fixed)};
}
/* The code review as matrix rows: the diff, then the PR's changed files the run opened one by one, unopened ones first.
   Reading the diff covers every changed line; opening a file shows the agent looked at its full context. Warp Speed sees only
   the commands the agent ran, so this is a record of what was looked at, not a judgement of it. */
const FILE_ROWS=40;
export function rjCodeRows(code){
 if(!code)return [];
 const rows=[{name:'Diff',state:code.diff?'pass':'warn',status:code.diff?'read':'not recorded',detail:code.diff?'The agent read the PR diff, which covers every changed line.':'The run recorded no diff read, so changed lines outside the files it opened may not have been seen.'}];
 if(code.files?.length){
  const open=new Set(code.opened),missed=code.files.filter(f=>!open.has(f)),seen=code.files.filter(f=>open.has(f));
  rows.push({name:'Changed files opened',state:missed.length&&!code.diff?'warn':'pass',status:`${seen.length}/${code.files.length}`,detail:missed.length?`${missed.length} changed ${missed.length===1?'file was':'files were'} not opened in full${code.diff?', but their changes are in the diff it read':''}.`:'Every changed file was opened.'});
  const list=[...missed,...seen].slice(0,FILE_ROWS);
  for(const f of list){const ok=open.has(f);rows.push({name:f,state:ok?'pass':code.diff?'skip':'warn',status:ok?'opened':code.diff?'diff only':'not seen',detail:ok?'Opened in full during the review.':code.diff?'Its changes were in the diff; the file was not opened in full.':'Changed in the PR; the run recorded neither the diff nor opening it.'});}
  if(code.files.length>FILE_ROWS)rows.push({name:`${code.files.length-FILE_ROWS} more changed files`,state:'skip',status:'not listed',detail:'Open the PR on GitHub for the full file list.'});
  if(code.context)rows.push({name:'Other files read',state:'pass',status:String(code.context),detail:'Files outside the change the agent opened for context, such as callers and tests.'});
 }else for(const f of code.opened)rows.push({name:f,state:'pass',status:'opened',detail:'Opened during the review. The PR\'s changed-file list was not available, so coverage cannot be shown.'});
 if(code.findings!=null)rows.push({name:'New findings',state:code.findings?'fail':'pass',status:code.findings?plural(code.findings,'finding'):'none',detail:code.findings?'Raised in the review comment.':'The review raised no new findings.'});
 if(code.earlier)rows.push({name:'Earlier findings',state:code.fixed>=code.earlier?'pass':'warn',status:`${code.fixed}/${code.earlier} fixed`,detail:'Findings from earlier reviews, checked again on this head.'});
 return rows;
}
// The areas a principal engineer judges on every PR; a project's skills add their own, such as its security rubric categories.
export const REVIEW_AREAS=[['intent','Intent and scope','compass'],['design','Design fit','layers'],['correctness','Correctness','check'],['tests','Tests','terminal'],['compatibility','Compatibility','merge'],['operations','Operations','activity'],['security','Security','shield'],['performance','Performance','zap'],['docs','Docs and naming','book']];
const AREA_STATE={pass:'pass',concern:'warn',fail:'fail','n/a':'skip'};
/* The review's verdict on each area, as Code review lanes. A core area the review gave no verdict on is "not judged";
   reviews from before areas were reported show every core area that way. */
export function rjAreas(result=null){
 if(!result)return [];
 const got=result.areas||[],lanes=REVIEW_AREAS.map(([id,name,icon],i)=>{const a=got.find(x=>x.area===id);
  return a?lane(`area-${id}`,name,icon,AREA_STATE[a.verdict],{word:a.verdict==='n/a'?'not applicable':a.verdict==='pass'?'':a.verdict,reason:a.detail,at:(i+1)/12})
   :lane(`area-${id}`,name,icon,'warn',{word:'not judged',reason:got.length?'The review gave no verdict on this area.':'This review ran before reviews reported a verdict per area.',at:(i+1)/12});});
 const extra=got.filter(a=>!REVIEW_AREAS.some(([id])=>id===a.area)).map((a,i)=>lane(`area-x${i}`,a.area.replace(/^security:\s*(.)/i,(_,ch)=>ch.toUpperCase()),/secur/i.test(a.area)?'shield':'file',AREA_STATE[a.verdict],{word:a.verdict==='pass'?'':a.verdict==='n/a'?'not applicable':a.verdict,reason:a.detail,at:.9}));
 return [...lanes,...extra];
}
const LANE_STATUS={pass:'passed',fail:'failed',warn:'open',skip:'skipped',run:'running'};
const TONE_STATE={ruby:'fail',topaz:'warn',amethyst:'run'};
/* Every step of a review and every check under it, for the readiness matrix. A step the run never recorded is
   "not recorded" when later steps happened and "not reached" when the run stopped before it. */
/* Every concern the earlier stations raised, and whether the comment tells the author about it: a gate that did not pass,
   an area with a concern or failure, a proof step that failed or did not run. A concern counts as covered when the
   comment names its file, names the lane, or shares most of its distinctive words. */
const GATE_OK=['passed','not-applicable'],STEP_BAD=['failed','not-run','env-blocked'];
const FILE_REF=/[\w.-]+\.(?:[cm]?[jt]sx?|mdx?|py|go|rs|sh|ya?ml|json|toml|lock|mts)\b/gi;
const words=t=>new Set(String(t).toLowerCase().match(/[a-z]{6,}/g)||[]);
/* Under the project's approval rule, the author must act only on what that rule blocks on: its failed gates and the
   findings it treats as blocking. Every other concern stays on the journey as advice and never has to be in the comment. */
export function rjConcerns(result){
 if(!result)return [];
 const rule=hasPolicy(result),advice=v=>rule?false:v;
 const areaName=a=>REVIEW_AREAS.find(([id])=>id===a)?.[1]||a.replace(/^security:\s*(.)/i,(_,c)=>`Security: ${c}`);
 return [
  ...(result.policy?.gates||[]).filter(g=>g.state==='failed').map(g=>({station:'Approval rule',name:g.name,state:g.state,detail:g.detail||'',keys:[g.name],actionable:true})),
  ...(result.gates||[]).filter(g=>!GATE_OK.includes(g.state)).map(g=>({station:'PR gates',name:g.name,state:g.state,detail:g.detail||'',keys:[g.name],actionable:advice(g.state==='failed')})),
  ...(result.areas||[]).filter(a=>a.verdict==='concern'||a.verdict==='fail').map(a=>({station:'Code review',name:areaName(a.area),state:a.verdict,detail:a.detail||'',keys:[a.area.replace(/^security:\s*/i,''),a.area.split(':')[0]].filter(k=>k.length>3),actionable:advice(true)})),
  ...(result.proof?.steps||[]).filter(s=>STEP_BAD.includes(s.state)).map(s=>({station:'Reproduce & verify',name:PROOF_STEPS[s.step]?.[0]||s.step,state:s.state,detail:s.detail||'',keys:[],actionable:advice(s.state==='failed')})),
  ...openFindings(result).map(f=>({station:'Findings',name:f.title,state:f.state,detail:[f.where,f.evidence?.code].filter(Boolean).join(' ')||f.title||'',keys:[String(f.where||'').split(':')[0],f.title||''].filter(k=>k.length>3),actionable:rule?f.severity==='blocking':true})),
  ...(result.checks||[]).filter(c=>c.state==='failed'&&c.origin==='candidate').map(c=>({station:'Reproduce & verify',name:c.name,state:'failed',detail:c.detail,keys:[c.name],actionable:advice(true)})),
 ];
}
// Whether a comment mentions a concern: a file it names, one of its keys, or enough of its own words.
function mentions(text,have,c){
 const files=[...new Set((c.detail.match(FILE_REF)||[]).map(f=>f.toLowerCase()))];
 const own=[...words(c.detail)],shared=own.filter(w=>have.has(w)).length;
 return files.some(f=>text.includes(f))||c.keys.some(k=>text.includes(k.toLowerCase()))||own.length>=3&&shared>=Math.max(3,own.length*.4);
}

/* What the review could not establish about the change: gates missing, stale, paused or never started, then proof
   steps the environment blocked or nobody ran. The author's agent needs each one, with the reason, or the next round
   stops at the same place. The reviewer's own tooling trouble (a cache or hook that would not install) is not the
   author's to fix and stays out. Details are cut to one public sentence; local paths never reach GitHub. */
const STEP_NOUN={reproduce:'Reproduction on the base',fixed:'Fix on the head',exercised:'Entry point',acceptance:'Acceptance',unchanged:'Unchanged behavior'};
const STEP_WHY={'env-blocked':'environment blocked','not-run':'not run'};
const UNPROVEN_GATE=['missing','not-started','stale','paused'];
const NOT_VERIFIED_MAX=8;
const sentence=t=>{const s=publicOnly(String(t||'')).replace(/\s+/g,' ').trim(),m=s.match(/^.{20,240}?[.!?](?=\s|$)/);return (m?m[0]:s.slice(0,220)).trim();};
export function notVerified(r){
 if(!r)return [];
 const out=[],seen=new Set();
 const add=(name,why,detail)=>{const d=sentence(detail),k=`${name}|${d}`.toLowerCase();if(seen.has(k))return;seen.add(k);out.push({name,why,detail:d});};
 // Under the project's approval rule only its own pending gates are the author's to know; Warp Speed's extra evidence is not.
 if(hasPolicy(r)){for(const g of r.policy.gates)if(g.state==='pending')add(g.name,'pending',g.detail);return out.slice(0,NOT_VERIFIED_MAX);}
 for(const g of r.gates||[])if(UNPROVEN_GATE.includes(g.state))add(g.name,GATE_WORD[g.state],g.detail);
 for(const s of r.proof?.steps||[])if(STEP_WHY[s.state])add(STEP_NOUN[s.step]||s.step,STEP_WHY[s.state],s.detail);
 return out.slice(0,NOT_VERIFIED_MAX);
}
const nvText=i=>`${i.name} (${i.why})${i.detail?`: ${i.detail}${/[.!?]$/.test(i.detail)?'':'.'}`:'.'}`;
const nvConcern=i=>({station:'Not verified',name:`${i.name} (${i.why})`,state:i.why,detail:i.detail,keys:[i.name].filter(k=>k.length>3),actionable:true});

/* The comment with every unverified item the author should know, each as a Conventional Comments "note:" line before
   the "Tested:" line. Items the agent already wrote stay as written; Warp Speed adds only the rest, so the list never
   depends on the agent remembering. Older drafts with a "Not verified:" list get the items there. An empty comment is
   left for the user to write. */
export function withNotVerified(comment,r){
 const text=String(comment||'').trim();if(!text)return {comment:text,added:0};
 const low=text.toLowerCase(),have=words(low),missing=notVerified(r).filter(i=>!mentions(low,have,nvConcern(i)));
 if(!missing.length)return {comment:text,added:0};
 const lines=text.split('\n'),head=lines.findIndex(l=>/^\s*\**not verified:?\**/i.test(l));
 if(head>=0){
  let end=head;while(end+1<lines.length&&/^\s*[-*]\s/.test(lines[end+1]))end++;
  lines.splice(end+1,0,...missing.map(i=>`- ${nvText(i)}`));
  return {comment:lines.join('\n'),added:missing.length};
 }
 const notes=missing.map(i=>`note: ${nvText(i)}`),tested=lines.findIndex(l=>/^\s*\**tested:/i.test(l));
 if(tested<0)return {comment:`${text}\n\n${notes.join('\n')}`,added:missing.length};
 lines.splice(tested,0,...(tested>0&&lines[tested-1].trim()?['']:[]),...notes,'');
 return {comment:lines.join('\n').replace(/\n{3,}/g,'\n\n'),added:missing.length};
}

/* What the author can act on, checked against the comment: failed gates, code concerns, failed proof steps, open
   findings and everything the review could not verify. Pending bots and gates that do not apply stay on the journey. */
export function rjCoverage(result,comment=[result?.comment,...(result?.inline||[]).map(c=>`${c.path}:${c.line} ${c.body}`)].filter(Boolean).join('\n\n')){
 const text=String(comment||'').toLowerCase(),have=words(text);
 return [...rjConcerns(result).filter(c=>c.actionable),...notVerified(result).map(nvConcern)].map(c=>({...c,covered:mentions(text,have,c)}));
}

export function rjMatrix(entry,stations){
 const frames=new Map(entry.frames.map(f=>[f[0],f])),reached=Math.max(...entry.frames.map(f=>f[0]));
 return stations.map(([icon,label],i)=>{
  const f=frames.get(i);
  const lanes=(entry.islands?.[i]||[]).map(c=>({name:c.label||c.name,state:c.state,status:c.word||(c.ran>1?`${c.passed}/${c.ran} passed${c.state==='run'?', running':''}`:LANE_STATUS[c.state]||c.state),detail:c.reason||'',agent:c.agent||''}));
  return {i,icon,label,state:f?TONE_STATE[f[4]]||'pass':i<reached?'skip':'pending',status:f?String(f[3]||'').replace(/\n/g,' · '):i<reached?'not recorded':'not reached',
   title:f?.[1]||'',detail:f?.[6]||f?.[2]||'',link:f?.[5]||null,checks:[...(entry.subs?.[i]||[]),...lanes]};
 });
}

/* ── Triage journey: one triage run from the issue list to its shortlist; nothing starts until you pick from it ── */
// Each station is a step triage takes. Ruled-out issues hang off Screen, where they failed a check.
// The reason Scan gives an issue it discards for having no details.
export const BLANK_REASON='No details: the issue has no description and no comment saying what is wrong, how to reproduce it or what done looks like. Ask the reporter for details before anyone takes it.';
// Scan reads every open issue and discards the ones settled at a glance; Screen checks the candidates left in depth.
export const TJ_STATIONS=[['inbox','Scan','quick checks'],['search','Screen','eight checks each'],['book','Shortlist','for you to pick']];
export const TJ_RULED=1;
// The issue-triage skill's readiness gates, in its order, with the key each triage reports per issue. The open-PR limit
// is not one: it is about the contributor, and Launch checks it.
// Each gate reads as what is true of the issue: [key, gate, said when it passes, said when it fails].
export const TRIAGE_GATES=[['ownership','Ownership','Unclaimed','Claimed by someone else'],['competing','No competing work','No competing PR','Competing PR'],['accepted','Maintainer go-ahead','Maintainer go-ahead','No maintainer go-ahead'],['design','Not a design proposal','Ready to build','Needs a design'],['fixed','Not already fixed','Still broken','Already fixed'],['fits','Fits contributing guide','Fits the guide','Outside the guide'],['test','A test can prove it','Testable','No test can prove it'],['upstream','No external dependency','No external dependency','External dependency']];
/* Issues Warp Speed skipped before screening, as ruled-out rows: assigned to someone else, or closed by another
   contributor's open PR. Built from gh data, so only the gate it failed is known. */
export function skippedEntries(skipped,repo){
 return (skipped||[]).filter(s=>Number.isInteger(s?.number)).map(s=>{
  const who=(s.who||[]).map(l=>'@'+l).join(', '),prs=(s.prs||[]).map(p=>`#${p.number}${p.author?` by @${p.author}`:''}`).join(', ');
  return {url:`https://github.com/${repo}/issues/${s.number}`,number:s.number,title:String(s.title||`Issue #${s.number}`),status:'blocked',skipped:true,
   ...(s.why==='pr'?{reason:`Competing PR: ${prs} already closes it. Skipped without screening.`,gates:{competing:'fail'}}:{reason:`Claimed by ${who||'another contributor'}. Skipped without screening.`,gates:{ownership:'fail'},who:s.who||[]})};
 });
}
/* What an issue waits on, from its triage reason: another project (its owner/repo, or the name before "support"), or another
   issue in this repository. Deterministic; empty when the reason names neither. */
export function dependencyLabel(reason,repo=''){
 const t=String(reason||''),own=String(repo).toLowerCase(),self=own.split('/')[1]||'';
 const said=/External dependency:\s*([^.;\n]+)/i.exec(t)?.[1]?.trim();if(said)return `External dependency: ${said}`;
 const other=[...t.matchAll(/\b([\w.-]+\/[\w.-]+)#\d+/g)].map(m=>m[1]).find(r=>r.toLowerCase()!==own);if(other)return `External dependency: ${other}`;
 const named=[...t.matchAll(/\b([A-Z][\w-]+)(?:'s)? (?:#\d+|(?:adapter |status )?support)/g)].map(m=>m[1]).find(n=>n.toLowerCase()!==self&&!/^(?:Requires|Current|No|The|Merged|Linked|Closed|Open|Active|Issue|PR|See|Parent|Related|Sibling|Epic|Upstream|Maintainer)$/.test(n));
 if(named)return `External dependency: ${named}`;
 const waits=/(?:depends? on|blocked by|waits? on)\s+(#\d+)/i.exec(t)?.[1];return waits?`Waits on ${waits}`:'';
}
export const GATE_RESULTS=['pass','fail','unsure'];
// Gate results decide the verdict: any failed gate rules the issue out, and an unsure gate means Research looks first.
export function gatedVerdict(raw,status){
 if(!raw||typeof raw!=='object')return {status};
 const gates=Object.fromEntries(TRIAGE_GATES.map(([k])=>[k,GATE_RESULTS.includes(raw[k])?raw[k]:null]).filter(([,v])=>v));
 if(!Object.keys(gates).length)return {status};
 const v=Object.values(gates);
 return {status:v.includes('fail')?'blocked':status==='ready'&&(v.includes('unsure')||v.length<TRIAGE_GATES.length)?'needs-assessment':status,gates};
}
// Issues the agent reported one by one while triage runs, each on a [WARPSPEED_ISSUE] line; the last report of an issue wins.
export function liveIssues(output,repo){
 const out=new Map(),home=`https://github.com/${String(repo||'').toLowerCase()}/issues/`;
 for(const m of String(output||'').matchAll(/\[WARPSPEED_ISSUE\]\s*(\{[^\n]*\})/g)){
  let i;try{i=JSON.parse(m[1]);}catch{continue;}
  const url=String(i?.url||''),n=/^\d+$/.test(url.toLowerCase().slice(home.length))?Number(url.slice(home.length)):0;
  if(!n||!url.toLowerCase().startsWith(home)||!['ready','blocked','needs-assessment'].includes(i.status))continue;
  const g=gatedVerdict(i.gates,i.status);
  out.set(n,{url,number:n,title:String(i.title||`Issue #${n}`).slice(0,240),status:g.status,reason:String(i.reason||'').slice(0,1000),...(g.gates?{gates:g.gates}:{})});
 }
 return [...out.values()];
}
// Why an issue was ruled out, from the triage reason. The first match wins, so a claim that also has a PR counts as claimed.
export const TRIAGE_REASONS=[
 {id:'blank',label:'No details',icon:'file',test:/^No details:|\b(empty|no) (body|description)\b|title only|only the title/i},
 {id:'claimed',label:'Claimed',icon:'user',test:/\b(claimed|assigned to|assignee|self-assigned|is working on)\b/i},
 {id:'overlap',label:'Competing PR',icon:'pr',test:/(?<!\bno )\b(open|draft|active|competing)\b[^.]{0,30}\bPR\b|\bPR #\d+\b[^.]{0,40}\b(implements|fixes|addresses|covers)\b|competing work/i},
 {id:'fixed',label:'Already fixed',icon:'check',test:/already (?:\w+ )?(fixed|resolved|implemented|merged|delivered)|delivered by merged|no longer reproduc|fixed on main|not reproducible|works on current main/i},
 {id:'decision',label:'Needs a decision',icon:'message',test:/maintainer (agreement|decision|input|approval|direction)|design decision|needs (triage|discussion|design|agreement)|requires coordinat|unresolved|acceptance|not accepted|RFC/i},
 {id:'upstream',label:'Waiting upstream',icon:'clock',test:/\bupstream\b|depends? on (?:interfaces|an?|the) |leaves its fix to|ownership to|\black(?:s|ing) (?:native|support)/i},
 {id:'scope',label:'Out of scope',icon:'shield',test:/out of scope|policy|not a (good )?fit|too (large|broad)|requires? (access|hardware|credentials|internal)|internal only|security disclosure/i},
];
export function triageReason(text){return TRIAGE_REASONS.find(r=>r.test.test(String(text||'')))?.id||'other';}
export function triageReasonLabel(text){const id=triageReason(text);return TRIAGE_REASONS.find(r=>r.id===id)?.label||'Other';}
const num=(text,re)=>{const m=re.exec(String(text||''));return m?Number(m[1]):null;};
// Each ruled-out reason becomes a lane at Ruled out, counting its issues, with the issue numbers on hover.
const GATE_ICONS={ownership:'user',competing:'pr',accepted:'message',design:'bulb',fixed:'wrench',fits:'book',test:'scan',upstream:'link'};
/* The Screen station's lanes: one per readiness gate, counting the issues that failed it or left it unsure. An issue can
   fail more than one gate. Runs from before gates were recorded fall back to one lane per ruled-out reason. */
export function triageLanes(issues){
 const gated=issues.filter(i=>i.gates);
 if(gated.length)return TRIAGE_GATES.map(([k,gate,,no])=>{
  const by=r=>gated.filter(i=>i.gates[k]===r),fail=by('fail'),unsure=by('unsure'),pass=by('pass').length,hit=fail.length?fail:unsure;
  return {id:`gate-${k}`,name:gate,label:gate,miss:no,count:fail.length,icon:GATE_ICONS[k],gate:true,state:fail.length?'fail':unsure.length?'warn':pass?'pass':'skip',
   word:fail.length?`${fail.length} failed`:unsure.length?`${unsure.length} unsure`:pass?`${pass} passed`:'not recorded',
   ran:0,passed:0,failed:0,running:0,skipped:0,ticks:[],fticks:[],end:1,reason:hit.slice(0,8).map(i=>`#${i.number} ${i.title||''}`.trim()).join('\n')};});
 const out=issues.filter(i=>i.status==='blocked'),groups=new Map();
 for(const i of out){const id=triageReason(i.reason);(groups.get(id)||groups.set(id,[]).get(id)).push(i);}
 return [...TRIAGE_REASONS,{id:'other',label:'Other',icon:'alert'}].filter(r=>groups.has(r.id)).map(r=>{const list=groups.get(r.id);
  return {id:`triage-${r.id}`,name:r.label,label:r.label,miss:r.label,count:list.length,icon:r.icon,gate:true,state:'warn',word:`${list.length} ${list.length===1?'issue':'issues'}`,
   ran:0,passed:0,failed:0,running:0,skipped:0,ticks:[],fticks:[],end:1,reason:list.slice(0,8).map(i=>`#${i.number} ${i.title||''}`.trim()).join('\n')};});
}
// The run's frames: [station, title, detail, chip, tone]. Counts come from the shortlist and its summary; nothing is invented.
export function triageFrames(run,{brief=t=>t}={}){
 const sl=run.issueShortlist||{},issues=sl.issues||[],summary=String(sl.summary||'');
 const listed=num(summary,/(\d+) open issues? listed/i),skipped=num(summary,/(\d+) skipped as assigned/i),unreached=num(summary,/(\d+) not reached/i);
 const ready=issues.filter(i=>i.status==='ready'),unsure=issues.filter(i=>i.status==='needs-assessment'),out=issues.filter(i=>i.status==='blocked');
 const said=String((run.progress||[]).filter(s=>s.kind==='message').at(-1)?.text||'').replace(/\s+/g,' ').trim();
 // The agent's per-issue lines are data for the table; the caption counts them instead of printing them.
 const seen=run.status==='running'?liveIssues(run.output,run.scope?.[0]):[],latest=seen.at(-1);
 const doing=latest?`${seen.length} screened so far. Latest: #${latest.number} ${latest.title}`:/\[WARPSPEED_ISSUE\]/.test(said)?'':brief(said);
 const pool=run.issuePool,dropped=pool?(pool.assigned||0)+(pool.hasPR||0)+(pool.blank?.length||0):null;
 const why0=pool?[pool.assigned&&`${pool.assigned} claimed by others`,pool.hasPR&&`${pool.hasPR} covered by another contributor's PR`,pool.blank?.length&&`${pool.blank.length} with no details`,pool.checkedBefore&&`${pool.checkedBefore} screened in an earlier triage`].filter(Boolean).join(', '):'';
 const scan=pool?[0,`${pool.listed} issues scanned`,`${dropped} discarded${why0?`: ${why0}`:''}. ${pool.candidates.length} left to screen.`,`${dropped} discarded`]:null;
 if(run.status==='running')return [scan||[0,'Scanning issues',`Reading open issues${run.scope?.[0]?` in ${run.scope[0]}`:''}`,'scanning'],[1,'Screening…',doing||'Checking each candidate against the eight gates','now','amethyst']];
 if(sl.error||run.status==='failed')return [[0,'Triage stopped',sl.error||run.error||'The triage run did not finish.','stopped','ruby']];
 // Issues a priority source named (QA labels, for one) are screened first; the Scan station says how many of each lane.
 const lanes=[...issues.reduce((m,i)=>i.lane?m.set(i.lane,(m.get(i.lane)||0)+1):m,new Map())].map(([l,n])=>`${n} ${n===1?l:`${l}s`}`.toLowerCase().replace(/\bqa\b/g,'QA'));
 const blankOut=i=>i.reason===BLANK_REASON,screened=issues.filter(i=>!i.skipped&&!blankOut(i)),total=pool?.listed??listed;
 const f=[scan?[0,scan[1],[lanes.length&&`Screened first: ${lanes.join(', ')}.`,scan[2]].filter(Boolean).join(' '),scan[3]]
  :[0,total!=null?`${total} issues scanned`:'Open issues scanned',[lanes.length&&`Screened first: ${lanes.join(', ')}.`,skipped?`${skipped} discarded as claimed by others.`:'None discarded as claimed by others.'].filter(Boolean).join(' '),total!=null?`${total} scanned`:'scanned']];
 const why=triageLanes(issues).filter(l=>l.count).sort((x,y)=>y.count-x.count).map(l=>`${l.miss} ${l.count}`).join(' · ');
 const outScreened=screened.filter(i=>i.status==='blocked').length;
 f.push([1,`${screened.length} screened${outScreened?`, ${outScreened} ruled out`:''}`,[unreached?`${unreached} candidates not reached once enough were ready. Find more picks up where this stopped.`:'Every candidate was screened.',why&&`Failed: ${why}.`].filter(Boolean).join(' '),`${screened.length} screened`]);
 // Triage ends by handing issues to the Research tab; research itself runs there, not here.
 const nums=l=>l.slice(0,4).map(i=>`#${i.number}`).join(', ')+(l.length>4?'…':'');
 const chip=[ready.length&&`${ready.length} ready`,unsure.length&&`${unsure.length} to research`].filter(Boolean).join(' · ');
 f.push(ready.length||unsure.length?[2,`${ready.length+unsure.length} shortlisted`,[ready.length&&`Ready to start: ${nums(ready)}.`,unsure.length&&`Research first: ${nums(unsure)}. The Research tab rechecks ${unsure.length===1?'it':'them'} on current main, then waits for you.`].filter(Boolean).join(' '),chip,ready.length?'emerald':'topaz']
  :[2,'Nothing shortlisted',unreached?'Find more to screen the candidates not reached yet.':'Nothing to launch from this triage.','none ready','muted']);
 return f;
}

/* A launch the agent stopped because the project wants the issue claimed in the contributor's own words first (an AI
   policy that bars AI-written comments). Only the user can clear it, and a retry before the claim stops the same way. */
const CLAIM_GATE=/\bclaim\b/i,OWN_WORDS=/personally written|human[- ]written|in your own words|yourself|no claim from|AI-written/i;
export function claimGate(reason){return CLAIM_GATE.test(String(reason||''))&&OWN_WORDS.test(String(reason||''));}
export function launchStop(reason,num){
 if(!claimGate(reason))return {caption:'Launch blocked',text:String(reason||''),claim:false};
 return {caption:'Waiting for your claim',text:`This project wants you to claim #${num} in your own words before any work starts, and does not allow AI-written comments. Post a short comment on the issue saying you are taking it, then retry the launch.`,claim:true};
}
