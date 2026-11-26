import test from 'node:test';
import assert from 'node:assert/strict';
import {availableDisk,createDiskAdmission,diskWorkBytes,DISK_RESERVE_BYTES} from '../lib/disk-admission.js';

const GiB=2**30,scope=[{repo:'o/r'}],write={command:'goal',scope,paths:['/work']};

test('admission estimates include measured build footprints and all selected worktrees',()=>{
 assert.equal(diskWorkBytes(write),24*GiB,'an unmeasured project gets conservative headroom');
 assert.equal(diskWorkBytes({readOnly:true}),GiB/4);
 const measured={projects:[{repo:'O/R',checkout:GiB,trees:[{bytes:40*GiB},{bytes:2*GiB}]}]};
 assert.equal(diskWorkBytes(write,measured),50*GiB);
 assert.equal(diskWorkBytes({...write,prs:[{repo:'o/r'},{repo:'o/r'}]},measured),100*GiB);
 assert.ok(diskWorkBytes({...write,readOnly:true,issueTask:'discover'},measured)>=50*GiB,'do not pick new work that cannot fit later');
});

test('simultaneous starts cannot reserve the same free space; release and a later disk recovery unblock work',async()=>{
 let free=60*GiB;
 const guard=createDiskAdmission({probe:async()=>free});
 const results=await Promise.allSettled([guard.reserve('one',write),guard.reserve('two',write)]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
 const error=results.find(x=>x.status==='rejected').reason;
 assert.equal(error.busy,true);assert.equal(error.diskHold,true);assert.equal(error.status,507);
 assert.equal(guard.status.reservedBytes,24*GiB);
 const winner=results[0].status==='fulfilled'?'one':'two';guard.release(winner);
 await guard.reserve('after-release',write);guard.release('after-release');
 free=DISK_RESERVE_BYTES+GiB;
 await assert.rejects(guard.reserve('low',write),e=>e.diskHold&&/disk space/i.test(e.message));
 assert.equal(guard.status.reservedBytes,0);
 free=80*GiB;await guard.reserve('recovered',write);
 assert.equal(guard.status.blocked,false);guard.release('recovered');
});

test('unknown capacity fails closed without leaking a reservation',async()=>{
 const guard=createDiskAdmission({probe:async()=>{throw new Error('EACCES');}});
 await assert.rejects(guard.reserve('no-read',write),e=>e.diskHold&&/could not be checked/i.test(e.message));
 assert.equal(guard.status.freeBytes,null);assert.equal(guard.status.reservedBytes,0);
});

test('capacity uses writable available blocks, checks every volume and handles a not-yet-created workspace',async()=>{
 const calls=[];
 const bytes=await availableDisk(['/new/work','/other'],{statfs:async path=>{
  calls.push(path);
  if(path==='/new/work')throw Object.assign(new Error('missing'),{code:'ENOENT'});
  return {bavail:path==='/other'?5:10,bfree:100,bsize:GiB};
 }});
 assert.equal(bytes,5*GiB);assert.deepEqual(calls,['/new/work','/new','/other']);
});
