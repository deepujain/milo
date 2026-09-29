export function journeySteps(run){
 const steps=[['prepare','Prepare'],['review','Review'],['repair','Repair'],['checks','Checks']];
 if(['autopilot','chain'].includes(run.action))steps.push(['delivery','Delivery']);
 steps.push(['result','Result']);
 const events=run.progress||[];
 const current=run.status==='running'?(events.at(-1)?.stage||(run.agentStartedAt?'review':'prepare')):'result';
 return steps.map(([id,label])=>({id,label,state:id===current?(run.status==='running'?'active':run.status==='completed'?'finished':run.status==='failed'?'failed':'stopped'):events.some(e=>e.stage===id)?'visited':'waiting',logs:events.filter(e=>e.stage===id)}));
}
export function addProgress(run,stage,text){
 run.progress||=[];
 run.progress.push({stage,text:String(text).slice(-12000),at:new Date().toISOString()});
 if(run.progress.length>250)run.progress.splice(0,run.progress.length-250);
}
export function agentProgress(run,text){
 let stage=run.progress?.at(-1)?.stage||'review';
 if(stage==='prepare')stage='review';
 // Explicit agent stage announcements, not keyword guesses from arbitrary tool output.
 const valid=new Set(['review','repair','checks',...(['autopilot','chain'].includes(run.action)?['delivery']:[])]);
 const parts=String(text).split(/(\[PULSAR_STAGE:(?:review|repair|checks|delivery)\])/g);
 for(const part of parts){const marker=/^\[PULSAR_STAGE:(\w+)\]$/.exec(part);if(marker){if(valid.has(marker[1]))stage=marker[1];}else if(part.trim())addProgress(run,stage,part.trim());}
}

// Shared batch narration is deliberately excluded from individual PR activity.
export function prRunActivity(run,pr){
 const ids=run.prIds||[];
 const urls=[...String(run.command||'').matchAll(/https:\/\/github\.com\/[^\s/]+\/[^\s/]+\/pull\/\d+/g)].map(m=>m[0]);
 const belongs=run.prId===pr.id||ids.includes(pr.id)||urls.includes(pr.url);
 if(!belongs)return null;
 const single=run.prId===pr.id||(ids.length===1&&urls.length<=1)||(!ids.length&&urls.length===1);
 const entries=run.progress?.length?run.progress:[{text:run.output||'',at:run.lastActivityAt||run.startedAt}];
 const logs=[];
 for(const entry of entries){
  if(single){if(entry.text)logs.push(entry);continue;}
  for(const paragraph of String(entry.text||'').split(/\n\s*\n/)){
   const refs=[...paragraph.matchAll(/(?:#|\/pull\/|\[PULSAR_PR:)(\d+)\b/g)].map(m=>Number(m[1]));
   if(refs.length&&refs.every(n=>n===pr.number))logs.push({...entry,text:paragraph});
  }
 }
 return {run,logs,single};
}
