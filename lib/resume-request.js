// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Recovery timers can overlap while admission awaits storage. A second attempt
// must not reserve and then release the first attempt's same run ID.
export function createContinuationStarts(start){
 const pending=new Set();
 return async(data,...args)=>{
  const key=data.continueGoal||data.continueTest||data.resumeRunId;
  if(key&&pending.has(key))throw Object.assign(new Error('This run is already resuming. Warp Speed carries it on automatically.'),{busy:true});
  if(key)pending.add(key);
  try{return await start(data,...args);}finally{if(key)pending.delete(key);}
 };
}

// The PR description and commit message the user handed over bind every later
// resume of that run, including the ones Warp Speed starts after a restart.
export function savedHandover(run){
 const out={};
 if(run?.userPRBody)out.prBody=run.userPRBody;
 if(run?.userCommitMessage){
  out.commitMessage=run.userCommitMessage;
  for(const k of ['commitIssueUrl','commitPath','commitOverride'])if(run[k])out[k]=run[k];
 }
 return out;
}

// A browser may lose the accepted response while the dev server reloads. Reuse
// the saved run, and coalesce concurrent copies before admission can spawn work.
export function createResumeRequests({runs,projects,start}){
 const pending=new Map();
 return async data=>{
  const key=data.resumeRequestId;
  if(key===undefined)return start(data);
  if(typeof key!=='string'||!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(key)||data.command!=='launch'||data.resumeConversation!==true)throw new Error('Invalid Resume request.');
  const previous=runs().find(r=>r.id===data.resumeRunId),project=projects().find(p=>p.id===data.target);
  if(!previous||previous.issueTask!=='implement'||previous.scope?.length!==1||previous.scope[0]!==project?.repo)throw new Error('Choose a contribution run in this project.');
  const matches=entry=>entry.resumeRunId===previous.id&&entry.target===project.id;
  const saved=runs().find(r=>r.resumeRequestId===key);
  if(saved){if(saved.resumeRunId!==previous.id||saved.resumeRequestTarget!==project.id||saved.scope?.[0]!==project.repo)throw new Error('This Resume request belongs to different saved work.');return saved;}
  const active=pending.get(key);
  if(active){if(!matches(active))throw new Error('This Resume request belongs to different saved work.');return active.promise;}
  const promise=Promise.resolve().then(()=>start(data));
  pending.set(key,{resumeRunId:previous.id,target:project.id,promise});
  try{return await promise;}finally{pending.delete(key);}
 };
}

// A thread belongs to one provider. Rebind only after admission, so a busy
// worker pool or unavailable disk cannot erase the saved conversation.
export function bindContinuation(run,worker){
 if(run.agent!==worker.agent){
  delete run.threadId;
  delete run.conversationFrom;
  delete run.stageManifest;
  delete run.remote;
  delete run.report;
  delete run.trial;
  run.guidanceStage='review';
 }
 if(run.agent!==worker.agent||run.model!==worker.model)delete run.agentModel;
 Object.assign(run,{agent:worker.agent,model:worker.model,effort:worker.effort,diagnostics:''});
}
