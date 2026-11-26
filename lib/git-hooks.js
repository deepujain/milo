import {delimiter,join} from 'node:path';

// Host publication has no npm shell. Give shared Git hooks the installed tools of this worktree and its checkout.
export function hookToolEnv(dirs,env=process.env){
 return {...env,PATH:[env.PATH,...new Set(dirs.filter(Boolean).map(d=>join(d,'node_modules','.bin')))].filter(Boolean).join(delimiter)};
}

export function hookMissingCommit(output){
 return /\bfatal:\s+bad object\s+([a-f0-9]{40})\b/i.exec(String(output||''))?.[1]?.toLowerCase()||'';
}

export function hostPublicationBlocked(reason){
 const text=String(reason||'');
 return /\bexec:\s*prek:\s*not found\b/i.test(text)||Boolean(hookMissingCommit(text))||
  /\breceipt\b[^.\n]{0,100}\b(?:commit|object|revision)\b[^.\n]{0,80}\b[0-9a-f]{10,40}\b/i.test(text)&&/\b(?:fetch(?:es|ed|ing)?|missing|requires|needs)\b/i.test(text);
}

// A squash merge can leave a receipt's source revision reachable only from the merged PR's pull ref.
export async function fetchHookCommit(dir,repo,sha,exec,gh){
 if(!/^[\w.-]+\/[\w.-]+$/.test(repo)||!/^[a-f0-9]{40}$/.test(sha))return false;
 const git=(args,options={})=>exec('git',['-C',dir,...args],{timeout:90000,...options});
 const has=()=>git(['cat-file','-e',`${sha}^{commit}`],{env:{...process.env,GIT_NO_LAZY_FETCH:'1'}}).then(()=>true,()=>false);
 if(await has())return true;
 const commit=await gh(['api',`repos/${repo}/commits/${sha}`]).then(JSON.parse).catch(()=>null);
 if(commit?.sha!==sha)return false;
 const fetch=ref=>git(['fetch','--no-tags','--no-write-fetch-head','--no-recurse-submodules',`https://github.com/${repo}.git`,ref]).catch(()=>{});
 await fetch(sha);
 if(await has())return true;
 const pulls=await gh(['api',`repos/${repo}/commits/${sha}/pulls?per_page=5`]).then(JSON.parse).catch(()=>[]);
 for(const {number} of Array.isArray(pulls)?pulls:[]){
  if(!Number.isSafeInteger(number)||number<1)continue;
  await fetch(`refs/pull/${number}/head`);
  if(await has())return true;
 }
 return false;
}

/* The git hooks a repository declares in its pre-commit (or prek) config, by stage. Only ids, names and stages are
   read; a hook without stages runs at default_stages, which pre-commit treats as the commit hook when unset. */
const ALIAS={commit:'pre-commit',push:'pre-push','merge-commit':'pre-merge-commit'};
const unquote=v=>String(v||'').trim().replace(/^(['"])(.*)\1$/,'$2');
const inline=v=>/^\[(.*)\]$/.exec(String(v||'').trim())?.[1].split(',').map(unquote).filter(Boolean)||null;
const stage=s=>ALIAS[s]||s;

export function parseHookConfig(text){
  const lines=String(text||'').split('\n').map(l=>l.replace(/(^|\s)#.*$/,'').replace(/\s+$/,''));
  const hooks=[];let defaults=null,list=null,hook=null;
  for(const line of lines){
    if(!line.trim())continue;
    const indent=line.length-line.trimStart().length,item=/^\s*-\s+(.*)$/.exec(line);
    if(list&&item&&indent>=list.indent&&!/^id:/.test(item[1])){list.into.push(unquote(item[1]));continue;}
    list=null;
    const top=/^default_stages:\s*(.*)$/.exec(line);
    if(top){defaults=inline(top[1])||[];if(!top[1])list={indent:0,into:defaults};continue;}
    const id=/^(\s*)-\s+id:\s*(.+)$/.exec(line);
    if(id){hook={id:unquote(id[2]),indent:id[1].length,stages:null};hooks.push(hook);continue;}
    if(!hook||indent<=hook.indent)continue;
    const kv=/^\s*(name|stages):\s*(.*)$/.exec(line);
    if(kv?.[1]==='name')hook.name=unquote(kv[2]);
    else if(kv?.[1]==='stages'){hook.stages=inline(kv[2])||[];if(!kv[2])list={indent,into:hook.stages};}
  }
  const fallback=(defaults?.length?defaults:['pre-commit']).map(stage);
  return hooks.map(({id,name,stages})=>({id,...(name&&name!==id?{name}:{}),stages:stages?.length?[...new Set(stages.map(stage))]:fallback}));
}

const notFound=e=>/HTTP 404|Not Found/i.test(String(e?.stderr||e?.message||''));
// false when the repository has no config, null when GitHub could not be read.
export async function gitHooks(gh,repo,ref){
  let missing=0;
  for(const file of ['.pre-commit-config.yaml','.pre-commit-config.yml']){
    try{return {file,hooks:parseHookConfig(await gh(['api','-H','Accept: application/vnd.github.raw',`repos/${repo}/contents/${file}?ref=${encodeURIComponent(ref)}`]))};}
    catch(e){if(notFound(e))missing++;}
  }
  return missing===2?false:null;
}
