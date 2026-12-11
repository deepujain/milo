// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

/* Standing instructions sent with a run's prompt. Only Review takes a set: its procedure, evidence bar and formats. Read on
   every call so edits to the library apply to the next run. */
const dir=fileURLToPath(new URL('../library/standing-instructions/',import.meta.url));
export const STANDING=[
 {id:'nemoclaw-pr-review',label:'NemoClaw PR review',file:'nemoclaw-pr-review.md',repos:['nvidia/nemoclaw'],commands:['review']},
];
export const STANDING_ACTIONS=[...new Set(STANDING.flatMap(s=>s.commands))];
const fits=(s,repo,command)=>(!s.repos||s.repos.includes(String(repo||'').toLowerCase()))&&(!command||s.commands.includes(command));
export function standingFor(repo,command){return STANDING.filter(s=>fits(s,repo,command));}
export function defaultStanding(repo,command){return standingFor(repo,command)[0]?.id||'';}
export function standingText(id){
 const s=STANDING.find(x=>x.id===id);
 return s?[s.file,...(s.with||[])].map(f=>readFileSync(dir+f,'utf8').trim()).join('\n\n'):'';
}
export function standingCatalog(){return STANDING.map(s=>({id:s.id,label:s.label,repos:s.repos,commands:s.commands,text:standingText(s.id).replaceAll('{target}','the selected PR')}));}
// "none" turns standing instructions off; anything missing falls back to the project's default.
export function resolveStanding(value,repo,command){
 if(!STANDING_ACTIONS.includes(command))return null;
 if(value==='none')return null;
 const id=value==null||value===''?defaultStanding(repo,command):String(value);
 if(!id)return null;
 const s=standingFor(repo,command).find(x=>x.id===id);
 if(!s)throw new Error('Those standing instructions do not apply to this project.');
 return {id:s.id,label:s.label,review:true};
}
const prNum=pr=>pr.number||String(pr.url||'').match(/\/pull\/(\d+)/)?.[1];
export function standingTarget(prs=[]){
 const nums=[...new Set(prs.map(prNum).filter(Boolean))].map(n=>'#'+n);
 if(!nums.length)return "this run's PR";
 return (nums.length>1?'PRs ':'PR ')+(nums.length>2?nums.slice(0,-1).join(', ')+' and '+nums.at(-1):nums.join(' and '));
}
export function standingPrompt(spec){
 const text=spec.standing?standingText(spec.standing.id).replaceAll('{target}',standingTarget(spec.prs)):'';
 return text?`\nSTANDING INSTRUCTIONS (${spec.standing.label}), chosen by the user who started this run:
"""
${text.replace(/"""/g,'"')}
"""
These instructions govern how each selected PR is reviewed: their procedure, evidence bar, verdict rules and review formats. This run's permissions replace their "post it" step: post only when this prompt says posting is authorized, and otherwise draft. Return the warpspeed-reviews JSON block this prompt asks for: the review body goes in comment, inline comments in inline, and the private presentation in summary, gates, readiness and findings. Where these instructions and this prompt differ on authority, this prompt wins.`:'';
}
