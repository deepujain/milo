import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isRepoRemote,pushTarget,fetchedPrompt} from '../lib/push-target.js';

test('a fork PR is pushed to the fork in origin\'s URL form, a same-repository PR to origin', ()=>{
  assert.equal(pushTarget('git@github.com:kubernetes/kubernetes.git','kubernetes/kubernetes','deepujain/kubernetes'),'git@github.com:deepujain/kubernetes.git');
  assert.equal(pushTarget('https://github.com/kubernetes/kubernetes','kubernetes/kubernetes','deepujain/kubernetes'),'https://github.com/deepujain/kubernetes');
  assert.equal(pushTarget('git@github.com:NVIDIA/NemoClaw.git','NVIDIA/NemoClaw','nvidia/nemoclaw'),'origin');
  assert.equal(pushTarget('git@github.com:NVIDIA/NemoClaw.git','NVIDIA/NemoClaw',''),'origin','an unknown head repository is the repository itself');
  assert.equal(pushTarget('git@github.com:someone/fork.git','kubernetes/kubernetes','deepujain/kubernetes'),'','origin is not the repository, so nothing is pushed');
  assert.equal(isRepoRemote('git@github.com:kubernetes/kubernetes.git\n','kubernetes/kubernetes'),true);
  assert.equal(isRepoRemote('git@github.com:kubernetes/kubernetes-sigs.git','kubernetes/kubernetes'),false);
});

test('the agent is told which refs Warp Speed fetched for it, and to not fetch itself', ()=>{
  assert.equal(fetchedPrompt([]),'');
  assert.match(fetchedPrompt([{number:143725,base:'master',sha:'0123456789abcdef'}]),/origin\/master at 0123456789ab for #143725[\s\S]*do not fetch, pull or push/);
});

test('Warp Speed fetches each PR\'s base before the agent starts and pushes to the PR\'s own branch repository', async ()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/await exec\('git',\['-C',d,'fetch','--quiet','--no-tags','origin',p\.baseRefName\]/);
  assert.match(server,/prompt\+=fetchedPrompt\(fetched\);/);
  assert.match(server,/remote=pushTarget\(await git\(d,\['remote','get-url','origin'\]\),pr\.repo,headRepo\);if\(!remote\)continue;/);
  assert.match(server,/\['ls-remote',remote,/);
  assert.match(server,/'push',remote,`HEAD:refs\/heads\/\$\{pr\.headRefName\}`/);
  assert.match(server,/spendingLimit\(run,'',\{ahead:true\}\)/,'a Goal stops before a turn that would pass its dollar limit');
});
