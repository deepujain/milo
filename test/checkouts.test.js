import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {resolveCheckout} from '../lib/checkouts.js';
test('discovers existing linked worktrees by upstream without cloning or changing files',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pulsar-checkout-'));
 try{
  const work=join(dir,'worktrees','inspect-ai','inspect_ai');await mkdir(work,{recursive:true});await writeFile(join(work,'.git'),'gitdir: elsewhere');
  const calls=[];
  const exec=async(cmd,args)=>{calls.push([cmd,args]);assert.equal(cmd,'git');if(args.at(-1)==='upstream')return {stdout:'https://github.com/UKGovernmentBEIS/inspect_ai.git\n'};throw Error('no origin');};
  const result=await resolveCheckout({repo:'UKGovernmentBEIS/inspect_ai',dataDir:join(dir,'state'),searchRoots:[dir],exec});
  assert.equal(result.directory,await realpath(work));assert.equal(result.remote,'upstream');assert.equal(calls.length,1);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('does not silently replace an explicitly configured mismatched checkout',async()=>{
 await assert.rejects(resolveCheckout({repo:'owner/repo',configured:tmpdir(),dataDir:tmpdir(),exec:async()=>({stdout:'https://github.com/other/repo'})}),/Configured checkout/);
 await assert.rejects(resolveCheckout({repo:'owner/repo',configured:tmpdir(),saved:true,dataDir:tmpdir(),exec:async()=>({stdout:'https://github.com/other/repo'})}),/Configured checkout/,'a saved folder that exists but points elsewhere still stops');
});
test('a saved checkout deleted by cleanup is found again or cloned fresh',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pulsar-checkout-'));
 try{
  const gone=join(dir,'worktrees','inspect-ai','inspect_ai'),notes=[],calls=[];
  const exec=async(cmd,args)=>{calls.push(cmd);if(cmd==='gh'){await mkdir(args[3],{recursive:true});return {stdout:''};}if(args[0]==='-C'&&args[1].includes('checkouts')&&args.at(-1)==='origin')return {stdout:'https://github.com/UKGovernmentBEIS/inspect_ai.git'};throw Error('no remote');};
  await assert.rejects(resolveCheckout({repo:'UKGovernmentBEIS/inspect_ai',configured:gone,dataDir:join(dir,'state'),searchRoots:[],exec}),/Configured checkout/,'an explicit override is never replaced');
  const result=await resolveCheckout({repo:'UKGovernmentBEIS/inspect_ai',configured:gone,saved:true,dataDir:join(dir,'state'),searchRoots:[],exec,onProgress:m=>notes.push(m)});
  assert.match(result.directory,/checkouts\/ukgovernmentbeis--inspect_ai$/);assert.ok(calls.includes('gh'));
  assert.match(notes[0],/no longer exists/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
