// SPDX-License-Identifier: Apache-2.0

// Some managed shells deny even localhost. Exchange only signed registration
// identifiers in a private directory in Milo's local workspace. Commands still run in the shim's
// sandbox. Neither side reads command text, paths or PIDs from the other.
import {createHmac,randomUUID} from 'node:crypto';
import {mkdir,open,stat,unlink,readdir,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

// Version 1 put the channel beside external build files, outside the
// writable roots of some managed agents.
export const COMMAND_MAILBOX_VERSION=2;
const beatMs=1000,leaseMs=15000;
const sign=(ticket,run,id)=>createHmac('sha256',ticket).update(run+'|'+id).digest('hex');
const remove=file=>unlink(file).catch(()=>{});
const fresh=async file=>{
 const info=await stat(file).catch(()=>null);
 return info?.isFile()&&Date.now()-info.mtimeMs<leaseMs;
};

// Each side touches only the handle it created. A dead peer cannot leave
// a validation clock running or an orphaned build alive indefinitely.
function heartbeat(handle,peer,lost){
 let checking=false;
 const timer=setInterval(async()=>{
  if(checking)return;
  checking=true;
  try{
   const now=new Date();
   await handle.utimes(now,now);
   if(!await fresh(peer))lost();
  }catch{lost();}
  finally{checking=false;}
 },beatMs);
 timer.unref();
 return ()=>{clearInterval(timer);void handle.close().catch(()=>{});};
}

export async function commandMailbox({scratch,run,ticket,active,claim}){
 const dir=join(scratch,'.commands-'+randomUUID());
 await mkdir(dir,{mode:0o700});
 const seen=new Set(),leases=new Map();
 let closed=false;
 async function accept(name){
  const match=/^([a-f0-9]{64})\.([a-f0-9-]{36})\.([a-f0-9]{64})$/.exec(name);
  if(!match||closed)return;
  const [,key,nonce,mac]=match;
  if(sign(ticket,run,key+'.'+nonce)!==mac)return;
  const file=join(dir,name),ack=file+'.ok';
  let stop,release,finished=false;
  function finish(){
   if(finished)return;
   finished=true;
   stop?.();release?.();leases.delete(name);
   void remove(ack);
  }
  try{
   if(!await fresh(file)||closed||!active())return;
   release=claim(run,key,finish);
   if(!release){await (await open(file+'.busy','wx',0o600)).close();return;}
   leases.set(name,finish);
   const handle=await open(ack,'wx',0o600);
   if(finished||closed||!active()){
    await handle.close();await remove(ack);finish();return;
   }
   stop=heartbeat(handle,file,finish);
  }catch{finish();}
 }
 // Directory watches can fail with EMFILE in Mac sandboxes. Check only
 // this run's small directory, and never admit a cancelled request twice.
 let scanning=false,lastChange;
 const poll=setInterval(async()=>{
  if(scanning||closed)return;
  scanning=true;
  try{
   const {mtimeNs}=await stat(dir,{bigint:true});
   if(lastChange===mtimeNs)return;
   lastChange=mtimeNs;
   const files=new Set(await readdir(dir));
   for(const name of seen)if(!files.has(name)){
    leases.get(name)?.();seen.delete(name);
   }
   for(const name of files)if(!seen.has(name)){
    seen.add(name);void accept(name);
   }
  }catch{close();}
  finally{scanning=false;}
 },500);
 poll.unref();
 function close(){
  if(closed)return;
  closed=true;clearInterval(poll);
  for(const finish of leases.values())finish();
  void rm(dir,{recursive:true,force:true}).catch(()=>{});
 }
 return {dir,close};
}

export async function registerByFile(env,onLost,key){
 const id=key+'.'+randomUUID();
 const file=join(env.MILO_POOL_DIR,id+'.'+sign(env.MILO_POOL_TICKET,env.MILO_RUN,id));
 const handle=await open(file,'wx',0o600);
 let stop,closed=false;
 function release(){
  if(closed)return;
  closed=true;
  if(stop)stop();else void handle.close().catch(()=>{});
  void remove(file);
 }
 try{
  const deadline=Date.now()+5000;
  do{
   if(await fresh(file+'.ok')){
    stop=heartbeat(handle,file+'.ok',()=>{if(!closed){release();onLost();}});
    return release;
   }
   if(await fresh(file+'.busy')){
    await remove(file+'.busy');
    throw Error('This command is already running for this agent.');
   }
   await sleep(40);
  }while(Date.now()<deadline);
  throw Error('Worker did not confirm local command registration.');
 }catch(e){release();throw e;}
}
