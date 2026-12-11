// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* QA standing of an issue from its GitHub labels. NemoClaw's QA team files bugs as `NV QA`, marks the ones that stop
   nightly testing `QA Test Blocker`, and proposes release blockers as `Recommended Blocker`. Only the strongest shows. */
const TIERS=[
  ['test-blocker','QA test blocker',/^qa test blocker$/i],
  ['release-blocker','Release blocker',/^recommended blocker$/i],
  ['filed','QA filed',/^nv qa$/i],
];

export function qaStanding(labels=[]){
  const names=labels.map(l=>String(typeof l==='string'?l:l?.name||'')).filter(Boolean);
  const hit=TIERS.find(([,,re])=>names.some(n=>re.test(n)));
  if(!hit)return null;
  return {tier:hit[0],label:hit[1],labels:names.filter(n=>TIERS.some(([,,re])=>re.test(n)))};
}

/* One GraphQL read for up to twenty issues of one repository. */
export function qaQuery(repo,numbers){
  const [owner,name]=String(repo).split('/');
  const fields=numbers.map(n=>`i${n}:issue(number:${n}){number labels(first:30){nodes{name}}}`).join(' ');
  return `query{repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){${fields}}}`;
}

export function qaFromResponse(data){
  const out={};
  for(const node of Object.values(data?.data?.repository||{})){
    if(!node?.number)continue;
    out[node.number]=qaStanding((node.labels?.nodes||[]).map(x=>x.name));
  }
  return out;
}
