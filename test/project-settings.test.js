// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setProjectMode } from '../lib/projects.js';

const registry = [
  '| Project | Repository | Milo target/cap | Live upstream per-author cap | Evidence |',
  '| --- | --- | ---: | --- | --- |',
  '| ts-mono | meridianlabs-ai/ts-mono | 0 new; repair only | Unknown | Cold vault, user decision 2026-09-25: former target 10 inactive; excluded from Train/Launch; repair existing active PRs only. |',
  '| OpenClaw | openclaw/openclaw | 5 | 20 | User decision 2026-11-17: new contributions restored. |',
].join('\n');
const row = (text, repo) => text.split('\n').find(l => l.includes(repo));

test('repair only keeps the slots for when the project contributes again', () => {
  const out = setProjectMode(registry, 'openclaw/openclaw', { mode: 'repair', cap: 7 }, '2026-11-17');
  assert.equal(row(out, 'openclaw/openclaw'), '| OpenClaw | openclaw/openclaw | 7; repair only | 20 | Repair only, set by the user 2026-11-17. User decision 2026-11-17: new contributions restored. |');
});

test('contributing again drops every repair-only note, so nothing still reads as repair only', () => {
  const out = setProjectMode(registry, 'meridianlabs-ai/ts-mono', { mode: 'contribute', cap: 8 }, '2026-11-17');
  assert.equal(row(out, 'ts-mono'), '| ts-mono | meridianlabs-ai/ts-mono | 8 | Unknown | Settings changed by the user 2026-11-17. |');
  assert.doesNotMatch(row(out, 'ts-mono'), /repair only|cold vault/i);
});

test('pausing keeps the project on the dashboard', () => {
  const out = setProjectMode(registry, 'openclaw/openclaw', { mode: 'paused', cap: 5 }, '2026-11-17');
  assert.match(row(out, 'openclaw/openclaw'), /\| untracked \| 20 \| Dashboard visible\. Contributions paused by the user 2026-11-17\./);
  assert.equal(setProjectMode(registry, 'nobody/else', { mode: 'paused', cap: 5 }), null);
});

test('the Settings tab sets the mode and the slots up to the project\'s own per-author limit', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const server = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  const lib = readFileSync(new URL('../lib/projects.js', import.meta.url), 'utf8');
  assert.match(app, /tabs\.push\(\['settings','settings','Settings',/);
  assert.match(app, /segmented\('projectMode',\[\['contribute','Contribute'\],\['repair','Repair only'\],\['paused','Paused'\]\],mode\)/);
  assert.match(app, /const mode=projectMode\(p\),max=p\.upstreamCap\|\|20,/);
  assert.match(server, /const max=project\.upstreamCap\|\|20,/, 'the server refuses more slots than the project allows');
  assert.match(lib, /upstreamCap:\/\^\\d\+\$\/\.test\(cells\[4\]\)\?Number\(cells\[4\]\):null/);
  assert.match(lib, /repairOnly:old\?old\.repairOnly:/, 'the project list decides repair only once the project has a row');
});

test('the Review tab shows only where you review, NemoClaw by default, and Settings can turn it on or off', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const server = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(app, /const REVIEWS_DEFAULT=\/\^NVIDIA\\\/NemoClaw\$\/i;/);
  assert.match(app, /base\.reviewTab\?\?REVIEWS_DEFAULT\.test/);
  assert.match(app, /if\(p&&reviewsOn\(p\)\)tabs\.push\(\['review',/);
  assert.match(app, /segmented\('projectReviews',\[\['on','On'\],\['off','Off'\]\]/);
  assert.match(server, /project\.reviewTab=on;if\(!on\)project\.reviewMode='off';/, 'turning reviews off also stops automatic reviews');
});

test('runtime queue settings override bootstrap pause prose without waiving upstream or run permissions',async()=>{
 const {queueSettingsText,setContributionCap}=await import('../lib/projects.js');
 const scope=[{repo:'owner/project',contributionPaused:false,repairOnly:false,contributionLimit:5}];
 const text=queueSettingsText(scope);
 assert.match(text,/"mode":"Contribute","openPRTarget":5/);assert.match(text,/supersede stale local bootstrap text/);assert.match(text,/Upstream repository restrictions/);assert.match(text,/read-only requirements/);
 assert.match(queueSettingsText([{...scope[0],contributionPaused:true}]),/"mode":"Paused"/);
 assert.match(queueSettingsText([{...scope[0],repairOnly:true}]),/"mode":"Repair only"/);
 assert.match(queueSettingsText([{...scope[0],upstreamCap:3}]),/"openPRTarget":3/);
 assert.equal(queueSettingsText([{repo:'owner/project'}]),'','unknown mode is not an authorization');
 const old='| Project | owner/project | untracked | Unknown | Dashboard visible; contributions paused. Upstream requires assignment. |';
 const on=setContributionCap(old,'owner/project',5,'2026-11-22');
 assert.doesNotMatch(on,/contributions paused/i);assert.match(on,/Upstream requires assignment/);
});

test('Contribute releases a borrowed project before Resume can see the new mode', async () => {
  const src = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  const discovery = src.slice(src.indexOf('async function discover('), src.indexOf('// Live reads stop following'));
  const project = {id:'a', repo:'o/a', queueTracked:true, repairOnly:true, contributionPaused:false};
  const state = {
    projects:[project], runs:[], monitor:{pausedProjects:['other']},
    borrowedPaused:{a:{repairs:true, hadMonitorPaused:true}},
  };
  const snapshots = [];
  const deps = {
    root:'.', join:()=>'.', store:{state,save(){}}, libraryArrivals:()=>({}),
    discoverProjects:async()=>[project],
    broadcast:()=>snapshots.push(Boolean(state.borrowedPaused.a)),
  };
  const discover = Function(...Object.keys(deps), discovery+';return discover;')(...Object.values(deps));
  project.contributionLimit = 5;
  await discover();
  assert.equal(snapshots[0], true, 'changing only the cap keeps the repair restriction');
  project.repairOnly = false;
  await discover();
  assert.equal(state.catalog.error, null);
  assert.equal(snapshots[1], false, 'a manual launch must work immediately, before the next pool tick');
  assert.deepEqual(state.monitor.pausedProjects, ['other'], 'an independent pause is preserved');
  await discover();
  assert.deepEqual(state.borrowedPaused, {}, 'the next refresh cannot restore the old pause');
});
