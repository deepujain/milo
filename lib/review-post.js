// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Posting a review as the user. Comment, request changes and approve are separate GitHub operations: an unapproved PR is
   not a changes-requested one. Before posting, Warp Speed rereads the PR head and its CI, refuses a stale head, and stops on
   contradictions between the review's evidence and what is about to be posted until the user has looked at them. After
   posting it reads the review back to confirm GitHub recorded the state that was asked for. */
import {contradictions,inlineText,placeInline,unplacedText} from '../public/review-evidence.js';
import {plainDashes,rjCoverage} from '../public/review-journey.js';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {stateDir} from './state-dir.js';
import {githubCommentProblem,manualGitHubMessages} from './policy.js';
import {randomUUID} from 'node:crypto';

export const REVIEW_EVENTS=['APPROVE','COMMENT','REQUEST_CHANGES'];
const STATE_OF={APPROVE:'APPROVED',COMMENT:'COMMENTED',REQUEST_CHANGES:'CHANGES_REQUESTED'};
const DID={APPROVE:'Approved',COMMENT:'Commented on',REQUEST_CHANGES:'Requested changes on'};
export class PostError extends Error{constructor(status,message,extra={}){super(message);this.status=status;Object.assign(this,extra);}}

const BAD=new Set(['FAILURE','ERROR','TIMED_OUT','CANCELLED','STARTUP_FAILURE','ACTION_REQUIRED']);
const RUNNING=new Set(['QUEUED','IN_PROGRESS','PENDING','EXPECTED','WAITING','REQUESTED']);
// The CI picture now, from the newest run of each check: failing, running or green.
export function liveCi(rollup){
 const latest=new Map();
 for(const c of rollup||[]){const k=c.name||c.context||'';const prev=latest.get(k);if(!prev||String(c.completedAt||c.startedAt||'')>=String(prev.completedAt||prev.startedAt||''))latest.set(k,c);}
 const failing=[],running=[];
 for(const [k,c] of latest){const s=String(c.conclusion||c.state||c.status||'').toUpperCase();if(BAD.has(s))failing.push(k);else if(RUNNING.has(s)||s==='')running.push(k);}
 return {state:failing.length?'failed':running.length?'pending':'passed',failing,running};
}
const ciGate=r=>(r.gates||[]).find(g=>/^ci\b|required checks/i.test(g.name));

/* What changed in the gates since the review: CI that was red and is now green, or the reverse. The review's conclusions
   about CI no longer hold, so posting them needs the user's say-so. */
export function gateDrift(review,live){
 const g=ciGate(review);if(!g)return null;
 if(g.state==='failed'&&live.state==='passed')return 'CI was failing when the agent reviewed and is green now.';
 if(g.state==='passed'&&live.state==='failed')return `CI was green when the agent reviewed and now fails: ${live.failing.slice(0,4).join(', ')}.`;
 return null;
}

/* The inline comments to post: the review's own, with the user's edits by index and only those the user kept. */
export function chosenInline(review,edits){
 const own=review.inline||[];if(!Array.isArray(edits))return own;
 return edits.filter(e=>e&&e.include!==false&&Number.isInteger(e.index)&&own[e.index]).map(e=>({...own[e.index],...(typeof e.body==='string'?{body:plainDashes(e.body).trim().slice(0,2000)}:{})})).filter(c=>c.body);
}
const PATCHES=(gh,repo,n)=>gh(['api','--paginate',`repos/${repo}/pulls/${n}/files?per_page=100`,'--jq','.[]|{filename,patch}']).then(out=>String(out).split('\n').filter(Boolean).map(l=>JSON.parse(l)));

// post runs the one write, without retries, so a timeout can never submit the review twice.
export async function postReview({run,review,event,body,inline,acknowledged=false,gh,post=gh,identity,localReference=()=>null,patches=PATCHES,outbox=join(stateDir(process.cwd()),'review-outbox')}){
 const repo=run.scope[0],n=review.number;
 if(manualGitHubMessages(repo))throw new PostError(403,githubCommentProblem(repo,'review'));
 if(!REVIEW_EVENTS.includes(event))throw new PostError(400,'Choose Post comment, Request changes or Approve.');
 if(review.posted)throw new PostError(409,`Already posted on GitHub ${review.posted.at}.`);
 const text=typeof body==='string'?plainDashes(body).trim():'';
 if(!text||text.length>8000)throw new PostError(400,'Write a review comment of up to 8000 characters.');
 const items=chosenInline(review,inline),all=[text,...items.map(c=>`${c.path}:${c.line} ${inlineText(c)}`)].join('\n\n');
 const local=localReference(all);if(local)throw new PostError(400,`The review mentions a path on this machine ("${local}"). Remove it, then post.`);
 const policy=githubCommentProblem(repo,all);if(policy)throw new PostError(400,policy);
 const live=JSON.parse(await gh(['pr','view',String(n),'-R',repo,'--json','headRefOid,state,author,statusCheckRollup']));
 if(String(live.state).toUpperCase()!=='OPEN')throw new PostError(409,`#${n} is no longer open.`);
 const own=String(live.author?.login||'').toLowerCase()===String(await identity()).toLowerCase();
 if(own&&event!=='COMMENT')throw new PostError(403,'This is your own PR. GitHub only lets you comment on your own PR.');
 const reviewed=review.head||(String(run.output||'').includes(live.headRefOid.slice(0,9))?live.headRefOid:null);
 if(!reviewed||!live.headRefOid.startsWith(reviewed))throw new PostError(409,`#${n} changed since this review${reviewed?` (reviewed ${reviewed.slice(0,7)}, now ${live.headRefOid.slice(0,7)})`:''}. Review it again before posting; the earlier conclusions are about a different commit.`);
 const found=[...contradictions(review,{event,comment:all}).filter(c=>c.blocks.includes(event)).map(c=>c.text)];
 const drift=gateDrift(review,liveCi(live.statusCheckRollup));if(drift)found.push(drift);
 // The comment is the author's agent's input for the next round: anything it leaves out, that agent never sees.
 for(const c of rjCoverage(review,all).filter(c=>!c.covered))found.push(`The comment leaves out ${c.station}: ${c.name}.`);
 if(found.length&&!acknowledged)throw new PostError(409,`Check before posting: ${found.join(' ')}`,{contradictions:found});
 // GitHub rejects the whole review if one comment is off the diff, so place them first and fold the rest into the body.
 let placed=[],unplaced=items;
 if(items.length){try{({placed,unplaced}=placeInline(items,await patches(gh,repo,n)));}catch{}}
 const final=unplaced.length?`${text}\n\n${unplacedText(unplaced)}`:text;
 if(final.length>65000)throw new PostError(400,'The review is too long for GitHub. Shorten the comment or the inline comments.');
 const path=`repos/${repo}/pulls/${n}/reviews`;
 // With line comments the review goes as one JSON payload, the shape GitHub documents, written next to Warp Speed's state and removed after.
 const comments=placed.map(c=>({path:c.path,line:c.line,side:'RIGHT',...(c.startLine?{start_line:c.startLine,start_side:'RIGHT'}:{}),body:inlineText(c)}));
 const file=comments.length?join(outbox,`review-${randomUUID()}.json`):null;
 if(file){await mkdir(outbox,{recursive:true});await writeFile(file,JSON.stringify({event,body:final,commit_id:live.headRefOid,comments}),{mode:0o600});}
 const args=file?['api','-X','POST',path,'--input',file]:['api','-X','POST',path,'-f',`event=${event}`,'-f',`body=${final}`,'-f',`commit_id=${live.headRefOid}`];
 let created;
 try{created=JSON.parse(await post([...args,'--jq','{id:.id,url:.html_url,state:.state}']));}
 catch(e){throw new PostError(502,`GitHub did not accept the review. ${String(e.stderr||e.message||'').split('\n')[0]}`);}
 finally{if(file)await rm(file,{force:true}).catch(()=>{});}
 // Read it back: GitHub records what it accepted, which is the only proof the PR shows this decision.
 let check=created;
 try{if(created?.id)check=JSON.parse(await gh(['api',`repos/${repo}/pulls/${n}/reviews/${created.id}`,'--jq','{id:.id,url:.html_url,state:.state}']));}catch{}
 const url=/^https:\/\/github\.com\//.test(check?.url||'')?check.url:review.url;
 const verified=check?.state===STATE_OF[event];
 return {body:final,inline:placed,posted:{event,url,at:new Date().toISOString(),head:live.headRefOid,state:check?.state||null,verified,...(placed.length?{inline:placed.length}:{}),...(unplaced.length?{inlineInBody:unplaced.length}:{}),...(found.length?{acknowledged:found}:{})},
  message:`${DID[event]} #${n} in ${repo}${placed.length?` with ${placed.length} inline comment${placed.length===1?'':'s'}`:''}.${verified?'':` GitHub reports the review as ${check?.state||'unknown'}, not ${STATE_OF[event]}.`}`};
}
