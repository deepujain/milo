// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {stateDir} from './state-dir.js';
const defaultDir=join(stateDir(fileURLToPath(new URL('..',import.meta.url))),'repair-receipts');
export const feedbackDigest=item=>createHash('sha256').update(JSON.stringify([item.id,item.body||'',item.updated_at||item.submitted_at||item.created_at,item.state||''])).digest('hex');
export function assessRepair(pr,reviews,comments,receipt){
 const author=pr.author?.login;
 if(!author)return {state:'unknown'};
 const feedback=[...reviews.filter(r=>r.user?.login!==author&&r.state!=='PENDING'),...comments.filter(c=>c.user?.login!==author)];
 if(!receipt||receipt.head!==pr.headRefOid||receipt.repo.toLowerCase()!==pr.repo.toLowerCase()||receipt.number!==pr.number||receipt.allFindingsAddressed!==true||!receipt.proof?.length)return {state:'unknown'};
 const covered=new Map(receipt.feedback.map(f=>[f.id,f.digest]));
 // New or edited reviewer feedback invalidates the repair assessment, including
 // review-body findings which have no inline thread.
 if(feedback.some(f=>covered.get(f.id)!==feedbackDigest(f)))return {state:'new-feedback'};
 if(receipt.feedback.some(f=>!feedback.some(l=>l.id===f.id)))return {state:'unknown'};
 if(!receipt.replies?.length||receipt.replies.some(r=>{
  const live=comments.find(c=>c.id===r.id),parent=comments.find(c=>c.id===r.parent);
  return !live||!parent||live.user?.login!==author||live.in_reply_to_id!==parent.id||feedbackDigest(live)!==r.digest||live.created_at<parent.created_at;
 }))return {state:'unknown'};
 const latestReview=reviews.filter(r=>r.state==='CHANGES_REQUESTED').sort((a,b)=>b.submitted_at.localeCompare(a.submitted_at))[0];
 if(!latestReview||receipt.replies.some(r=>comments.find(c=>c.id===r.id).created_at<latestReview.submitted_at))return {state:'unknown'};
 return {state:'addressed',head:receipt.head,verifiedAt:receipt.verifiedAt};
}
export async function fetchReviewEvidence(pr,gh,receiptDir=process.env.WARPSPEED_DATA_DIR?join(process.env.WARPSPEED_DATA_DIR,'repair-receipts'):defaultDir){
 if(pr.reviewDecision!=='CHANGES_REQUESTED')return null;
 try{
  const [reviews,comments]=await Promise.all(['reviews','comments'].map(kind=>gh(['api',`repos/${pr.repo}/pulls/${pr.number}/${kind}?per_page=100`,'--paginate','--slurp']).then(s=>JSON.parse(s).flat())));
  let receipt;try{receipt=JSON.parse(await readFile(join(receiptDir,`${pr.repo.replace(/[^a-z0-9-]/gi,'_').toLowerCase()}-${pr.number}.json`),'utf8'));}catch{}
  return {...assessRepair(pr,reviews,comments,receipt),head:pr.headRefOid,observedAt:new Date().toISOString()};
 }catch{return {state:'unknown',head:pr.headRefOid,error:true};}
}
