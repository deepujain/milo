import {access} from 'node:fs/promises';
import {constants} from 'node:fs';
import {delimiter,join,dirname} from 'node:path';
export async function codexRuntime(env=process.env){
 const candidates=[...(env.PULSAR_CODEX_BIN?[env.PULSAR_CODEX_BIN]:[]),...(env.PATH||'').split(delimiter).filter(Boolean).map(p=>join(p,'codex')),'/Applications/ChatGPT.app/Contents/Resources/codex','/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex','/Applications/Codex.app/Contents/Resources/codex','/opt/homebrew/bin/codex','/usr/local/bin/codex'];
 for(const binary of candidates){try{await access(binary,constants.X_OK);return {binary,env:{...env,PATH:[dirname(binary),env.PATH||'','/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin'].join(delimiter)}};}catch{}}
 throw new Error('Codex could not be found. Install the Codex app or CLI, or set PULSAR_CODEX_BIN to its executable.');
}
export function cleanDiagnostic(text){return String(text).replace(/\x1b\[[0-9;]*m/g,'').replace(/\bsk-[\w-]+/g,'[redacted]').replace(/\b(?:gh[pousr]_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+)/g,'[redacted]').replace(/(Bearer\s+)\S+/gi,'$1[redacted]').slice(-12000);}

export async function codexConnection(exec,resolveRuntime=codexRuntime){
 let runtime;
 try{runtime=await resolveRuntime();}catch{return {connected:false,state:'missing',message:'Codex executable not found. Open or reinstall the Codex app, then check again.'};}
 const loginCommand="'"+runtime.binary.replaceAll("'","'\\''")+"' login";
 try{
  const result=await exec(runtime.binary,['login','status'],{env:runtime.env,timeout:10000});
  const status=[result.stdout,result.stderr].filter(Boolean).join('\n');
  if(!/Logged in using/i.test(status))return {connected:false,state:'unknown',loginCommand,message:'Codex sign-in could not be confirmed. Check again or sign in below.'};
  return {connected:true,state:'connected',verified:true,verifiedAt:new Date().toISOString(),method:/ChatGPT/i.test(status)?'ChatGPT account':/API key/i.test(status)?'API key':'Codex sign-in',loginCommand};
 }catch(e){return {connected:false,state:/not logged in/i.test(String(e.stdout||'')+String(e.stderr||''))?'signed-out':'unavailable',loginCommand,message:/not logged in/i.test(String(e.stdout||'')+String(e.stderr||''))?'Sign in with your ChatGPT account.':'Codex could not check sign-in. Open the Codex app, then check again.'};}
}

// Credential stays in the child environment, never argv, prompts or persisted state.
export async function githubAgentRuntime(runtime,exec){
 try{
  const token=(await exec('gh',['auth','token','--hostname','github.com'],{env:runtime.env,timeout:10000})).stdout.trim();
  if(!token)throw Error('Missing credential');
  const env={...runtime.env,GH_TOKEN:token,GH_PROMPT_DISABLED:'1'};
  await exec('gh',['api','user','--jq','.login'],{env,timeout:15000});
  return {...runtime,env};
 }catch{throw Error('GitHub connection failed. Check GitHub in Settings, then retry. No issues were screened.');}
}
export function githubAgentArgs(readOnly){return [
 ...(readOnly?['-c','permissions.pulsar-read.filesystem={"/"="read"}','-c','permissions.pulsar-read.network.enabled=true','-c','default_permissions="pulsar-read"']:['-s','workspace-write','-c','sandbox_workspace_write.network_access=true']),
 '-c','shell_environment_policy.inherit="all"','-c','shell_environment_policy.ignore_default_excludes=true',
 '-c','shell_environment_policy.include_only=["PATH","HOME","USER","LOGNAME","SHELL","TMPDIR","LANG","LC_ALL","GH_TOKEN","GH_PROMPT_DISABLED"]'
];}

export function commandTimeoutMessage(run){
 const blockers=[];
 if(/collab spawn failed|no thread with id/i.test(run.diagnostics||''))blockers.push('Independent reviewer could not start.');
 if(/rejected:|Rejected\(/i.test(run.diagnostics||''))blockers.push('A tool command was rejected; see diagnostics.');
 const last=run.progress?.filter(p=>p.stage!=='result').at(-1)?.at;
 return `Run timed out after 60 minutes. ${blockers.join(' ')}${last?' Last recorded progress: '+last+'.':''} Local changes may be saved; completion and publication are not verified.`.replace(/ +/g,' ');
}
