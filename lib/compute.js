// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFile,rm,readFile,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';

/* Where and how hard an agent turn runs. Locally, a lower priority keeps the machine usable while agents work: macOS
   clamps the turn to the utility or background QoS class with taskpolicy, Linux lowers it with nice. Both exec the agent,
   so stopping the run still stops the agent itself. */
export function priorityCommand(binary,args,priority='normal',platform=process.platform){
 if(priority==='normal')return {binary,args};
 if(platform==='darwin')return {binary:'/usr/sbin/taskpolicy',args:[...(priority==='background'?['-b']:['-c','utility']),binary,...args]};
 if(platform==='linux')return {binary:'nice',args:['-n',priority==='background'?'19':'10',binary,...args]};
 return {binary,args};
}

const q=s=>`'${String(s).replace(/'/g,`'\\''`)}'`;
function run(bin,args,{input='',cwd,env}={}){
 return new Promise((resolve,reject)=>{
  const child=spawn(bin,args,{cwd,env,stdio:['pipe','pipe','pipe']});const out=[];let err='';
  child.stdout.on('data',d=>out.push(d));child.stderr.on('data',d=>err+=d);child.once('error',reject);
  child.once('close',code=>code===0?resolve(Buffer.concat(out).toString('utf8')):reject(Object.assign(new Error(`${bin} ${args.slice(0,2).join(' ')} exited ${code}: ${err.trim().split('\n').slice(-3).join(' ')}`),{code,stderr:err})));
  child.stdin.on('error',()=>{});child.stdin.end(input);
 });
}

/* An agent turn on another machine over SSH. The PR's worktree goes there as git: its HEAD is pushed to a clone on the
   remote and its uncommitted changes follow as a patch, and afterwards the commits the agent made come back the same way,
   fast-forward only, with its uncommitted changes applied on top. Warp Speed's guidance files are mirrored next to the clone
   and every local path in the turn is rewritten to its remote twin, so the agent reads the same instructions. Warp Speed's
   own steps, the local review and the push, stay on this machine. */
export function remoteExecutor({host,root},{warpspeedRoot,worktree,ssh='ssh',rsync='rsync',git='git',env=process.env}){
 const id=createHash('sha256').update(worktree).digest('hex').slice(0,12),base=root.replace(/\/+$/,'');
 const dir=`${base}/work/${id}`,warpspeed=`${base}/warpspeed`,sshArgs=['-o','BatchMode=yes','-o','ServerAliveInterval=30'];
 const gitEnv={...env,GIT_SSH_COMMAND:`${ssh} ${sshArgs.join(' ')}`};
 const remote=script=>run(ssh,[...sshArgs,host,script],{env});
 const at=path=>`${host}:${path}`;
 const rewrite=s=>String(s).split(worktree).join(dir).split(warpspeedRoot).join(warpspeed);
 return {
  dir,warpspeed,
  async prepare(){
   await remote(`mkdir -p ${q(warpspeed)} ${q(dir)} && cd ${q(dir)} && (git rev-parse --git-dir >/dev/null 2>&1 || git init -q) && git config receive.denyCurrentBranch ignore`);
   await run(rsync,['-a','--delete','-e',`${ssh} ${sshArgs.join(' ')}`,`${warpspeedRoot}/SKILL.md`,`${warpspeedRoot}/library`,`${at(warpspeed)}/`],{env});
   await run(git,['-C',worktree,'push','-q','--force',at(dir),'HEAD:refs/warpspeed/in'],{env:gitEnv});
   const branch=(await run(git,['-C',worktree,'branch','--show-current'])).trim()||'warpspeed-turn';
   await remote(`cd ${q(dir)} && git checkout -q -f -B ${q(branch)} refs/warpspeed/in && git clean -qfd`);
   // New files go too, marked in a copy of the index so the worktree's own index is left as it was.
   const index=resolve(worktree,(await run(git,['-C',worktree,'rev-parse','--git-path','index'])).trim()),temp=join(tmpdir(),`warpspeed-index-${id}-${process.pid}`);
   await copyFile(index,temp).catch(()=>{});
   const tempEnv={...env,GIT_INDEX_FILE:temp};let patch;
   try{await run(git,['-C',worktree,'add','-A','-N','.'],{env:tempEnv});patch=await run(git,['-C',worktree,'diff','--binary','HEAD'],{env:tempEnv});}finally{await rm(temp,{force:true});}
   if(patch.trim())await run(ssh,[...sshArgs,host,`cd ${q(dir)} && git apply --whitespace=nowarn`],{input:patch,env});
   return {dir,branch};
  },
  // The agent command as it runs there: the same arguments with every local path made remote, started in the clone.
  command(c,binary='codex'){
   const args=c.args.map(rewrite),input=rewrite(c.input||'');
   return {binary:ssh,args:[...sshArgs,host,`cd ${q(dir)} && exec ${binary} ${args.map(q).join(' ')}`],input};
  },
  async collect(){
   const before=(await run(git,['-C',worktree,'rev-parse','HEAD'])).trim();
   await run(git,['-C',worktree,'fetch','-q',at(dir),'HEAD'],{env:gitEnv});
   const after=(await run(git,['-C',worktree,'rev-parse','FETCH_HEAD'])).trim();
   // The worktree's own uncommitted changes went over with the turn and come back in its patch; they are stashed, not
   // dropped, so nothing is lost if the patch does not apply.
   if((await run(git,['-C',worktree,'status','--porcelain'])).trim())await run(git,['-C',worktree,'stash','push','-q','--include-untracked','-m','warpspeed remote turn']);
   if(after!==before)await run(git,['-C',worktree,'merge','-q','--ff-only',after]);
   const patch=await remote(`cd ${q(dir)} && git add -A -N . && git diff --binary HEAD`);
   if(patch.trim())await run(git,['-C',worktree,'apply','--whitespace=nowarn'],{input:patch});
   return {before,after,moved:after!==before,uncommitted:Boolean(patch.trim())};
  },
  /* A Goal resumes one Codex conversation, so its session log goes over before a turn and comes back after it, at the
     same place under ~/.codex on both machines. Coming back also keeps the turn's token use measurable here. */
  async sessionTo(file,codexHome){
   if(!file)return;
   const rel=file.slice(codexHome.replace(/\/+$/,'').length+1);if(!/^sessions\/[\w./-]+\.jsonl$/.test(rel))return;
   await run(ssh,[...sshArgs,host,`mkdir -p "$HOME/.codex/${rel.split('/').slice(0,-1).join('/')}" && cat > "$HOME/.codex/${rel}"`],{input:await readFile(file),env});
  },
  async sessionFrom(threadId,codexHome){
   if(!/^[\w-]{8,80}$/.test(String(threadId||'')))return null;
   const rel=(await remote(`cd "$HOME/.codex" 2>/dev/null && ls -t sessions/*/*/*/*-${threadId}.jsonl 2>/dev/null | head -1`)).trim();
   if(!/^sessions\/[\w./-]+\.jsonl$/.test(rel))return null;
   const local=join(codexHome,rel);await mkdir(dirname(local),{recursive:true});
   await writeFile(local,await run(ssh,[...sshArgs,host,`cat "$HOME/.codex/${rel}"`],{env}));
   return local;
  },
  // What the remote machine has, for the Factory page: reachable, and with git and the agent on its PATH.
  async check(binary='codex'){
   try{const out=await remote(`printf 'git=%s\\nagent=%s\\n' "$(command -v git)" "$(command -v ${binary})"`);
    const v=Object.fromEntries(out.trim().split('\n').map(l=>l.split('=')));
    return {reachable:true,git:Boolean(v.git),agent:Boolean(v.agent)};}
   catch(e){return {reachable:false,error:String(e.message).slice(0,300)};}
  }
 };
}
