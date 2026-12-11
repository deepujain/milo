// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtemp,realpath,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {GIT_CONFIG_PROBE_RULE,withGitConfigProbes} from '../lib/git-hooks.js';

test('the profile adapter preserves deny-default isolation and only adds Git probe metadata',()=>{
 const original='(version 1)\n(deny default)\n(allow process-exec)\n';
 const corrected=withGitConfigProbes(original);
 assert.ok(corrected.startsWith(original));
 assert.equal(corrected.split(GIT_CONFIG_PROBE_RULE).length,2);
 assert.equal(withGitConfigProbes(corrected),corrected);
 assert.match(GIT_CONFIG_PROBE_RULE,/file-read-metadata file-test-existence/);
 assert.doesNotMatch(GIT_CONFIG_PROBE_RULE,/file-read-data|file-read\*|file-write|network/);
 assert.throws(()=>withGitConfigProbes('(version 1)\n(allow default)\n'),/deny-default/);
});

test('real macOS Git survives sanitized GIT variables while existing files and credentials stay denied',{skip:process.platform!=='darwin'},async t=>{
 const dir=await realpath(await mkdtemp(join(tmpdir(),'warp-hook-git-')));
 const secrets=await realpath(await mkdtemp(join(tmpdir(),'warp-hook-secret-')));
 t.after(()=>Promise.all([rm(dir,{recursive:true,force:true}),rm(secrets,{recursive:true,force:true})]));
 const secret=join(secrets,'credential');await writeFile(secret,'fixture-secret');
 const git='/Library/Developer/CommandLineTools/usr/bin/git';
 const env={PATH:'/usr/bin:/bin',HOME:dir,TMPDIR:dir,LANG:'C'}; // Deliberately no GIT_* controls.
 execFileSync(git,['init','--quiet','--template=',dir],{env});
 execFileSync(git,['-C',dir,'-c','user.name=Fixture','-c','user.email=f@example.test','-c','commit.gpgsign=false','commit','--allow-empty','-m','Fixture'],{env});
 const head=execFileSync(git,['-C',dir,'rev-parse','HEAD'],{env,encoding:'utf8'}).trim();
 const original=`(version 1)
(deny default)
(import "dyld-support.sb")
(allow process-fork process-exec sysctl-read)
(allow file-read* file-map-executable (subpath "/System") (subpath "/usr") (subpath "/bin") (subpath "/Library/Developer/CommandLineTools") (subpath ${JSON.stringify(dir)}))
(allow file-read-metadata file-test-existence (path-ancestors ${JSON.stringify(dir)}))
(allow file-write* (subpath ${JSON.stringify(dir)}))
(allow file-read* file-write-data (literal "/dev/null"))
`;
 const before=join(dir,'before.sb'),after=join(dir,'after.sb');
 await writeFile(before,original);
 // Exercise the public tool workers receive, not just the rule builder.
 execFileSync(process.execPath,[new URL('../scripts/ws-hook-isolation.mjs',import.meta.url).pathname,before,after]);
 assert.equal(await readFile(before,'utf8'),original);
 assert.equal(await readFile(after,'utf8'),withGitConfigProbes(original));
 const isolated=(profile,tool,args)=>spawnSync('/usr/bin/sandbox-exec',['-f',profile,tool,...args],{env,cwd:dir,encoding:'utf8'});
 const failed=isolated(before,git,['rev-parse','--verify','HEAD']);
 assert.equal(failed.status,128);
 assert.match(failed.stderr,/gitconfig.*Operation not permitted/);
 const fixed=isolated(after,git,['rev-parse','--verify','HEAD']);
 assert.equal(fixed.status,0,fixed.stderr);
 assert.equal(fixed.stdout.trim(),head);
 for(const path of [secret,'/private/etc/hosts']){
  const denied=isolated(after,'/bin/cat',[path]);
  assert.notEqual(denied.status,0,path);
  assert.match(denied.stderr,/Operation not permitted|Permission denied/);
  assert.doesNotMatch(denied.stdout,/fixture-secret/);
 }
 assert.notEqual(isolated(after,'/usr/bin/touch',[join(secrets,'new')]).status,0);
 const command=[new URL('../scripts/ws-hook-isolation.mjs',import.meta.url).pathname,before,after];
 execFileSync(process.execPath,command,{stdio:'pipe'}); // A resumed worker may already have created the same profile.
 await writeFile(after,'existing different profile');
 assert.throws(()=>execFileSync(process.execPath,command,{stdio:'pipe'}),/EEXIST/,'the tool never overwrites another profile');
 assert.equal(await readFile(after,'utf8'),'existing different profile');
});
