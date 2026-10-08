import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

/* Standing instructions the user picks when starting a PR run, so the agent keeps going through the lifecycle without
   being asked "what's next". Read on every call so edits to the library apply to the next run. */
const dir=fileURLToPath(new URL('../library/standing-instructions/',import.meta.url));
export const STANDING_ACTIONS=['repair','loop','autopilot'];
export const STANDING=[
 {id:'nemoclaw-classic',label:'NemoClaw classic',file:'nemoclaw-classic.md',repos:['nvidia/nemoclaw']},
 {id:'pr-lifecycle',label:'PR lifecycle',file:'pr-lifecycle.md'},
];
const fits=(s,repo)=>!s.repos||s.repos.includes(String(repo||'').toLowerCase());
export function standingFor(repo){return STANDING.filter(s=>fits(s,repo));}
export function defaultStanding(repo){return standingFor(repo)[0]?.id||'';}
export function standingText(id){
 const s=STANDING.find(x=>x.id===id);
 return s?readFileSync(dir+s.file,'utf8').trim():'';
}
export function standingCatalog(){return STANDING.map(s=>({id:s.id,label:s.label,repos:s.repos,text:standingText(s.id)}));}
// "none" turns standing instructions off; anything missing falls back to the project's default.
export function resolveStanding(value,repo,command){
 if(!STANDING_ACTIONS.includes(command))return null;
 if(value==='none')return null;
 const id=value==null||value===''?defaultStanding(repo):String(value);
 const s=standingFor(repo).find(x=>x.id===id);
 if(!s)throw new Error('Those standing instructions do not apply to this project.');
 return {id:s.id,label:s.label};
}
export function standingPrompt(spec){
 const text=spec.standing?standingText(spec.standing.id):'';
 return text?`\nSTANDING INSTRUCTIONS (${spec.standing.label}), chosen by the user who started this run:
"""
${text.replace(/"""/g,'"')}
"""
In these instructions, "this thread" and "the agreed work" mean this run's selected PRs and their linked issues. Authorization means this run's permissions: publishing, marking drafts ready and landing are allowed only where those permissions say so, and never submitting an approving code review on your own PR or changing labels or project fields. Approving execution of eligible routine CI within existing authority is a separate action. Repository policy, required reviews and CI still apply.`:'';
}
