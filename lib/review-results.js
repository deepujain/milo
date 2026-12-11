// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {manualGitHubMessages} from './policy.js';
import {REVIEW_AREAS,plainDashes,withNotVerified} from '../public/review-journey.js';
import {normalizeChecks,normalizeFindings,normalizeGates,normalizeMerge,normalizePolicy,normalizeInline,policyOpen,contradictions} from '../public/review-evidence.js';
const RECOMMENDATIONS=['approve','comment','request-changes'];
const derived=v=>['approved','ready-not-posted'].includes(v)?'approve':v==='changes-requested'?'request-changes':'comment';
const VERDICTS=['approved','commented','changes-requested','ready-not-posted','blocked','pending','unchanged'];
const PROOF_KINDS=['bug','feature','refactor','docs','other'];
const PROOF_STATES=['reproduced-and-fixed','fixed-not-reproduced','exercised','unchanged','not-reproducible','not-attempted'];
const PROOF_STEP_IDS=['reproduce','fixed','exercised','acceptance','unchanged'],STEP_STATES=['passed','failed','not-run','env-blocked'];
const AREA_VERDICTS=['pass','concern','fail','n/a'];
const CORE=REVIEW_AREAS.map(a=>a[0]);
function areasOf(list){
 const out=[],seen=new Set();
 for(const a of Array.isArray(list)?list:[]){
  const area=String(a?.area||'').trim().slice(0,60),key=area.toLowerCase();
  if(!area||seen.has(key)||!AREA_VERDICTS.includes(a.verdict))continue;
  seen.add(key);out.push({area:CORE.includes(key)?key:area,verdict:a.verdict,detail:String(a.detail||'').slice(0,300)});
 }
 return out.slice(0,24);
}
/* Under the project's approval rule, only that rule holds an approval. Without one, an approval needs a verdict on every
   core area and no failing area; otherwise Warp Speed holds it as a comment. */
function approvalHeld(areas,policy){
 if(policy){const open=policyOpen({policy});return open.length?`Not approved: the approval rule shows ${open.map(g=>`${g.name} ${g.state}`).join(', ')}.`:null;}
 const missing=REVIEW_AREAS.filter(([id])=>!areas.some(a=>a.area===id)).map(a=>a[1]),failed=areas.filter(a=>a.verdict==='fail').map(a=>REVIEW_AREAS.find(x=>x[0]===a.area)?.[1]||a.area);
 if(failed.length)return `Not approved: ${failed.join(', ')} failed.`;
 if(missing.length)return `Not approved: the review gave no verdict on ${missing.join(', ')}.`;
 return null;
}
const ADVISOR_STATES=['addressed','open','stale','not-run','not-applicable'],ADVISOR_ITEM=['addressed','open','not-applicable'],SEVERITY=['blocker','warning','suggestion'];
const E2E_STATES=['passed','failed','pending','not-run','none-recommended','not-applicable'],E2E_ITEM=['passed','failed','pending','not-run','env-blocked','not-applicable'],BY=['advisor','skill','reviewer'];
const sha=v=>/^[0-9a-f]{7,40}$/i.test(String(v||''))?String(v).toLowerCase():null;
const line=(v,n)=>plainDashes(String(v||'')).slice(0,n);
/* The maintainer's readiness question: is every Advisor item addressed, and did each recommended E2E test pass on this head.
   A result for another head cannot answer it, so it reads as not run. */
export function normalizeReadiness(r,head){
 if(!r||typeof r!=='object')return null;
 const a=r.advisor,e=r.e2e,out={};
 if(a&&ADVISOR_STATES.includes(a.state)){
  const items=(Array.isArray(a.items)?a.items:[]).filter(i=>i&&String(i.title||'').trim()&&ADVISOR_ITEM.includes(i.state)).slice(0,30).map(i=>({title:line(i.title,200),severity:SEVERITY.includes(i.severity)?i.severity:'suggestion',state:i.state,evidence:line(i.evidence,300)}));
  const evaluated=sha(a.head),state=evaluated&&head&&!head.startsWith(evaluated)&&!evaluated.startsWith(head)?'stale':a.state==='addressed'&&items.some(i=>i.state==='open')?'open':a.state;
  out.advisor={state,...(evaluated?{head:evaluated}:{}),items};
 }
 if(e&&E2E_STATES.includes(e.state)){
  const items=(Array.isArray(e.items)?e.items:[]).filter(i=>i&&String(i.name||'').trim()&&E2E_ITEM.includes(i.state)).slice(0,20).map(i=>{const ran=sha(i.head),other=ran&&head&&!head.startsWith(ran)&&!ran.startsWith(head);return {name:line(i.name,160),recommendedBy:BY.includes(i.recommendedBy)?i.recommendedBy:'advisor',applies:i.applies!==false,state:other&&['passed','failed'].includes(i.state)?'not-run':i.state,...(ran?{head:ran}:{}),evidence:line(other?`Last result is for ${ran.slice(0,7)}, not this head. ${i.evidence||''}`:i.evidence,300)};});
  const live=items.filter(i=>i.applies&&i.state!=='not-applicable');
  const state=!live.length?(e.state==='passed'?'none-recommended':e.state):live.some(i=>i.state==='failed')?'failed':live.some(i=>i.state==='pending')?'pending':live.some(i=>['not-run','env-blocked'].includes(i.state))?'not-run':'passed';
  out.e2e={state,items};
 }
 return out.advisor||out.e2e?out:null;
}
// "Would you, as this repository's maintainer, merge it?" A no holds an approval; a yes never lifts another hold.
export function normalizeMaintainer(m){
 if(!m||typeof m!=='object'||!['yes','no'].includes(m.merge))return null;
 return {merge:m.merge,reason:line(m.reason,300)};
}
function holdOf(out){
 const against=contradictions(out,{event:'APPROVE'}).find(c=>c.blocks.includes('APPROVE'));
 const wouldNot=out.maintainer?.merge==='no'&&`Not approved: as the maintainer, the review would not merge it${out.maintainer.reason?`: ${out.maintainer.reason.charAt(0).toLowerCase()+out.maintainer.reason.slice(1).replace(/\.$/,'')}`:''}.`;
 return approvalHeld(out.areas||[],out.policy||null)||(against&&`Not approved: ${against.text}`)||wouldNot||null;
}
// A held approval must not post an approving first line; the verdict line says why it is held instead.
const APPROVING=/^\s*(?:\*\*)?(?:lgtm|looks good|code looks good|approved?|ship it)\b/i;
export function heldComment(comment,held){
 const lines=String(comment||'').split('\n'),i=lines.findIndex(l=>l.trim());
 if(i<0||!APPROVING.test(lines[i]))return comment;
 const why=String(held).replace(/^Not approved:\s*/,'').replace(/^Approving while\s+/,'');
 lines[i]=`Not approved yet: ${why.charAt(0).toLowerCase()+why.slice(1)}`;
 return lines.join('\n');
}
function hold(out,held){return {...out,recommendation:'comment',held,approvedComment:out.comment,comment:heldComment(out.comment,held)};}
/* Saved reviews were held under the rules of their day. An unposted one is rechecked against today's rules, so a hold
   that a fixed rule no longer makes is lifted and a real one keeps its comment consistent. */
export function recheckHeld(x){
 if(!x?.held||x.posted||x.reviewUrl)return x;
 const asked={...x,recommendation:'approve',comment:x.approvedComment??x.comment};delete asked.held;delete asked.approvedComment;
 const held=holdOf(asked);
 return held?hold(asked,held):asked;
}
export function parseReviews(text,repo){
 const blocks=[...String(text).matchAll(/```warpspeed-reviews\s*\n([\s\S]*?)```/g)];
 if(!blocks.length)return null;
 const data=JSON.parse(blocks.at(-1)[1]);
 if(!Array.isArray(data.reviews)||data.reviews.length>20)throw Error('Invalid review results.');
 const seen=new Set(),privateReview=manualGitHubMessages(repo);
 return {error:data.error?String(data.error).slice(0,600):null,summary:String(data.summary||'').slice(0,800),reviews:data.reviews.map(r=>{
  const u=new URL(r.url),parts=u.pathname.split('/');
  if(u.origin!=='https://github.com'||`${parts[1]}/${parts[2]}`.toLowerCase()!==repo.toLowerCase()||parts[3]!=='pull'||!/^\d+$/.test(parts[4])||parts.length!==5||seen.has(u.href))throw Error('Invalid reviewed PR URL.');
  seen.add(u.href);
  if(!VERDICTS.includes(r.verdict))throw Error('Invalid review verdict.');
  let reviewUrl=null;
  try{const v=new URL(r.reviewUrl);if(v.origin==='https://github.com'&&v.pathname.startsWith(`/${parts[1]}/${parts[2]}/pull/${parts[4]}`))reviewUrl=v.href;}catch{}
  const head=/^[0-9a-f]{7,40}$/i.test(String(r.head||''))?String(r.head).toLowerCase():null;
  const skills=Array.isArray(r.skills)?[...new Set(r.skills.map(s=>String(s).trim()).filter(s=>/^[\w.@/:-]{1,80}$/.test(s)))].slice(0,12):[];
  const gates=normalizeGates(r.gates,head),checks=normalizeChecks(r.checks,head),findings=normalizeFindings(r.findings);
  const steps=(Array.isArray(r.proof?.steps)?r.proof.steps:[]).filter(s=>s&&PROOF_STEP_IDS.includes(s.step)&&STEP_STATES.includes(s.state)).slice(0,12).map(s=>({step:s.step,state:s.state,detail:String(s.detail||'').slice(0,300)}));
  const proof=r.proof&&PROOF_KINDS.includes(r.proof.kind)&&PROOF_STATES.includes(r.proof.state)?{kind:r.proof.kind,state:r.proof.state,detail:String(r.proof.detail||'').slice(0,400),...(steps.length?{steps}:{})}:null;
  const areas=areasOf(r.areas),asked=RECOMMENDATIONS.includes(r.recommendation)?r.recommendation:derived(r.verdict);
  const merge=normalizeMerge(r.merge);if(merge)merge.detail=plainDashes(merge.detail);
  const readiness=normalizeReadiness(r.readiness,head);
  const maintainer=normalizeMaintainer(r.maintainer);
  const policy=normalizePolicy(r.policy),inline=normalizeInline(r.inline).map(c=>({...c,body:plainDashes(c.body)}));
  const out={url:u.href,number:Number(parts[4]),head,recommendation:asked,verdict:r.verdict,summary:plainDashes(r.summary).slice(0,1200),comment:plainDashes(r.comment).slice(0,8000),reviewUrl,skills,gates,proof,areas,...(checks.length?{checks}:{}),...(findings.length?{findings}:{}),...(merge?{merge}:{}),...(policy?{policy}:{}),...(readiness?{readiness}:{}),...(maintainer?{maintainer}:{}),...(inline.length?{inline}:{}),...(r.outsideArea===true?{outsideArea:true}:{})};
  if(privateReview){
   out.comment='';out.reviewUrl=null;delete out.inline;
   if(['approved','commented','changes-requested'].includes(out.verdict))out.verdict='ready-not-posted';
  }
  // An approval the evidence contradicts is held as a comment, with the contradiction as the reason.
  const held=asked==='approve'?holdOf(out):null;
  // A draft gets every unverified item from the stations; a comment the agent already posted stays as GitHub has it.
  const posted=reviewUrl||['approved','commented','changes-requested'].includes(r.verdict);
  const nv=posted?{added:0}:withNotVerified(out.comment,out);if(nv.added){out.comment=nv.comment;out.notVerifiedAdded=nv.added;}
  return held?hold(out,held):out;
 })};
}
