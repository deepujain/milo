// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Follows one run's full agent log in a Herdr tab: agent messages in full, commands on one line with a short output tail,
// prompts collapsed. It reports the run's status to Herdr (OSC 7501) and exits once the run is done, leaving a shell.
import {existsSync,openSync,readSync,closeSync,statSync,readFileSync} from 'node:fs';

const [log,done,title='Warp Speed run']=process.argv.slice(2);
const HEAD=/^\[(\d{4}-\d\d-\d\dT[\d:.]+Z)\] (\w+)$/;
const C={dim:s=>`\x1b[2m${s}\x1b[0m`,bold:s=>`\x1b[1m${s}\x1b[0m`,cyan:s=>`\x1b[36m${s}\x1b[0m`,red:s=>`\x1b[31m${s}\x1b[0m`,green:s=>`\x1b[32m${s}\x1b[0m`};
const b64=s=>Buffer.from(String(s).replace(/\s+/g,' ').trim().slice(0,120)).toString('base64');
const status=(state,msg)=>process.stdout.write(`\x1b]7501;state=${state}:app=warpspeed:title=${b64(title)}${msg?`:msg=${b64(msg)}`:''}\x1b\\`);
const clock=at=>{const d=new Date(at);return Number.isNaN(+d)?'':d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'});};
const cut=(s,n)=>s.length>n?`${s.slice(0,n-1)}…`:s;
const unwrap=c=>c.replace(/^\/bin\/(?:zsh|bash) -l?c /,'').replace(/^(['"])([\s\S]*)\1$/,'$2');

function show({at,kind,body}){
 const lines=body.replace(/\s+$/,'').split('\n'),t=C.dim(clock(at));
 if(kind==='message'){
  const text=body.trim().replace(/```warpspeed-([\w-]+)\n[\s\S]*?```/g,(_,k)=>C.dim(`[${k} result recorded]`)),stage=/^\[WARPSPEED_STAGE:(\w+)\]\s*/.exec(text),say=stage?text.slice(stage[0].length):text;
  process.stdout.write(`\n${t} ${C.bold('●')} ${stage?C.cyan(`[${stage[1]}] `):''}${say}\n`);status('working',say.split('\n')[0]);return;
 }
 if(kind==='prompt'){process.stdout.write(`\n${t} ${C.dim(`▸ prompt, ${lines.length} ${lines.length===1?"line":"lines"}: ${cut(lines[0]||'',100)}`)}\n`);return;}
 if(kind==='command'){
  const out=lines.slice(1),exit=out.findLast?.(l=>/^Exit: -?\d+$/.test(l)),rest=out.filter(l=>l!==exit&&l.trim());
  const failed=exit&&!/^Exit: 0$/.test(exit);
  process.stdout.write(`${t} ${C.cyan('$')} ${cut(unwrap(lines[0]||''),160)}${failed?` ${C.red(exit)}`:''}\n`);
  for(const l of rest.slice(0,4))process.stdout.write(C.dim(`    ${cut(l,150)}\n`));
  if(rest.length>4)process.stdout.write(C.dim(`    … ${rest.length-4} more ${rest.length===5?'line':'lines'}\n`));return;
 }
 if(kind==='stderr'){if(/error|fail|denied/i.test(body))process.stdout.write(C.red(`${clock(at)} ${cut(lines.find(l=>l.trim())||'',160)}\n`));return;}
 process.stdout.write(`${t} ${C.dim(kind)} ${cut(lines[0]||'',140)}\n`);
}

let at=0,buf='',cur=null;
function feed(final){
 if(existsSync(log)){const size=statSync(log).size;if(size>at){const fd=openSync(log,'r'),b=Buffer.alloc(size-at);readSync(fd,b,0,b.length,at);closeSync(fd);at=size;buf+=b.toString('utf8');}}
 final||=buf.endsWith('\n\n');
 const parts=buf.split('\n');buf=final?'':parts.pop();
 if(final&&parts.at(-1)==='')parts.pop();
 for(const line of parts){const h=HEAD.exec(line);if(h){if(cur)show(cur);cur={at:h[1],kind:h[2],body:''};}else if(cur)cur.body+=`${line}\n`;}
 if(final&&cur){show(cur);cur=null;}
}
process.stdout.write(`\x1b]0;${title}\x07${C.bold(title)}\n`);status('working','Starting');
const timer=setInterval(()=>{
 feed(false);
 if(existsSync(done)){feed(true);clearInterval(timer);const end=readFileSync(done,'utf8').trim()||'finished',ok=end==='completed';
  process.stdout.write(`\n${(ok?C.green:C.red)(`■ Run ${end}.`)} ${C.dim('This tab is now a shell.')}\n`);
  status(ok?'done':end==='stopped'?'idle':'error',`Run ${end}`);}
},500);
