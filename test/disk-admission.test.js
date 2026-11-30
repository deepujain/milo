import test from 'node:test';
import assert from 'node:assert/strict';
import {availableDisk,createDiskAdmission,diskWorkBytes,DISK_RESERVE_BYTES,setDiskHold} from '../lib/disk-admission.js';
import {nextAction,prSignals} from '../public/pr-status.js';

const GiB=2**30,scope=[{repo:'o/r'}],write={command:'goal',scope,paths:['/work']};

test('admission estimates include measured build footprints and all selected worktrees',()=>{
 assert.equal(diskWorkBytes(write),24*GiB,'an unmeasured project gets conservative headroom');
 assert.equal(diskWorkBytes({readOnly:true}),GiB/4);
 const measured={projects:[{repo:'O/R',checkout:GiB,trees:[{bytes:40*GiB},{bytes:2*GiB}]}]};
 assert.equal(diskWorkBytes(write,measured),50*GiB);
 assert.equal(diskWorkBytes({...write,prs:[{repo:'o/r'},{repo:'o/r'}]},measured),100*GiB);
 assert.ok(diskWorkBytes({...write,readOnly:true,issueTask:'discover'},measured)>=50*GiB,'do not pick new work that cannot fit later');
});

test('an existing PR reserves additional growth without inheriting another PR build',()=>{
 const measured={projects:[{repo:'o/r',checkout:GiB,trees:[{number:7,bytes:2*GiB},{number:8,bytes:80*GiB}]}]};
 const repair={...write,prs:[{repo:'o/r',number:7}]};
 assert.equal(diskWorkBytes(repair,measured),12*GiB);
 assert.equal(diskWorkBytes({...repair,prs:[...repair.prs,{repo:'o/r',number:8}]},measured),32*GiB,'sum each PR additional growth, with a 12 GiB floor');
 assert.equal(diskWorkBytes({...repair,prs:[{repo:'o/r',number:9}]},measured),100*GiB,'a new tree keeps full build headroom');
 assert.equal(diskWorkBytes({...repair,testing:true},measured),100*GiB,'before/after testing can build fresh trees');
 assert.equal(diskWorkBytes({...write,command:'launch',issueTask:'implement',issueUrls:['https://github.com/o/r/issues/9']},measured),100*GiB);
});

test('local improvement keeps the system reserve without charging for downstream builds',async()=>{
 const maintenance={command:'learn',selfApply:true,scope:[{repo:'warpspeed/engine'}]};
 assert.equal(diskWorkBytes(maintenance),2*GiB);
 let free=24*GiB;const guard=createDiskAdmission({probe:async()=>free});
 await guard.reserve('maintenance',maintenance);guard.release('maintenance');
 free=21*GiB;await assert.rejects(guard.reserve('too-full',maintenance),e=>e.diskHold);
});

test('a deferred large job does not block a smaller repair or misstate its required space',async()=>{
 const measured={projects:[{repo:'o/r',checkout:GiB,trees:[{number:7,bytes:GiB},{number:8,bytes:80*GiB}]}]};
 const guard=createDiskAdmission({probe:async()=>44*GiB,measurements:async()=>measured});
 await assert.rejects(guard.reserve('large',{...write,prs:[{repo:'o/r',number:9}]}),/100.0 GiB/);
 assert.equal(guard.status.blocked,false,'other repairs have enough space');
 assert.equal(guard.status.deferred.length,1);
 await guard.reserve('small',{...write,prs:[{repo:'o/r',number:7}]});
 assert.equal(guard.status.reservedBytes,12*GiB);
 assert.deepEqual(guard.status.reservations[0].prs,[{repo:'o/r',number:7}]);
 await assert.rejects(guard.reserve('another',{...write,prs:[{repo:'o/r',number:8}]}),e=>/20.0 GiB of additional/.test(e.message)&&!/100.0 GiB/.test(e.message));
 guard.release('small');assert.equal(guard.status.reservations.length,0);
});

test('disk holds belong to Warp, preserve failing CI, and clear on recovery or head change',()=>{
 const pr={state:'OPEN',headRefOid:'head',statusCheckRollup:[{name:'test',status:'COMPLETED',conclusion:'FAILURE'}]};
 const entry={state:'waiting',owner:'upstream'};
 setDiskHold(pr,entry,new Error('Need disk space'));
 assert.equal(entry.owner,'warpspeed');assert.equal(entry.state,'held');
 assert.equal(nextAction(pr).owner,'Warp Speed');assert.equal(prSignals(pr).ci.failed,1);
 assert.equal(nextAction({...pr,headRefOid:'new'}).label,'Investigate CI failures');
 setDiskHold(pr,entry);assert.equal(pr.executionHold,undefined);assert.equal(entry.diskHold,undefined);
 assert.equal(nextAction(pr).label,'Investigate CI failures');
});

test('Shepherd can diagnose a failed PR while another repair holds the available build headroom',async()=>{
 const measured={projects:[{repo:'o/r',checkout:GiB,trees:[{number:7,bytes:GiB},{number:8,bytes:GiB}]}]};
 const guard=createDiskAdmission({probe:async()=>40*GiB,measurements:async()=>measured});
 await guard.reserve('active',{...write,prs:[{repo:'o/r',number:7}]});
 const waiting={...write,prs:[{repo:'o/r',number:8}]};
 await assert.rejects(guard.reserve('waiting',waiting),e=>e.diskHold);
 await guard.check({...waiting,command:'read',readOnly:true});
 assert.equal(guard.status.reservedBytes,12*GiB,'diagnosis cannot borrow or replace the running repair claim');
 await assert.rejects(guard.reserve('waiting',waiting),e=>e.diskHold,'an actual repair must still pass full admission');
});

test('external jobs reserve build space on their drive while preserving internal log headroom',async()=>{
 let local=64*GiB,external=500*GiB;
 const guard=createDiskAdmission({probe:async paths=>paths.includes('/external')?external:local,paths:()=>['/internal']});
 const spec={...write,volume:'drive-id',workPaths:['/external'],paths:['/external']};
 await guard.reserve('external',spec);
 assert.equal(guard.status.reservedBytes,12*GiB,'only temporary files and logs are reserved internally');
 assert.equal(guard.status.reservations[0].bytes,24*GiB);
 await guard.reserve('local',write);assert.equal(guard.status.reservedBytes,36*GiB);
 guard.release('local');local=20*GiB;
 await assert.rejects(guard.reserve('logs-full',spec),/internal disk/);
 local=44*GiB;external=30*GiB;
 await assert.rejects(guard.reserve('external-full',spec),e=>e.diskHold);
 guard.release('external');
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
