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
});
