// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';
import {uncertainPush} from '../lib/push-target.js';
import {verifyHookToolchain} from '../lib/git-hooks.js';

// A repository that requires a different guarded transport can still verify
// the exact candidate in the project environment used by that transport.
export async function guardedToolchain({cwd,commit},exec=promisify(execFile)){
 if(!cwd||!/^[a-f0-9]{40}$/.test(commit||''))throw Error('Provide the worktree and exact candidate SHA.');
 const git=async(dir,args)=>(await exec('git',['-C',dir,...args],{timeout:20000})).stdout.trim();
 if(await git(cwd,['rev-parse','HEAD'])!==commit||await git(cwd,['status','--porcelain','--untracked-files=no']))
  throw Error('Use a clean worktree at the exact candidate.');
 await git(cwd,['verify-commit',commit]);
 return {commit,...await verifyHookToolchain({git,exec,dir:cwd,commit,env:process.env})};
}

// The caller owns project authority, trusted validation, hook isolation and review.
// This helper owns one existing branch update, without shell-expanded refspecs or retries.
export async function guardedGitPush({cwd,remote,branch,commit,expected},exec=promisify(execFile)){
 if(!cwd||!remote||remote.startsWith('-')||/[\r\n\0]/.test(remote)||!/^[a-f0-9]{40}$/.test(commit||'')||!/^[a-f0-9]{40}$/.test(expected||''))throw Error('Provide the worktree, verified remote, branch, candidate SHA and expected published SHA.');
 const ref=`refs/heads/${branch}`,git=async args=>(await exec('git',['-C',cwd,...args],{timeout:3600000,maxBuffer:64*1024*1024})).stdout;
 await git(['check-ref-format',ref]);
 if((await git(['rev-parse','--verify',`${commit}^{commit}`])).trim()!==commit)throw Error('The candidate is not the exact saved commit.');
 if((await git(['rev-parse','HEAD'])).trim()!==commit||(await git(['status','--porcelain','--untracked-files=no'])).trim())throw Error('Validate the clean worktree at the exact candidate before publication.');
 await git(['verify-commit',commit]);
 await git(['merge-base','--is-ancestor',expected,commit]);
 await verifyHookToolchain({git:async(_dir,args)=>(await git(args)).trim(),exec,dir:cwd,commit,env:process.env});
 return pushWithLease({git,ref,remote,expected,commit});
}

export async function pushWithLease({git,ref,remote,expected,commit,beforePush}){
 let target=remote;
 if((await git(['remote'])).trim().split(/\s+/).includes(remote)){
  const urls=(await git(['remote','get-url','--push','--all',remote])).trim().split('\n').filter(Boolean);
  if(urls.length!==1)throw Error('Verify one publication destination before pushing.');
  target=urls[0];
 }
 const remoteHead=async()=>{
  const rows=(await git(['ls-remote','--refs',target,ref])).trim().split('\n').filter(Boolean);
  const [sha,name]=rows[0]?.split(/\s+/)||[];
  if(rows.length!==1||name!==ref||!/^[a-f0-9]{40}$/.test(sha||''))throw Error('The remote branch could not be verified.');
  return sha;
 };
 if(await remoteHead()!==expected)throw Error('The remote branch changed. Preserve the candidate and re-evaluate; no push was attempted.');
 if(beforePush)await beforePush();
 try{await git(['push',`--force-with-lease=${ref}:${expected}`,target,`${commit}:${ref}`]);}
 catch(error){
  // Transport can disconnect after the server updates the branch. Confirm
  // the exact object without issuing another write or hiding a hook failure.
  if(!uncertainPush(error.stderr||error.message))throw error;
  let actual;
  try{actual=await remoteHead();}
  catch{throw Error('Push result unknown. Verify the remote branch before retrying.',{cause:error});}
  if(actual!==commit)throw error;
  return commit;
 }
 try{if(await remoteHead()!==commit)throw Error('Remote head differs from the validated commit.');}
 catch(error){throw Error(`Git accepted the push. Remote readback is incomplete: ${error.message} Do not retry.`);}
 return commit;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [cwd,remote,branch,commit,expected,...extra]=process.argv.slice(2);
 try{
  if(cwd==='--verify-toolchain'&&remote&&branch&&!commit)console.log(JSON.stringify(await guardedToolchain({cwd:remote,commit:branch})));
  else{if(extra.length)throw Error('Expected exactly five arguments.');console.log(await guardedGitPush({cwd,remote,branch,commit,expected}));}
 }
 catch(error){console.error(error.stderr||error.message);process.exitCode=1;}
}
