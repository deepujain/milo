#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES.
// SPDX-License-Identifier: Apache-2.0

import {execFile} from 'node:child_process';
import {realpath} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';

const exec=promisify(execFile);
const read=async(name,...args)=>(await exec(name,args,{timeout:5000})).stdout.trim();
const root=dirname(dirname(fileURLToPath(import.meta.url)));

async function portOwner(port){
 let out;
 try{out=await read('lsof','-nP','-t','-iTCP:'+port,'-sTCP:LISTEN');}
 catch(e){if(e.code===1&&!e.stderr)return null;throw e;}
 if(!/^[1-9]\d*$/.test(out))throw Error('Cannot identify a single listener.');
 return Number(out);
}

async function info(pid){
 const line=await read('ps','-p',String(pid),'-o','ppid=,command=');
 const [,parent,command]=line.match(/^(\d+)\s+(.*)$/)||[];
 const path=await read('lsof','-a','-p',String(pid),'-d','cwd','-Fn');
 const cwd=path.split('\n').find(s=>s.startsWith('n'))?.slice(1);
 return {parent:Number(parent),command,cwd:cwd&&await realpath(cwd)};
}

// A killed server is a crash to the watcher. Stop its owning supervisor
// first, and never signal an arbitrary listener found on the configured port.
export async function stopSpeed(port,{owner=portOwner,inspect=info,signal=process.kill,wait=delay}={}){
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid port.');
 const pid=await owner(port);
 if(!pid)return 'Warp Speed is already stopped.';
 const server=await inspect(pid);
 if(server.cwd!==root||!/(?:^|\/)node (?:\.\/)?server\.js$/.test(server.command))
  throw Error('This port does not belong to Warp Speed in this checkout.');
 const parent=await inspect(server.parent);
 const supervised=/(?:^|\/)node (?:\.\/)?scripts\/dev\.js$/.test(parent.command);
 if(supervised&&parent.cwd!==root)throw Error('The supervisor belongs to another checkout.');
 if(await owner(port)!==pid)throw Error('The listener changed. No signal sent.');
 signal(supervised?server.parent:pid,'SIGTERM');
 for(let i=0;i<24;i++){
  await wait(400);
  if(!await owner(port))return 'Warp Speed stopped. Port '+port+' is free.';
 }
 throw Error('Port '+port+' is still occupied. No process was force killed.');
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
 stopSpeed(Number(process.env.PORT||4317)).then(console.log,e=>{console.error(e.message);process.exitCode=1;});
