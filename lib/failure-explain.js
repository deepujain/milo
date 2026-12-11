// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {latestChecks} from '../public/pr-status.js';

const FAILED=['FAILURE','ERROR','TIMED_OUT','CANCELLED','STARTUP_FAILURE'];
const MAX_CHECKS=12;

export function failingChecks(pr){
  return latestChecks(pr.statusCheckRollup).filter(c=>FAILED.includes(c.conclusion||c.state||'')).map(c=>({
    name:c.name||c.context||'',workflow:c.workflowName||'',url:c.detailsUrl||c.targetUrl||'',status:Boolean(c.context&&!c.name),
  }));
}

// How the same check looks on the base branch head: failing, passing, pending, or not run there at all.
export function mainState(results){
  if(!results.length)return 'not-run';
  const s=results.map(r=>String(r).toUpperCase());
  if(s.some(x=>FAILED.includes(x)))return 'failing';
  if(s.some(x=>['QUEUED','IN_PROGRESS','PENDING','WAITING','REQUESTED'].includes(x)))return 'pending';
  return 'passing';
}

// How a check that the base branch never runs did on other recent PRs into the same base. One failure among passes is
// noise; failing on a third or more of them means the cause is likely outside this PR.
export function peerState(p){
  if(!p||p.passed+p.failed<3)return null;
  if(p.failed>=Math.max(2,Math.ceil((p.passed+p.failed)/3)))return 'failing';
  return p.failed<=1?'passing':null;
}

/* Whether another Repair is worth running. Evidence, strongest first: the same checks failing on the base branch, the last
   Repair's verdict on this exact head, and checks that pass on the base branch (so this PR likely broke them). */
export function failureVerdict({checks,agent,head,pullRef=null,base='main'}){
  if(pullRef&&head&&pullRef!==head)return {worth:'no',title:'GitHub is testing an older commit',text:`GitHub's pull ref for this PR still points at ${pullRef.slice(0,7)}, not the pushed head ${head.slice(0,7)}. CI checks out that ref, sees the mismatch and fails, so these failures say nothing about the code and a Repair cannot fix them. Close and reopen the PR, or push a new commit, so GitHub refreshes the ref and reruns CI on the real head.`};
  const onMain=s=>checks.filter(c=>c.main===s);
  const failingMain=onMain('failing'),passingMain=onMain('passing'),judged=agent&&agent.head===head?agent:null;
  const peers=s=>checks.filter(c=>c.main==='not-run'&&peerState(c.peers)===s),failingPeers=peers('failing'),passingPeers=peers('passing');
  const tally=list=>list.map(c=>`${c.name} (${c.peers.passed} of ${c.peers.passed+c.peers.failed})`).join(', ');
  // A repair already made on this commit but stopped before pushing is not helped by making it again.
  if(judged?.outcome==='local'&&['comment','wait-maintainer','wait-upstream'].includes(judged.next))return {worth:'no',title:'Repaired locally, but it cannot be pushed yet',text:`The last Repair fixed this exact commit locally and stopped before pushing. ${judged.reason||''} Another Repair redoes that work and stops at the same point until the blocker is cleared.`.trim()};
  const upstream=judged&&['wait-upstream','wait-maintainer'].includes(judged.next);
  const names=list=>list.map(c=>c.name).join(', '),verb=(list,one,many)=>list.length===1?one:many;
  const gates=onMain('gate');
  if(gates.length&&gates.length===checks.length){
    const t=`${names(gates)} reviewed this exact commit and reported blocking findings. The build and tests are not what failed. Read the gate's findings and repair them.`;
    return judged?.next==='comment'?{worth:'no',title:'A review gate failed and needs a decision',text:`${t} The last Repair stopped because the findings conflict with earlier review direction, so a maintainer must choose before more code changes.`}
      :{worth:'yes',title:'A review gate failed',text:t};
  }
  if(checks.length&&failingMain.length===checks.length)return {worth:'no',title:'Another Repair is unlikely to help',text:`Every failing check also fails on the base branch right now, so the cause is outside this PR. Wait for the base branch to be fixed, or ask a maintainer whether these checks block the PR.`};
  if(upstream&&!passingMain.length)return {worth:'no',title:'Another Repair is unlikely to help',text:`The last Repair already worked on this exact commit and judged the remaining failures to be outside the PR.${failingMain.length?` ${names(failingMain)} also ${verb(failingMain,'fails','fail')} on the base branch.`:''}`};
  if(passingMain.length&&upstream)return {worth:'maybe',title:'Check before repairing',text:`The last Repair judged the failures to be outside the PR, but ${names(passingMain)} ${verb(passingMain,'passes','pass')} on the base branch. Read those logs; repair only if they point at this PR's changes.`};
  if(!passingMain.length&&checks.length&&failingMain.length+failingPeers.length===checks.length&&failingPeers.length)return {worth:'no',title:'Other PRs fail these too',text:`${names(failingPeers)} ${verb(failingPeers,'fails','fail')} on other recent PRs into ${base} as well${failingMain.length?`, and ${names(failingMain)} ${verb(failingMain,'fails','fail')} on ${base} itself`:''}, so the cause is likely outside this PR: a flaky check or a break upstream. Ask in the project channel before repairing.`};
  if(!passingMain.length&&passingPeers.length&&!upstream)return {worth:'yes',title:'Worth a Repair',text:`${base} does not run ${verb(passingPeers,'this check','these checks')}, but ${verb(passingPeers,'it passes','they pass')} on other recent PRs into ${base}: ${tally(passingPeers)} passed. This PR most likely caused ${verb(passingPeers,'the failure','them')}.${failingPeers.length?` ${names(failingPeers)} also ${verb(failingPeers,'fails','fail')} on other PRs; ${verb(failingPeers,'that is','those are')} likely not this PR's.`:''}`};
  if(passingMain.length)return {worth:'yes',title:'Worth a Repair',text:`${names(passingMain)} ${verb(passingMain,'passes','pass')} on the base branch but ${verb(passingMain,'fails','fail')} here, so this PR most likely caused ${verb(passingMain,'it','them')}.${failingMain.length?` ${names(failingMain)} also ${verb(failingMain,'fails','fail')} on the base branch; ${verb(failingMain,'that is','those are')} not this PR's to fix.`:''}`};
  return {worth:'maybe',title:'Not clear from CI alone',text:`The base branch does not run these checks, so Warp Speed cannot tell whether this PR caused them. Open the failing logs; repair only if they point at this PR's changes.${failingMain.length?` ${names(failingMain)} also ${verb(failingMain,'fails','fail')} on the base branch.`:''}`};
}

// What the author did on the PR: their own non-merge commit headlines, oldest first, without repeats.
export function prCommitHeadlines(commits,login){
  const seen=new Set();
  return commits.filter(c=>c.parents<2&&(!login||!c.login||c.login===login)&&!/^merge\b/i.test(c.headline)).map(c=>c.headline.trim())
    .filter(h=>h&&!seen.has(h.toLowerCase())&&seen.add(h.toLowerCase())).slice(-10);
}

export async function explainFailure(pr,gh,{agent=pr.agentNext||null}={}){
  const gates=(pr.evidence?.ciError?[]:pr.evidence?.linked||[]).filter(w=>FAILED.includes(String(w.conclusion||'').toUpperCase()))
    .map(w=>({name:String(w.name).split(/\s+(?:PR\s+)?#\d/)[0],workflow:'Review gate on this head',url:w.url||'',main:'gate'}));
  const checks=[...failingChecks(pr),...gates].slice(0,MAX_CHECKS),base=pr.baseRefName||'main';
  const [sha,at]=(await gh(['api',`repos/${pr.repo}/commits/${encodeURIComponent(base)}`,'--jq','.sha+" "+.commit.committer.date'])).trim().split(' ');
  let statuses=null;
  for(const c of checks){
    if(c.main==='gate')continue;
    if(c.status){
      statuses??=JSON.parse(await gh(['api',`repos/${pr.repo}/commits/${sha}/status`,'--jq','[.statuses[]|{name:.context,state}]']));
      c.main=mainState(statuses.filter(s=>s.name===c.name).map(s=>s.state));
    }else{
      const runs=JSON.parse(await gh(['api','-X','GET',`repos/${pr.repo}/commits/${sha}/check-runs`,'-f',`check_name=${c.name}`,'-f','filter=latest','--jq','[.check_runs[]|(.conclusion//.status)]']));
      c.main=mainState(runs);
    }
  }
  // The base branch never runs pull_request-only workflows, so their checks are compared with other recent PRs instead.
  const unrun=checks.filter(c=>c.main==='not-run'&&!c.status);
  if(unrun.length)try{
    const q=`query{search(type:ISSUE,first:15,query:${JSON.stringify(`repo:${pr.repo} is:pr base:${base} sort:updated-desc`)}){nodes{... on PullRequest{number commits(last:1){nodes{commit{statusCheckRollup{contexts(first:100){nodes{... on CheckRun{name conclusion}}}}}}}}}}}`;
    const nodes=JSON.parse(await gh(['api','graphql','-f',`query=${q}`]))?.data?.search?.nodes||[];
    for(const c of unrun){
      const seen=nodes.filter(n=>n.number&&n.number!==pr.number).map(n=>(n.commits?.nodes?.[0]?.commit?.statusCheckRollup?.contexts?.nodes||[]).find(x=>x?.name===c.name)?.conclusion).filter(Boolean);
      c.peers={passed:seen.filter(x=>x==='SUCCESS').length,failed:seen.filter(x=>FAILED.includes(x)).length};c.peerState=peerState(c.peers);
    }
  }catch{}
  let commits=[];
  try{
    const all=JSON.parse(await gh(['api',`repos/${pr.repo}/pulls/${pr.number}/commits?per_page=100`,'--jq','[.[]|{headline:(.commit.message|split("\\n")[0]),parents:(.parents|length),login:(.author.login//"")}]']));
    commits=prCommitHeadlines(all,pr.author?.login);
  }catch{}
  let pullRef=null;
  try{pullRef=(await gh(['api',`repos/${pr.repo}/git/ref/pull/${pr.number}/head`,'--jq','.object.sha'])).trim();if(!/^[0-9a-f]{40}$/.test(pullRef))pullRef=null;}catch{}
  return {head:pr.headRefOid,base:{ref:base,sha,at},checks,pullRef,more:Math.max(0,failingChecks(pr).length+gates.length-MAX_CHECKS),commits,
    agent:agent&&{next:agent.next,owner:agent.owner,reason:agent.reason,at:agent.at,runId:agent.runId,sameHead:agent.head===pr.headRefOid},
    verdict:failureVerdict({checks,agent,head:pr.headRefOid,pullRef,base})};
}
