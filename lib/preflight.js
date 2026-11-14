/* A project's deterministic checks, declared in checks.json beside its adapter. Every correction that can be a check is
   one here rather than a sentence of guidance: Warp Speed runs the preflight commands on this machine before each push
   it makes, and a commit they fail is not pushed, so a mechanical problem costs a local rerun instead of a CI round.
   {files} is the changed files a check's pattern selects, and a check none of them match is skipped; {base} is the
   remote-tracking ref of the PR's base, as origin/<branch>. The title rule holds
   every PR title Warp Speed opens to the repository's own title linter. */
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';

export const PREFLIGHT_MS=15*60000,PREFLIGHT_TRIES=3;
const quote=s=>`'${String(s).replace(/'/g,`'\\''`)}'`;
const regex=s=>{try{return new RegExp(s);}catch{return null;}};
const ANSI=/\x1b\[[0-9;?]*[A-Za-z]/g;

export function parseChecks(text){
 let v;try{v=JSON.parse(text);}catch{return null;}
 if(!v||typeof v!=='object')return null;
 const preflight=(Array.isArray(v.preflight)?v.preflight:[]).filter(c=>c?.name&&c?.run&&(!c.files||regex(c.files))).map(c=>({name:String(c.name),run:String(c.run),...(c.files?{files:String(c.files)}:{})}));
 const t=v.title||{},title=t.run||(t.pattern&&regex(t.pattern))?{...(t.run?{run:String(t.run)}:{}),...(t.pattern?{pattern:String(t.pattern)}:{}),hint:String(t.hint||'')}:null;
 return preflight.length||title?{preflight,...(title?{title}:{})}:null;
}
export function loadChecks(adapter){
 if(!adapter)return null;
 try{return parseChecks(readFileSync(join(dirname(adapter),'checks.json'),'utf8'));}catch{return null;}
}

export function preflightPlan(checks,changed=[],{base='main'}={}){
 return (checks?.preflight||[]).flatMap(c=>{
  const pick=c.files?changed.filter(f=>regex(c.files).test(f)):changed;
  if(c.files&&!pick.length)return [];
  return [{name:c.name,command:c.run.replaceAll('{files}',pick.map(quote).join(' ')).replaceAll('{base}',quote(`origin/${base}`))}];
 });
}

// A check that could not start here (a tool not installed, a missing dependency, a timeout) says nothing about the commit.
export const couldNotRun=(e,output)=>e?.code===127||e?.killed||/command not found|Cannot find module|ERR_MODULE_NOT_FOUND|Missing script:|spawn \S+ ENOENT/i.test(String(output||''));

export async function runPreflight({dir,plan,exec,env={},timeout=PREFLIGHT_MS}){
 const failed=[],skipped=[];
 for(const c of plan){
  try{await exec('sh',['-c',c.command],{cwd:dir,timeout,maxBuffer:32*1024*1024,env:{...process.env,...env}});}
  catch(e){
   const output=`${e.stdout||''}\n${e.stderr??e.message??''}`.replace(ANSI,'').trim().split('\n').slice(-60).join('\n');
   (couldNotRun(e,output)?skipped:failed).push({...c,output});
  }
 }
 return {failed,skipped};
}

// The title rule's pattern, checked here; a title command runs through runPreflight with PR_TITLE set.
export function titleProblem(checks,title){
 const t=checks?.title;if(!t?.pattern)return '';
 return regex(t.pattern).test(String(title||''))?'':`the title does not match ${t.pattern}${t.hint?` (${t.hint})`:''}`;
}
export const titlePlan=checks=>checks?.title?.run?[{name:'PR title',command:checks.title.run}]:[];

export const preflightKey=failed=>failed.map(f=>f.name).sort().join('|');

export function preflightMessage({commit,failed,tries}){
 return `Warp Speed ran the project's preflight checks on your commit ${commit.slice(0,7)} on this machine, and ${failed.length>1?'these fail':'this fails'}, so it is not pushed.
${failed.map(f=>`${f.name}: ${f.command}\nLast lines of its output:\n${f.output}`).join('\n\n')}
These are the same checks CI runs. Fix the cause in the code, run the same commands until they pass, and amend or add a signed commit. Then end with outcome local and next: wait-review; do not push. ${tries+1>=PREFLIGHT_TRIES?'This is the last try: if the same check fails again, the Goal stops on it.':'Warp Speed runs them again before pushing.'}`;
}

export function preflightPrompt(scope=[]){
 const lines=scope.filter(p=>p.checks).map(p=>{
  const c=p.checks,cmds=c.preflight.map(x=>`${x.name}: \`${x.run}\`${x.files?` (when files matching ${x.files} change)`:''}`);
  const title=c.title?` PR titles must pass ${c.title.run?`\`${c.title.run}\` with PR_TITLE set to the title`:`the pattern ${c.title.pattern}`}${c.title.hint?` (${c.title.hint})`:''}.`:'';
  return `${p.repo}: ${cmds.join('; ')||'no commands'}.${title}`;
 });
 return lines.length?`\nPreflight: Warp Speed runs these checks on every commit before it pushes, and does not push a commit that fails them. Run them yourself in the worktree before you end, with {files} as the files your change touches, and fix what they find:\n${lines.join('\n')}`:'';
}
