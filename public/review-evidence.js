// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* The evidence behind a PR review, kept apart so the dashboard, the verdict and the posted review all read the same
   facts: the checks the reviewer ran, the findings it tracked across rounds, the PR's gates and merge readiness. Shared
   by the result parser, the journey and the server's posting guard. */
const SHA=/^[0-9a-f]{7,40}$/i;
const sha=v=>SHA.test(String(v||''))?String(v).toLowerCase():null;
const text=(v,n=300)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,n);
const same=(a,b)=>Boolean(a&&b)&&(a.startsWith(b)||b.startsWith(a));

/* A validation the reviewer ran. A test written to confirm a reported defect is defect-reproduced, never a pass of the
   PR. A failure counts as inherited only with the same test failing on a named base commit. */
export const CHECK_STATES=['passed','failed','defect-reproduced','env-blocked','pending','skipped','not-applicable'];
export const CHECK_WORD={passed:'passed',failed:'failed','defect-reproduced':'defect reproduced','env-blocked':'environment blocked',pending:'pending',skipped:'skipped','not-applicable':'not applicable'};
const BASE_RESULTS=['failed','passed','not-run','lacks-feature'];
export function normalizeChecks(list,head){
 return (Array.isArray(list)?list:[]).filter(c=>c&&CHECK_STATES.includes(c.state)&&text(c.name,1)).slice(0,24).map(c=>{
  const out={name:text(c.name,120),state:c.state,head:sha(c.head)||sha(head),detail:text(c.detail)};
  if(c.state!=='failed')return out;
  const base=sha(c.base),evidence=text(c.evidence),baseResult=BASE_RESULTS.includes(c.baseResult)?c.baseResult:'not-run';
  out.base=base;out.baseResult=baseResult;out.evidence=evidence;
  if(c.origin==='inherited'){
   if(baseResult==='lacks-feature')return {...out,origin:'unclassified',note:'The base lacks this feature, so the test cannot fail there. An equivalent comparison is needed before calling it inherited.'};
   if(baseResult!=='failed'||!base||!evidence)return {...out,origin:'unclassified',note:'Called inherited without the same test failing on a named base commit.'};
   return {...out,origin:'inherited'};
  }
  return {...out,origin:c.origin==='candidate'?'candidate':'unclassified'};
 });
}

/* Findings carry a stable id so each round can say what happened to them. found means first seen in this review, with no
   claim about which commit introduced it; introduced needs that commit. Fixed, reopened and superseded need evidence. */
export const FINDING_STATES=['found','introduced','unresolved','fixed','reopened','superseded'];
export const OPEN_STATES=['found','introduced','unresolved','reopened'];
export const FINDING_WORD={found:'new in this review',introduced:'introduced',unresolved:'still open',fixed:'fixed',reopened:'reopened',superseded:'superseded'};
const SEVERITIES=['blocking','major','minor','nit'];
export function normalizeFindings(list){
 const seen=new Set();
 return (Array.isArray(list)?list:[]).filter(f=>f&&/^[a-z0-9][a-z0-9-]{2,59}$/.test(f.id||'')&&FINDING_STATES.includes(f.state)&&!seen.has(f.id)&&seen.add(f.id)).slice(0,20).map(f=>{
  const code=text(f.evidence?.code),validation=text(f.evidence?.validation),commit=sha(f.evidence?.commit);
  const out={id:f.id,title:text(f.title,140)||f.id,severity:SEVERITIES.includes(f.severity)?f.severity:'major',state:f.state,where:text(f.where,160),evidence:{code,validation,...(commit?{commit}:{})}};
  if(f.state==='introduced'&&!commit)return {...out,state:'found',note:'No commit shows where it was introduced, so it is new in this review.'};
  if(['fixed','reopened'].includes(f.state)&&!code&&!validation)return {...out,state:'unresolved',note:`Reported ${f.state} without code or validation evidence.`};
  if(f.state==='superseded'){const by=String(f.supersededBy||'');return /^[a-z0-9][a-z0-9-]{2,59}$/.test(by)?{...out,supersededBy:by}:{...out,state:'unresolved',note:'Reported superseded without naming the finding that replaces it.'};}
  return out;
 });
}
export const openFindings=r=>(r?.findings||[]).filter(f=>OPEN_STATES.includes(f.state));
// Under a project approval rule only the findings it blocks on (severity blocking) hold an approval.
const blockingOpen=r=>openFindings(r).filter(f=>(hasPolicy(r)?['blocking']:['blocking','major']).includes(f.severity));

/* Each finding across a PR's review rounds, oldest first. A settled fix stays fixed unless a later round reopens it with
   evidence; an open finding a later round leaves out is "not rechecked", not fixed. */
export function findingHistory(rounds){
 const by=new Map();
 rounds.forEach((r,i)=>{
  const ids=new Set();
  for(const f of r.findings||[]){
   ids.add(f.id);
   const h=by.get(f.id)||{id:f.id,title:f.title,firstRound:i+1,steps:[]};by.set(f.id,h);h.title=f.title;
   const prev=h.steps.at(-1)?.state;
   let state=f.state,note=f.note||'';
   if(prev==='fixed'&&OPEN_STATES.includes(state)&&state!=='reopened'){state='fixed';note='A later round reported it open without reopening evidence, so the earlier fix stands.';}
   if(state==='reopened'&&prev!=='fixed')state=prev?'unresolved':'found';
   h.steps.push({round:i+1,head:r.head||null,state,note,evidence:f.evidence});
  }
  for(const h of by.values())if(!ids.has(h.id)&&h.steps.at(-1)&&OPEN_STATES.includes(h.steps.at(-1).state)&&h.steps.at(-1).round===i)h.steps.push({round:i+1,head:r.head||null,state:'not-rechecked',note:'This round did not recheck it.'});
 });
 return [...by.values()].map(h=>({...h,state:h.steps.at(-1).state}));
}

/* A bot's status check is not its review. CodeRabbit can show a green check while its review is paused on an old
   commit; the Advisor can be stale or never start because the CI it waits for failed. */
export const GATE_STATES=['passed','failed','pending','missing','not-applicable','paused','stale','not-started'];
export const GATE_WORD={pending:'pending',missing:'missing','not-applicable':'not used here',paused:'paused',stale:'stale','not-started':'not started'};
export function normalizeGates(list,head){
 return (Array.isArray(list)?list:[]).filter(g=>g&&typeof g.name==='string'&&GATE_STATES.includes(g.state)).slice(0,14).map(g=>{
  const out={name:g.name.trim().slice(0,40),state:g.state,detail:text(g.detail,240)};
  if(['success','failure','pending','none'].includes(g.check))out.check=g.check;
  const covers=sha(g.covers);if(covers)out.covers=covers;
  if(g.prerequisite)out.prerequisite=text(g.prerequisite,80);
  if(out.state==='passed'&&covers&&head&&!same(covers,head))return {...out,state:'stale',note:`Its result covers ${covers.slice(0,7)}, not the reviewed head.`};
  return out;
 });
}

/* The project's own approval rule, when its review skills define one (NemoClaw: the maintainer-day merge gate). Each
   of its hard gates passes, fails, is pending or does not apply; this alone decides approve or not. Everything else a
   review reports is advisory. */
const POLICY_STATES=['passed','failed','pending','not-applicable'];
export function normalizePolicy(p){
 const gates=(Array.isArray(p?.gates)?p.gates:[]).filter(g=>g&&typeof g.name==='string'&&g.name.trim()&&POLICY_STATES.includes(g.state)).slice(0,12)
  .map(g=>({name:g.name.trim().slice(0,60),state:g.state,detail:text(g.detail,240)}));
 return gates.length?{source:text(p.source,120),gates:policyFixes(gates)}:null;
}
/* Two ways a review misreads an approval rule, corrected so one problem is not shown as three.
   A merge state GitHub blocks only for the missing approving review passes: this review is what supplies it.
   A required-checks gate does not fail for a check the ruleset does not require when the trusted checker has its own
   gate for it. */
const MERGE_GATE=/merge|mergeable/i,ONLY_REVIEW=/review[_ ]required|approving review|required review/i,REAL_BLOCK=/conflict|dirty|(?<!non-|not |not a )\bdraft\b|(?<!not )\bclosed\b|unstable|behind.*(strict|up.to.date)|failing required/i;
const CI_GATE=/^(ci|required (ci|checks))|ci green|required checks/i,CHECKER=/trusted (checker|gate)/i,NOT_REQUIRED=/required checks (all )?pass|not (a )?required|non-required|trusted (checker|wrapper) rejects/i;
function policyFixes(gates){
 const checkerFailed=gates.some(g=>CHECKER.test(g.name)&&g.state==='failed');
 return gates.map(g=>{
  if(g.state==='failed'&&MERGE_GATE.test(g.name)&&ONLY_REVIEW.test(g.detail)&&!REAL_BLOCK.test(g.detail))
   return {...g,state:'passed',note:'Blocked only for the approving review this review supplies.'};
  if(g.state==='failed'&&checkerFailed&&CI_GATE.test(g.name)&&!CHECKER.test(g.name)&&NOT_REQUIRED.test(g.detail))
   return {...g,state:'passed',note:'Required checks pass; the other failure is counted under the trusted checker.'};
  return g;
 });
}
export const policyOpen=r=>(r?.policy?.gates||[]).filter(g=>g.state==='failed'||g.state==='pending');
export const hasPolicy=r=>Boolean(r?.policy?.gates?.length);

/* The approval a maintainer posts past the review's recommendation: why the code is right, what must still turn green on
   this head before merge (running or failing checks, recommended E2E not yet passed), which approval-rule gate it overrides,
   and that a later code push needs a fresh review. checks is the live {failing,running} report for the head. */
export function approveAnywayText(r,{failing=[],running=[]}={}){
 const names=xs=>{const n=[...new Set(xs.map(x=>x.name||x))];return n.length>2?`${n.slice(0,-1).join(', ')} and ${n.at(-1)}`:n.join(' and ');};
 const why=String(r?.comment||'').split(/\n\s*\n/).slice(1).find(p=>p.trim()&&!/^(?:note|Advisor feedback|Recommended E2E|Tested|issue|suggestion|question|chore)\b/i.test(p.trim()));
 const e2e=(r?.readiness?.e2e?.items||[]).filter(i=>i.applies!==false&&!['passed','not-applicable'].includes(i.state));
 const wait=[...running,...e2e];
 const rule=policyOpen(r);
 return [
  `LGTM.${why?` ${why.replace(/\s*No inline comments follow\.?/i,'').trim()}`:''}`,
  failing.length?`Still failing on this head: ${names(failing)}. Merge only after ${failing.length>1?'they are':'it is'} green.`:'',
  wait.length?`Merge only after ${wait.length>1?'these are':'this is'} green on this head: ${names(wait)}.`:'',
  rule.length?`${names(rule)} ${rule.length>1?'are':'is'} ${rule.every(g=>g.state==='pending')?'still pending':'not passing'}. I'm approving past ${rule.length>1?'them':'it'} as a maintainer decision.`:'',
  'If you push code changes after this, please re-request review so the approval covers what actually merges. A branch update from main is fine.'
 ].filter(Boolean).join('\n\n');
}

/* Merge readiness, apart from the code verdict. Blockers say whose problem each one is; a branch update is advice only
   with a reason, and an upstream repair must name its commit and the failures it fixes. */
export const MERGE_STATES=['ready','update-branch','waiting','blocked'];
export const MERGE_WORD={ready:'ready','update-branch':'update branch',waiting:'waiting on checks',blocked:'blocked'};
const BLOCKERS=['conflict','policy','candidate-ci','inherited-ci','pending-ci','review-evidence','branch'];
export const BLOCKER_WORD={conflict:'conflicts','policy':'repository policy','candidate-ci':'CI failure from this PR','inherited-ci':'CI failure from the base','pending-ci':'checks still running','review-evidence':'review evidence missing',branch:'branch out of date'};
const UPDATE_REASONS=['policy','conflict','dependency','upstream-repair'];
export function normalizeMerge(m){
 if(!m||!MERGE_STATES.includes(m.state))return null;
 const out={state:m.state,detail:text(m.detail,240)};
 const blockers=(Array.isArray(m.blockers)?m.blockers:[]).filter(b=>b&&BLOCKERS.includes(b.kind)).slice(0,8).map(b=>({kind:b.kind,detail:text(b.detail,200)}));
 if(blockers.length)out.blockers=blockers;
 const u=m.update;
 if(u&&UPDATE_REASONS.includes(u.reason)){
  const prs=(Array.isArray(u.repair?.prs)?u.repair.prs:[]).map(x=>String(x).match(/\d{1,7}/)?.[0]).filter(Boolean).map(n=>`#${n}`).slice(0,6);
  const repair=u.reason==='upstream-repair'?{commit:sha(u.repair?.commit),fixes:(Array.isArray(u.repair?.fixes)?u.repair.fixes:[]).map(x=>text(x,80)).filter(Boolean).slice(0,8),...(prs.length?{prs}:{})}:null;
  out.update={reason:u.reason,...(repair?{repair}:{})};
  if(repair&&(!repair.commit||!repair.fixes.length))out.unjustified='An upstream repair must name its commit and the failures it fixes.';
 }else if(m.state==='update-branch')out.unjustified='A branch update needs a reason: policy, conflicts, a dependency, or a verified upstream repair.';
 return out;
}

/* Contradictions between what the review found and what it says. Each names the GitHub actions it should stop until
   someone looks: an approval over an open defect, changes requested with nothing open, an inherited-failure claim with
   no base evidence, and so on. */
const INHERITED_SAID=/\b(?:pre-?existing|inherited|fails? on (?:the )?(?:base|main) too|also fails? on (?:the )?(?:base|main)|upstream failures?)\b/i;
const UPDATE_SAID=/\b(?:update|rebase|merge (?:in )?(?:main|v\d+|the base))\b[^.\n]{0,40}\bbranch\b|\bupdate the branch\b/i;
export function contradictions(r,{event=null,comment=r?.comment}={}){
 if(!r)return [];
 const out=[],add=(id,said,blocks)=>out.push({id,text:said,blocks});
 const open=blockingOpen(r),acc=(r.proof?.steps||[]).filter(s=>['acceptance','fixed'].includes(s.step));
 // A defect reproduced on the base proves the fix; only one that shows on the reviewed head counts against approval.
 const onHead=c=>!c.head||!r.head||c.head.startsWith(r.head.slice(0,7))||r.head.startsWith(c.head.slice(0,7));
 const defect=(r.checks||[]).filter(c=>c.state==='defect-reproduced'&&onHead(c)||c.state==='failed'&&c.origin==='candidate');
 const ev=event||(r.recommendation==='approve'?'APPROVE':r.recommendation==='request-changes'?'REQUEST_CHANGES':'COMMENT'),proofBlocks=hasPolicy(r)?[]:['APPROVE'];
 const rule=policyOpen(r);
 if(ev==='APPROVE'&&rule.length)add('approve-policy',`Approving while the project's approval rule shows ${rule.map(g=>`${g.name} ${g.state}`).join(', ')}.`,['APPROVE']);
 if(ev!=='APPROVE'&&hasPolicy(r)&&!rule.length&&!blockingOpen(r).length&&!r.outsideArea)add('policy-passes',"Every gate of the project's approval rule passes and no blocking finding is open, yet the review does not approve.",[]);
 if(ev==='APPROVE'&&open.length)add('approve-open',`Approving while ${open.length===1?`"${open[0].title}" is`:`${open.length} findings are`} still open.`,['APPROVE']);
 if(ev==='APPROVE'&&defect.length)add('approve-defect',`Approving while ${defect.map(c=>c.name).join(', ')} ${defect.length===1?'shows':'show'} a defect on the reviewed head.`,['APPROVE']);
 if(acc.some(s=>s.state==='passed')&&acc.some(s=>s.state==='failed'))add('acceptance-mixed','Some acceptance or fix steps passed and others failed; the proof is not met.',proofBlocks);
 else if(open.length&&acc.length&&acc.every(s=>s.state==='passed'))add('acceptance-open',`The proof reports every acceptance step met while "${open[0].title}" is open.`,proofBlocks);
 if(ev==='REQUEST_CHANGES'&&!openFindings(r).length&&!(r.areas||[]).some(a=>a.verdict==='fail'))add('changes-nothing-open','Requesting changes with no open finding or failing area to point the author at.',['REQUEST_CHANGES']);
 if(INHERITED_SAID.test(String(comment||''))&&!(r.checks||[]).some(c=>c.origin==='inherited'))add('inherited-unproven','The comment calls a failure inherited, but no check shows the same test failing on a named base commit.',['APPROVE','COMMENT','REQUEST_CHANGES']);
 for(const c of r.checks||[])if(c.note&&c.state==='failed')add(`check-${c.name}`,`${c.name}: ${c.note}`,[]);
 if(r.merge?.unjustified&&UPDATE_SAID.test(String(comment||'')))add('update-unjustified',`The comment asks for a branch update, but ${r.merge.unjustified.charAt(0).toLowerCase()+r.merge.unjustified.slice(1)}`,['APPROVE','COMMENT','REQUEST_CHANGES']);
 if((r.merge?.blockers||[]).some(b=>b.kind==='inherited-ci')&&!(r.checks||[]).some(c=>c.origin==='inherited'))add('inherited-blocker','Merge readiness blames the base for a CI failure without a check that shows it failing there.',[]);
 return out;
}

/* The three outcomes a review has, never folded into one: what the code deserves, whether GitHub would merge it, and
   what was published. */
const PUBLISHED={APPROVE:'approved',COMMENT:'commented',REQUEST_CHANGES:'changes requested'};
export function outcomes(r){
 if(!r)return null;
 const code=r.held?'held':r.recommendation==='approve'?'approve':r.recommendation==='request-changes'?'request changes':'comment';
 const m=r.merge;
 const merge=m?{state:m.state,word:MERGE_WORD[m.state],blockers:(m.blockers||[]).map(b=>BLOCKER_WORD[b.kind]),unjustified:m.unjustified||''}:null;
 const p=r.posted;
 const publication=p?{state:PUBLISHED[p.event]||'posted',url:p.url||null,verified:p.verified||null,at:p.at}:{state:'not posted'};
 return {code,merge,publication};
}

/* Validation tallies by state, so a reproduced defect never counts as a pass. */
export function checkTally(checks){
 const n={};for(const c of checks||[])n[c.state]=(n[c.state]||0)+1;
 return n;
}
export function tallyText(checks){
 const n=checkTally(checks),order=['passed','failed','defect-reproduced','env-blocked','pending','skipped','not-applicable'];
 return order.filter(s=>n[s]).map(s=>`${n[s]} ${CHECK_WORD[s]}`).join(' · ');
}

/* Inline review comments: each sits on a line of the head version of a changed file, the way Google's Critique and
   GitHub reviews attach comments, so the author resolves them one by one. GitHub accepts a comment only on a line
   inside the PR's diff; anything else goes into the top-level comment as file:line text so nothing is lost. */
export const INLINE_MAX=20;
const SAFE_PATH=/^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[\w@.+\-/ ]{1,300}$/;
const int=v=>/^\d{1,7}$/.test(String(v??'').trim())?Number(v):NaN;
export function normalizeInline(list){
 return (Array.isArray(list)?list:[]).map(c=>c&&{...c,line:int(c.line),startLine:int(c.startLine)}).filter(c=>c&&SAFE_PATH.test(String(c.path||''))&&c.line>0&&String(c.body||'').trim()).slice(0,INLINE_MAX).map(c=>{
  const out={path:String(c.path),line:c.line,body:String(c.body).trim().slice(0,2000)};
  if(Number.isInteger(c.startLine)&&c.startLine>0&&c.startLine<c.line&&c.line-c.startLine<=40)out.startLine=c.startLine;
  if(typeof c.suggestion==='string'&&c.suggestion.length<=2000)out.suggestion=c.suggestion.replace(/\n+$/,'');
  return out;
 });
}
// The head-side (RIGHT) line numbers a unified-diff patch shows: added and context lines.
export function diffLines(patch){
 const lines=new Set();let right=0,inHunk=false;
 for(const l of String(patch||'').split('\n')){
  const h=l.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
  if(h){right=Number(h[1]);inHunk=true;continue;}
  if(!inHunk||l.startsWith('\\'))continue;
  if(l.startsWith('-'))continue;
  lines.add(right);right++;
 }
 return lines;
}
export const inlineText=c=>`${c.body}${c.suggestion!=null?`\n\n\`\`\`suggestion\n${c.suggestion}\n\`\`\``:''}`;
// Which inline comments GitHub can place, given each changed file's patch; a range must lie wholly in the diff.
export function placeInline(items,files){
 const shown=new Map((files||[]).map(f=>[f.filename,diffLines(f.patch)]));
 const placed=[],unplaced=[];
 for(const c of items||[]){
  const lines=shown.get(c.path);
  if(!lines?.has(c.line)){unplaced.push(c);continue;}
  const range=c.startLine&&Array.from({length:c.line-c.startLine+1},(_,i)=>c.startLine+i).every(n=>lines.has(n));
  placed.push(range?c:{...c,startLine:undefined});
 }
 return {placed,unplaced};
}
// Inline comments GitHub could not place, as file:line lines for the top-level comment.
export const unplacedText=list=>list.map(c=>`${c.path}:${c.startLine?`${c.startLine}-`:''}${c.line}: ${c.body}${c.suggestion!=null?`\n\n\`\`\`\n${c.suggestion}\n\`\`\``:''}`).join('\n\n');
