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
   core area and no failing area; otherwise Pulsar holds it as a comment. */
function approvalHeld(areas,policy){
 if(policy){const open=policyOpen({policy});return open.length?`Not approved: the approval rule shows ${open.map(g=>`${g.name} ${g.state}`).join(', ')}.`:null;}
 const missing=REVIEW_AREAS.filter(([id])=>!areas.some(a=>a.area===id)).map(a=>a[1]),failed=areas.filter(a=>a.verdict==='fail').map(a=>REVIEW_AREAS.find(x=>x[0]===a.area)?.[1]||a.area);
 if(failed.length)return `Not approved: ${failed.join(', ')} failed.`;
 if(missing.length)return `Not approved: the review gave no verdict on ${missing.join(', ')}.`;
 return null;
}
export function parseReviews(text,repo){
 const blocks=[...String(text).matchAll(/```pulsar-reviews\s*\n([\s\S]*?)```/g)];
 if(!blocks.length)return null;
 const data=JSON.parse(blocks.at(-1)[1]);
 if(!Array.isArray(data.reviews)||data.reviews.length>20)throw Error('Invalid review results.');
 const seen=new Set();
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
  const policy=normalizePolicy(r.policy),inline=normalizeInline(r.inline).map(c=>({...c,body:plainDashes(c.body)}));
  const out={url:u.href,number:Number(parts[4]),head,recommendation:asked,verdict:r.verdict,summary:plainDashes(r.summary).slice(0,1200),comment:plainDashes(r.comment).slice(0,8000),reviewUrl,skills,gates,proof,areas,...(checks.length?{checks}:{}),...(findings.length?{findings}:{}),...(merge?{merge}:{}),...(policy?{policy}:{}),...(inline.length?{inline}:{}),...(r.outsideArea===true?{outsideArea:true}:{})};
  // An approval the evidence contradicts is held as a comment, with the contradiction as the reason.
  const against=asked==='approve'?contradictions(out,{event:'APPROVE'}).find(c=>c.blocks.includes('APPROVE')):null;
  const held=asked==='approve'?approvalHeld(areas,policy)||(against&&`Not approved: ${against.text}`):null;
  // A draft gets every unverified item from the stations; a comment the agent already posted stays as GitHub has it.
  const posted=reviewUrl||['approved','commented','changes-requested'].includes(r.verdict);
  const nv=posted?{added:0}:withNotVerified(out.comment,out);if(nv.added){out.comment=nv.comment;out.notVerifiedAdded=nv.added;}
  return held?{...out,recommendation:'comment',held}:out;
 })};
}
