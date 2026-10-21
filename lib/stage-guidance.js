import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

const stages={
 review:['library/skills/pr-review/SKILL.md'],
 repair:['library/references/execution-guardrails.md'],
 checks:['library/references/contribution-quality.md'],
 delivery:['library/references/pr-lifecycle.md'],
};

// Contents travel with the saved conversation. Hashes decide what needs refreshing;
// a restart or a failed turn cannot make a scheduled read count as loaded policy.
export async function stageGuidance({root,scope=[],dirs=[],stage='review',previous,read=path=>readFile(path,'utf8')}){
 if(!stages[stage])stage='review';
 const paths=new Set([
  ...['SKILL.md','library/references/commands.md',...stages[stage]].map(p=>join(root,p)),
  ...scope.map(p=>p.adapter).filter(Boolean).map(p=>p.startsWith('/')?p:join(root,p)),
  ...dirs.map(d=>join(d,'AGENTS.md')),
  ...Object.keys(previous?.files||{}),
 ]);
 const files={},updates=[];
 for(const path of paths){
  let text;
  try{text=await read(path);}catch(e){if(e.code!=='ENOENT')throw e;text=null;}
  const hash=text===null?null:createHash('sha256').update(text).digest('hex');
  files[path]=hash;
  if(previous?.version!==1||previous.files?.[path]!==hash){
   updates.push(text===null?`Policy unavailable or removed: ${path}. Verify the applicable policy before acting.`:`--- ${path} (sha256 ${hash}) ---\n${text}\n--- end ${path} ---`);
  }
 }
 const manifest={version:1,stage,files};
 return {manifest,prompt:`STAGE GUIDANCE v1 (${stage}). The attached policy is part of this saved conversation. Apply only the current stage and follow linked guidance when its condition applies. Reuse unchanged guidance; load another stage's owner only when entering that stage.\n${updates.length?updates.join('\n'):'No policy changed since the attached manifest.'}\nStage manifest: ${JSON.stringify(manifest)}`};
}
