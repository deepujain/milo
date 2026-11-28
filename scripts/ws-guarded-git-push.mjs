import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';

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
 await git(['push',`--force-with-lease=${ref}:${expected}`,target,`${commit}:${ref}`]);
 if(await remoteHead()!==commit)throw Error('Publication readback did not match the candidate. Do not retry.');
 return commit;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [cwd,remote,branch,commit,expected,...extra]=process.argv.slice(2);
 try{if(extra.length)throw Error('Expected exactly five arguments.');console.log(await guardedGitPush({cwd,remote,branch,commit,expected}));}
 catch(error){console.error(error.stderr||error.message);process.exitCode=1;}
}
