// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {createHash} from 'node:crypto';

const normalize=s=>String(s||'').replace(/\r\n/g,'\n').trim();
const same=(a,b)=>normalize(a)===normalize(b);
const image=/<img\b[^>]*?\bsrc=["'](https:\/\/(?:github\.com\/user-attachments\/|[\w.-]*githubusercontent\.com\/)[^"']+)["'][^>]*>|!\[[^\]\n]*\]\((https:\/\/(?:github\.com\/user-attachments\/|[\w.-]*githubusercontent\.com\/)[^\s)]+)\)/gi;
const images=s=>new Map([...s.matchAll(image)].map(m=>[m[1]||m[2],m[0]]));
const textHash=s=>createHash('sha256').update(reportText(s)).digest('hex');
const previousShots=/<details>\s*<summary>Earlier (?:test images|[^<]*comparison)[^<]*<\/summary>[\s\S]*?<\/details>/i;
const reportText=body=>normalize(body.replace(previousShots,'').replace(image,''));
const currentImages=body=>images(body.replace(previousShots,''));

// Never select a report by the mere presence of a picture. An unrelated
// screenshot, diagnostic or review belongs to the contributor.
function testComment(pr,comments,text){
 const urls=new Set([pr.testingPosted?.url,...Object.entries(pr.asks||{}).filter(([k])=>k.startsWith('testing:')).map(([,a])=>a.url)].filter(Boolean));
 const saved=comments.find(c=>c.html_url===pr.testingPosted?.url)||comments.findLast(c=>urls.has(c.html_url));
 if(saved)return saved;
 const matches=comments.filter(c=>same(c.body,text)||same(reportText(c.body),text)||/^Before \(base of this PR\):/mi.test(c.body)&&/^After \(this PR\):/mi.test(c.body));
 if(matches.length>1)throw Error('Several possible testing comments. No comment changed.');
 return matches[0];
}

export function testingBody(text,prior,receipt,head=receipt?.head){
 if(!prior)return text;
 const old=normalize(prior.body);
 if(same(old,text)||(!receipt?.head||receipt.head===head)&&same(old.replace(previousShots,'').replace(image,''),text))return old;
 if(receipt?.url===prior.html_url&&receipt.textHash&&textHash(old)!==receipt.textHash&&!same(reportText(old),text))
  throw Error('The testing comment was edited on GitHub. Preserving the contributor’s changes.');
 // Keep uploaded images even when the next test has no new hosted image.
 // Clearly separate earlier observations from the current result.
 const urls=images(text),kept=[];
 for(const [url,markup] of images(old))if(!urls.has(url))kept.push(markup);
 if(!kept.length)return text;
 const label=receipt?.head&&/^[0-9a-f]{40}$/i.test(receipt.head)&&!previousShots.test(old)?' from '+receipt.head.slice(0,7):'';
 return text+'\n\n<details>\n<summary>Earlier test images'+label+'</summary>\n\n'+kept.join('\n\n')+'\n\n</details>';
}

const pending=new Set();
export async function publishTestingComment({pr,head,text,me,gh,allowed,imageForReport,runId}){
 const key=pr.repo.toLowerCase()+'#'+pr.number;
 if(pending.has(key))throw Error('Testing comment already in progress.');
 pending.add(key);
 try{
  const path='repos/'+pr.repo,login=me.toLowerCase();
  const own=c=>c.user?.login?.toLowerCase()===login&&c.html_url===pr.url+'#issuecomment-'+c.id;
  const find=async()=>{
   const list=JSON.parse(await gh(['api',path+'/issues/'+pr.number+'/comments?per_page=100','--paginate','--slurp'])).flat();
   return testComment(pr,list.filter(own),text);
  };
  const prior=await find();
  const receipt=pr.testingPosted;
  let body;
  const target=prior?path+'/issues/comments/'+prior.id:path+'/issues/'+pr.number+'/comments';
  const checkLive=async()=>{
   const live=JSON.parse(await gh(['pr','view',String(pr.number),'-R',pr.repo,'--json','state,isDraft,headRefOid,author']));
   if(live.state!=='OPEN'||(live.isDraft&&!(pr.isDraft&&runId&&imageForReport))||live.headRefOid!==head||live.author?.login?.toLowerCase()!==login)
    throw Error('The open PR, author or tested commit changed.');
  };
  await checkLive();
  let imageStatus;
  if(imageForReport){
   if(!allowed())throw Error('Testing publication is paused.');
   const old=prior?.body||'',urls=currentImages(old);
   const matches=same(reportText(old),text);
   const sameRun=(!receipt?.head||receipt.head===head)&&(!receipt?.runId||receipt.runId===runId);
   // Adopt a contributor's existing attachment. Never add a second copy.
   const tracked=receipt?.head===head&&receipt.url===prior?.html_url;
   if((matches||tracked)&&sameRun&&urls.size){
    const seen=new Set();
    body=!matches?old:old.replace(image,(markup,html,md)=>{
     const url=html||md;
     if(seen.has(url))return '';
     seen.add(url);return markup;
    }).trim();
    imageStatus='attached';
   }else{
    body=testingBody(text,prior,receipt,head);
    if(prior&&!matches&&tracked&&!receipt.textHash)
     throw Error('The testing comment was edited on GitHub. Preserving the contributor’s changes.');
    const url=await imageForReport();
    if(url){
     body=text+'\n\n![Before and after testing for PR #'+pr.number+' at '+head.slice(0,8)+']('+url+')';
     imageStatus='attached';
     await checkLive();
    }else imageStatus='private';
   }
  }else body=testingBody(text,prior,receipt,head);
  let saved=prior;
  const changed=!prior||!same(body,prior.body);
  if(!prior&&imageForReport&&await find())throw Error('A testing comment appeared during publication.');
  if(changed&&prior){
   const current=JSON.parse(await gh(['api',target]));
   if(!own(current)||current.id!==prior.id||current.body!==prior.body)throw Error('The testing comment changed during publication.');
  }
  if(!allowed()||pr.headRefOid!==head||pr.state!=='OPEN')throw Error('Testing publication is paused or the tested commit changed.');
  if(changed){
   // Never fall back from a failed PATCH to POST. A retry reads the live
   // thread again, including any write whose response was lost.
   saved=JSON.parse(await gh(['api','-X',prior?'PATCH':'POST',target,'-f','body='+body]));
  }
  if(!own(saved)||!same(saved.body,body)||prior&&saved.id!==prior.id)throw Error('GitHub did not confirm the testing comment.');
  const at=saved.updated_at||new Date().toISOString(),url=saved.html_url;
  const comment={author:{login:me},url,body:saved.body,createdAt:saved.created_at||at,updatedAt:at};
  const cached=pr.comments?.find(c=>c.url===url);
  if(cached)Object.assign(cached,comment);
  else (pr.comments??=[]).push(comment);
  // Keep the report fingerprint separate from any manual edits we adopted.
  pr.testingPosted={head,at,url,textHash:textHash(text),runId,imageStatus};
  return {url,at,changed,edited:!!prior};
 }finally{pending.delete(key);}
}
