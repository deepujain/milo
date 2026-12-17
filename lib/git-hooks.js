// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {basename,delimiter,dirname,join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildDefaults} from './heavy-slots.js';

// A build may strip GIT_* variables before invoking Git. Missing system config must
// remain ENOENT inside the hook sandbox; granting metadata never grants config contents.
export const GIT_CONFIG_PROBE_RULE='(allow file-read-metadata file-test-existence (path-ancestors "/etc/gitconfig") (path-ancestors "/private/etc/gitconfig"))';
export function withGitConfigProbes(profile){
 if(!/^\s*\(version 1\)/m.test(profile)||!/^\s*\(deny default\)/m.test(profile))throw new Error('Expected a deny-default macOS sandbox profile.');
 if(profile.split('\n').includes(GIT_CONFIG_PROBE_RULE))return profile;
 return `${profile.trimEnd()}\n; Warp Speed: allow missing Git system-config probes, without reading config contents.\n${GIT_CONFIG_PROBE_RULE}\n`;
}
export function gitConfigProbeGuidance(){
 const tool=fileURLToPath(new URL('../scripts/ws-hook-isolation.mjs',import.meta.url));
 return `Recover the verified Git configuration probe failure before publication. This is a fresh recovery after a validation-environment correction, not another unchanged push. First verify the earlier failed write left the remote branch and PR refs unchanged. Run node ${JSON.stringify(tool)} <existing-hook-profile.sb> <new-hook-profile.sb> to preserve the old profile and create the corrected one. It adds only metadata and existence probes for Git's system-configuration paths and their ancestors, never permission to read configuration contents. Point the isolated hook launcher at that corrected profile. Inside that same isolation, run the project's actual Git revision lookup with all GIT_* variables removed, as its build helper does, and verify the exact saved candidate SHA. Recheck that host credential files, credential sockets and network transport remain denied to the hook and its children. Keep the installed hook unchanged and Git transport authentication outside the isolation. Repeat the trusted validation before one guarded publication under the repository's current rules. If any probe or validation fails, preserve the candidate and report that exact evidence.`;
}

// Host publication has no npm shell. Give shared Git hooks the installed tools of this worktree and its checkout.
export function hookToolEnv(dirs,env=process.env){
 return {...buildDefaults,...env,PATH:[env.PATH,...new Set(dirs.filter(Boolean).map(d=>join(d,'node_modules','.bin')))].filter(Boolean).join(delimiter)};
}

// prek records the absolute binary it installed under the checkout's node_modules, which storage cleanup can delete.
export const hookBinary=text=>/^PREK="([^"]+)"/m.exec(String(text||''))?.[1]||'';
export async function restoreHookTools(dirs,{exec,say=()=>{}}){
 const restored=[],common=async d=>(await exec('git',['-C',d,'rev-parse','--path-format=absolute','--git-common-dir'],{timeout:30000}).catch(()=>({stdout:''}))).stdout.trim();
 const checkouts=(await Promise.all(dirs.filter(Boolean).map(common))).filter(g=>basename(g)==='.git').map(dirname);
 for(const dir of new Set(checkouts)){
  const hooks=join(dir,'.git','hooks');
  if(!existsSync(join(dir,'package-lock.json'))||!existsSync(hooks))continue;
  const bins=readdirSync(hooks).filter(n=>!n.endsWith('.sample')).map(n=>hookBinary(readFileSync(join(hooks,n),'utf8')));
  if(!bins.some(b=>b.startsWith(join(dir,'node_modules')+sep)&&!existsSync(b)))continue;
  say(`Warp Speed is reinstalling the locked Node dependencies in ${dir}, which its Git hooks need.`);
  await exec('npm',['ci','--no-audit','--no-fund'],{cwd:dir,timeout:15*60000,maxBuffer:32*1024*1024});
  restored.push(dir);
 }
 return restored;
}

// Pins belong to the signed tree. Probe their versions in the environment
// that will actually run validation and the hook.
export async function hookToolchainPins({git,dir,commit}){
 const files=['.nvmrc','.node-version','.tool-versions','package.json'];
 const tracked=(await git(dir,['ls-tree','--name-only',commit,'--',...files])).split('\n');
 const pins=[];
 const pin=(tool,version,file)=>{
  const expected=String(version||'').trim().replace(/^v/,'');
  if(/^\d+(?:\.\d+){0,2}(?:-[\w.-]+)?$/.test(expected))pins.push({tool,expected,file});
 };
 for(const file of files.filter(name=>tracked.includes(name))){
  // A cold object read on external storage can time out. Retry only the
  // immutable blob, once. Missing files and invalid toolchain data still fail.
  const object=`${commit}:${file}`;
  let value;
  try{value=await git(dir,['show',object]);}
  catch(error){
   if(error.code!=='ETIMEDOUT'||!/^[a-f0-9]{40}$/.test(commit))throw error;
   value=await git(dir,['cat-file','blob',object]);
  }
  if(file==='package.json'){
   const manager=/^(npm|pnpm|yarn|bun)@([^+\s]+)(?:\+[^\s]+)?$/.exec(JSON.parse(value).packageManager||'');
   if(manager)pin(manager[1],manager[2],file);
  }else if(file==='.tool-versions'){
   for(const line of value.split('\n')){
    const [name,version]=line.trim().split(/\s+/);
    if(['nodejs','npm','pnpm','yarn','bun'].includes(name))pin(name==='nodejs'?'node':name,version,file);
   }
  }else pin('node',value.split('#')[0],file);
 }
 return pins;
}

export async function verifyHookToolchain({git,exec,dir,commit,env}){
 const pins=await hookToolchainPins({git,dir,commit}),versions={};
 for(const {tool,expected,file} of pins){
  // Cold package-manager startup on an external drive can outlast the
  // normal probe. Retry only a timeout, never a mismatched version.
  if(versions[tool]===undefined){
   const probe=timeout=>exec(tool,['--version'],{cwd:dir,env,timeout});
   const result=await probe(10000).catch(e=>e.killed||e.code==='ETIMEDOUT'?probe(30000).catch(()=>null):null);
   versions[tool]=result?.stdout.trim().replace(/^v/,'')||'';
  }
  const actual=versions[tool],partial=/^\d+(?:\.\d+)?$/.test(expected);
  if(actual!==expected&&!(partial&&actual.startsWith(expected+'.')))
   throw Error(`${file} pins ${tool} ${expected}, but the publication environment reports ${actual||'no version'}.`);
 }
 return {pins,versions};
}

// Host/sandbox failures and failed hooks are tooling. Treat only an explicit
// GitHub refusal of branch or repository write access as a publication hold.
export function publicationAuthorityDenied(output){
 return /(?:remote:\s*(?:Permission to [\w.-]+\/[\w.-]+(?:\.git)? denied to |Write access to repository not granted\b|You are not allowed to push (?:code|to this (?:branch|repository))\b)|\(permission to update (?:the )?(?:branch|ref) denied\))/im.test(String(output||''));
}

export function savedAuthorityHold(run,pr){
 const end=run?.goal?.end;
 return end?.kind==='blocked'&&end.publication&&end.publicationCode==='publication-authority'&&
  end.head===pr.headRefOid&&end.base&&(end.baseRepo?end.baseRepo===pr.repo&&end.baseBranch===(pr.baseRefName||'main'):end.base===pr.baseRefOid)?end:null;
}

export function hookMissingCommit(output){
 return /\bfatal:\s+bad object\s+([a-f0-9]{40})\b/i.exec(String(output||''))?.[1]?.toLowerCase()||'';
}

// A host without a Git author or signing key cannot make the signed commit; only the user can set them up.
export const authorMissing=/\bAuthor identity unknown\b|\bunable to auto-detect email address\b[^\n]*/gi;
export const signerMissing=/\bAuthor identity unknown\b|\bunable to auto-detect email address\b|\bgpg failed to sign the data\b|\bsigning failed: No secret key\b|\bCouldn't load public key\b/i;
export function hostPublicationBlocked(reason){
 const text=String(reason||'');
 return /\bexec:\s*prek:\s*not found\b/i.test(text)||Boolean(hookMissingCommit(text))||signerMissing.test(text)||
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
