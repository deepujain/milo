import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

/* Standing instructions the user picks when starting a run. The lifecycle sets keep a PR run going without being asked
   "what's next"; the status report is the read-only default for every Reload. Read on every call so edits to the library
   apply to the next run. */
const dir=fileURLToPath(new URL('../library/standing-instructions/',import.meta.url));
const LIFECYCLE=['repair','goal','autopilot'];
// A run takes one set, so instructions every lifecycle run follows are appended to each lifecycle set.
const SHARED=['scope-lock.md'];
export const STANDING=[
 {id:'nemoclaw-classic',label:'NemoClaw classic',file:'nemoclaw-classic.md',repos:['nvidia/nemoclaw'],commands:LIFECYCLE,with:SHARED},
 {id:'pr-lifecycle',label:'Repair to merge',file:'pr-lifecycle.md',commands:LIFECYCLE,with:SHARED},
 {id:'status-report',label:'Status report',file:'status-report.md',commands:['status']},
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
 return {id:s.id,label:s.label,readOnly:!s.commands.some(c=>LIFECYCLE.includes(c)),...(command==='review'?{review:true}:{})};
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
${spec.standing.review?`These instructions govern how each selected PR is reviewed: their procedure, evidence bar, verdict rules and review formats. This run's permissions replace their "post it" step: post only when this prompt says posting is authorized, and otherwise draft. Return the kokoro-reviews JSON block this prompt asks for: the review body goes in comment, inline comments in inline, and the private presentation in summary, gates, readiness and findings. Where these instructions and this prompt differ on authority, this prompt wins.`:spec.standing.readOnly?`In these instructions, "the PR assigned to this Kokoro thread" means each PR this run selected or, when none are selected, each open PR in this run's scope; report on each. This run is read-only and these instructions never widen it.`:`In these instructions, "this thread" and "the agreed work" mean ${spec.issueTask?"the issues this run implements and the PR it opens for them":"this run's selected PRs and their linked issues"}. Authorization means this run's permissions: publishing, marking drafts ready and landing are allowed only where those permissions say so, and never submitting an approving code review on your own PR or changing labels or project fields. Approving execution of eligible routine CI within existing authority is a separate action. Repository policy, required reviews and CI still apply.`}`:'';
}
