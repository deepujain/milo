// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {lstat,mkdir,readFile,readdir,stat,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

/* Copies of a PR's checkout that the agent's git and docker shims never saw. Agents run commands in a login shell
   (zsh -lc), and macOS's path_helper and the user's profile then put /usr/bin and Homebrew ahead of the shims, so a
   git worktree add or a cp -R of the checkout goes straight through. Three guards that do not depend on PATH:
   - shellProfiles: a ZDOTDIR whose startup files read the user's own and then put the shims first again
   - adoptStrays: when a run ends, folders it made beside the PR checkouts join its manifest and are removed with it
   - staleCopies: the sweep removes copies named after a PR (pr-12-before, pr-12-testing, pr-12.tmp) once no live run
     holds that PR and nothing has touched them for a while */
export const COPY=/^(pr|issue)-(\d+)[-. ].+$/;
// Launch may need a second issue checkout when a previous attempt left the first occupied.
export const CHECKOUT=/^(?:pr-\d+|issue-\d+(?:-[1-9]\d*)?)$/;
const ZSH_FILES=['.zshenv','.zprofile','.zshrc','.zlogin'];
const browserGuard='--require='+JSON.stringify(fileURLToPath(new URL('../scripts/mac-browser-guard.cjs',import.meta.url)));
const shellGuard="'"+browserGuard.replaceAll("'","'\\''")+"'";

export function shellProfiles(){
 const files={};
 for(const f of ZSH_FILES)files[f]=`# Written by Milo for agent shells: the user's ${f}, then the run's shims first on PATH.
[[ -r "$HOME/${f}" ]] && source "$HOME/${f}"
[[ -n "$MILO_SHIMS" ]] && path=("$MILO_SHIMS" \${path:#$MILO_SHIMS})
if [[ "$OSTYPE" == darwin* && "$CODEX_SANDBOX" == seatbelt && -n "$MILO_RUN" && "$NODE_OPTIONS" != *${shellGuard}* ]]; then
  export NODE_OPTIONS=${shellGuard}"\${NODE_OPTIONS:+ $NODE_OPTIONS}"
fi
`;
 return files;
}
export function guardBrowserLaunch(env){
 if(process.platform==='darwin'&&env.CODEX_SANDBOX==='seatbelt'&&env.MILO_RUN&&!env.NODE_OPTIONS?.includes(browserGuard))
  env.NODE_OPTIONS=[browserGuard,env.NODE_OPTIONS].filter(Boolean).join(' ');
}
export async function writeShellProfiles(dir){
 await mkdir(dir,{recursive:true});
 for(const [name,text] of Object.entries(shellProfiles()))await writeFile(join(dir,name),text,{mode:0o644});
 return dir;
}

async function gitKind(p){
 const info=await lstat(join(p,'.git')).catch(()=>null);
 if(!info)return {kind:'path'};
 if(info.isDirectory())return {kind:'clone'};
 const pointer=await readFile(join(p,'.git'),'utf8').catch(()=>'');
 const gitdir=/^gitdir:\s*(.+)$/m.exec(pointer)?.[1]?.trim();
 return gitdir?{kind:'worktree',gitdir:resolve(p,gitdir)}:{kind:'path'};
}

/* Folders made beside the PR checkouts since the run opened. A copy named after one of the run's own PRs is the run's,
   one named after another PR never is, and any other new folder is taken only when no other live run shares the
   folder. PR checkouts (pr-12, issue-7) and
   hidden folders stay: the checkout is reused, and scratch has its own rules. */
export async function adoptStrays({homes=[],since,own=[],othersBusy=false}){
 const start=Date.parse(since),mine=new Set(own.map(String)),out=[];
 if(!Number.isFinite(start))return out;
 for(const home of homes){
  for(const e of await readdir(home,{withFileTypes:true}).catch(()=>[])){
   if(!e.isDirectory()||e.name.startsWith('.')||CHECKOUT.test(e.name))continue;
   const p=join(home,e.name),info=await stat(p).catch(()=>null);
   if(!info||(info.birthtimeMs||info.ctimeMs)<start)continue;
   const n=COPY.exec(e.name)?.[2];
   if(n?!mine.has(n):othersBusy)continue;
   const {kind}=await gitKind(p);
   out.push({kind,path:p,role:'stray copy'});
  }
 }
 return out;
}

/* Copies named after a PR that no live run holds and nothing touched within minAge. A linked worktree goes only when
   it has no tracked changes and is not on a branch; a detached commit that no ref reaches gets refs/recovery/<sha>
   first. Full clones and changed worktrees are reported, never removed. */
export async function staleCopies({home,repo,busy=()=>false,exec,now=Date.now(),minAge=2*3600000}){
 const remove=[],left=[];
 const git=(cwd,args)=>exec('git',['--no-optional-locks','-C',cwd,...args],{timeout:60000}).then(r=>String(r.stdout).trim());
 for(const e of await readdir(home,{withFileTypes:true}).catch(()=>[])){
  const m=COPY.exec(e.name);if(!m||!e.isDirectory()||CHECKOUT.test(e.name))continue;
  if(busy(`${repo}#${m[2]}`))continue;
  const p=join(home,e.name),g=await gitKind(p);
  const times=await Promise.all([p,...(g.gitdir?[join(g.gitdir,'index'),join(g.gitdir,'HEAD'),join(g.gitdir,'logs','HEAD')]:[])].map(f=>stat(f).then(s=>s.mtimeMs,()=>0)));
  if(now-Math.max(...times)<minAge)continue;
  if(g.kind==='clone'){left.push({path:p,why:'a full clone; remove it by hand once nothing in it is needed'});continue;}
  if(g.kind==='path'){remove.push({path:p});continue;}
  const common=dirname(dirname(g.gitdir));
  if(!await stat(common).then(()=>true,()=>false))continue;
  try{
   if(await git(p,['symbolic-ref','-q','HEAD']).catch(()=>'')){left.push({path:p,why:'on a branch'});continue;}
   if(await git(p,['status','--porcelain','--untracked-files=no'])){left.push({path:p,why:'has changes to tracked files'});continue;}
   const head=await git(p,['rev-parse','HEAD']);
   const reached=await git(p,['for-each-ref','--count=1','--contains',head,'refs/heads','refs/remotes','refs/tags']).catch(()=>'');
   if(!reached)await git(p,['update-ref',`refs/recovery/${head}`,head]);
   remove.push({path:p,head,...(reached?{}:{recoveryRef:`refs/recovery/${head}`})});
  }catch(err){left.push({path:p,why:String(err.stderr||err.message).trim().split('\n').pop()});}
 }
 return {remove,left};
}
