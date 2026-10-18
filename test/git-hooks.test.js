import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseHookConfig, gitHooks } from '../lib/git-hooks.js';

const CONFIG=`default_stages:
  - pre-commit # stage-less hooks run while committing
repos:
  - repo: local
    hooks:
      - id: oxlint
        name: Oxlint
      - id: shfmt
        stages: [pre-commit]
  - repo: https://github.com/alessandrojcm/commitlint-pre-commit-hook
    hooks:
      - id: commitlint
        stages: [commit-msg]
  - repo: local
    hooks:
      - id: tsc-cli
        name: "TypeScript (CLI)"
        stages:
          - push
      - id: stale-dist-check
        stages: [post-merge, post-checkout]
`;

test('hooks are read by stage, with default_stages for stage-less hooks and legacy stage names mapped', () => {
  assert.deepEqual(parseHookConfig(CONFIG),[
    {id:'oxlint',name:'Oxlint',stages:['pre-commit']},
    {id:'shfmt',stages:['pre-commit']},
    {id:'commitlint',stages:['commit-msg']},
    {id:'tsc-cli',name:'TypeScript (CLI)',stages:['pre-push']},
    {id:'stale-dist-check',stages:['post-merge','post-checkout']},
  ]);
  assert.deepEqual(parseHookConfig('repos:\n  - repo: local\n    hooks:\n      - id: a\n'),[{id:'a',stages:['pre-commit']}],'without default_stages a hook runs at commit');
});

test('the config is read at the PR head; a repository without one is false, an unreadable one null', async () => {
  const calls=[];
  const found=await gitHooks(async a=>{calls.push(a.at(-1));return CONFIG;},'o/r','abc');
  assert.equal(found.file,'.pre-commit-config.yaml');
  assert.equal(found.hooks.length,5);
  assert.deepEqual(calls,['repos/o/r/contents/.pre-commit-config.yaml?ref=abc']);
  assert.equal(await gitHooks(async()=>{throw new Error('HTTP 404: Not Found');},'o/r','abc'),false);
  assert.equal(await gitHooks(async()=>{throw new Error('HTTP 500');},'o/r','abc'),null);
});

test('Commit and Push stations carry the hooks git runs at each, with no PR station or marker', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const HOOK_STAGES=\[\['pre-commit','Pre-commit hooks','l-commit',JS\.commit\],\['commit-msg','Commit message hooks','l-commit',JS\.commit\],\['post-commit','Post-commit hooks','l-commit',JS\.commit\],\['pre-push','Pre-push hooks','l-push',JS\.push\]\]/);
  assert.match(app,/r\.id==='signatures'\?JS\.commit:\['merge','pull-ref','push-hooks'\]\.includes\(r\.id\)\?JS\.push:/,'signatures belong to Commit; mergeability and the pull ref to Push');
  assert.doesNotMatch(app,/jl-pr-flag/,'there is no PR opened marker');
  assert.match(app,/ if\(landed\(pr\)\|\|s\.merged\)return \{\.\.\.base,station:JS\.main/,'a maintainer-landed close reaches Land in Live');
  assert.match(app,/if\(pr\.state!=='CLOSED'\|\|landed\(pr\)\|\|/,'and is not listed as closed without merging');
  assert.match(app,/<i class="jl-par" style="left:calc\(\$\{stationX\(parShown\(\)\[0\]\)\}/,'CI, Images and CodeRabbit, as far as the project uses them, sit in one bracket that says they run together');
  assert.match(app,/if\(!forked&&p\.u\*JL_SPAN>=JS\.push\)\{forked=true;jlFork\(/,'leaving Push fans sparks out to all three at once');
  assert.match(app,/const arcs=isLive\?\[\]:m\.arcs;/,'Live draws no arrows back to Repair; the demos keep theirs');
  assert.doesNotMatch(app,/\['pr','PR','pushed'\]/,'there is no PR station');
  assert.doesNotMatch(app,/'Pre-commit','checks/,'local checks are lanes at Repair, not a station of their own');
  assert.match(app,/const JS=\{issue:0,change:1,local:1,commit:2,/);
  assert.match(app,/const locals=localLanes\(last,pr\)\.filter\(l=>l\.word!=='no record'\)/,'checks Pulsar has no record of are left out of Live');
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/hooks:facts\.hooks\?\?null/,'the stored readiness carries the hook config to the browser');
});
