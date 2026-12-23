// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Captions and narration share one script. Optional steps are only relevant
// when their panel exists, for example a Journey with findings to replay.
export const INTRO=[
 {target:'.brand',say:'Milo is a software factory for open source. Its AI agents turn issues into pull requests ready for review.'},
 {target:'.brand',say:'While you work on one project, Shepherd follows the others. It watches checks and reviewer feedback, and starts Repair when there is work to do.'}
];
export const PAGE_SCRIPTS={
 projects:{title:'Milo Projects',steps:[
  {target:'.hero',say:'Projects is your dashboard. Start here to see what changed while you were away.'},
  {target:'.hero-gems',say:'The numbers at the top show how many pull requests have merged overall and how many agents are working right now.'},
  {target:'.pr-flow',say:'Choose a time range. Overnight starts at six yesterday evening. Now shows the current open queue.'},
  {target:'.flow-row',say:'Follow the work from opening a pull request through repair and review. A separate column shows where a maintainer needs to act.'},
  {target:'#main .toolbar',say:'Sort by repair activity to find busy projects, or choose Lanes to compare progress across repositories.'},
  {target:'.project-grid, .swim',say:'Each project shows how much work is open, how many repairs are running and how many changes have landed.'},
  {target:'.hero',say:'Open a project to follow an individual change in its workspace.'}
 ]},
 mission:{title:'Milo Mission Control',steps:[
  {heading:'Mission Control',say:'Mission Control brings all your projects into a single conversation. Start with Milo or choose one of the agents.'},
  {target:'[data-do="missionRole"]',say:'Each agent shows how many workers are executing now. Select a role to see its runs and ask a follow-up question.'},
  {target:'#mission-form',say:'Ask what happened overnight, check a repair or propose a change. Milo asks for confirmation before it starts work or changes settings.'},
  {target:'[data-do="missionGroup"]',say:'Live activity groups pull requests by their next step. Open one to inspect the checks and reviews.'},
  {heading:'Mission Control',say:'Leave the page whenever you like. The factory keeps working according to your settings.'}
 ]},
 workspace:{title:'Milo Workspace',steps:[
  {target:'.ws-header',say:'The workspace brings the work for a project together. Choose a repository, or select several projects for a batch action.'},
  {target:'#main .tabs',say:'Start with Issues to see possible work. Triage checks whether an issue is available and fits the project rules.'},
  {target:'#main .tabs',say:'Launch investigates the issue and builds the change. Review is where you handle requests to review someone else’s work.'},
  {target:'#main .tabs',say:'Open Pull requests to inspect checks and feedback. Agent Graph shows how the change moved through each round.'},
  {target:'.ws-header',say:'Once a change lands, look in Receipts for a summary you can share.'}
 ]},
 journey:{title:'Milo Agent Graph',steps:[
  {target:'#journey-live .jl-picker',say:'Agent Graph follows one pull request from its first steps to its latest result. Choose a number to switch changes.'},
  {target:'#journey-live .jl-stage',press:'#journey-live .jl-station[data-station="0"]',restore:false,say:'Follow the light through the stations. The path reflects the checks that apply to this project.'},
  {target:'#journey-live .jl-stage',say:'A push can start several checks at once. Parallel paths show which ones ran together.'},
  {target:'#journey-live .jl-stage',say:'When a check fails or a reviewer asks for changes, Repair can take another pass. Follow the next push to see what changed.'},
  {target:'#journey-live .jl-stage',waitWhile:'#journey-live .jl-stage.replaying',say:'The replay ends at the latest known state. Ready for review means the change is ready for people to evaluate. A merge is a separate event.'},
  {target:'#journey-live .jl-tl',optional:true,press:'#journey-live [data-do="tlPlay"]',restore:false,say:'The Agent Timeline puts each round on a clock. Compare the time an agent spent working with the time spent waiting for checks.'},
  {target:'#journey-live .fr',optional:true,press:'#journey-live [data-do="frPlay"]',restore:false,say:'Failures by repair round shows which problems disappeared after a fix and which ones came back.'},
  {target:'#journey-live .jl-picker',say:'Pick another pull request to compare its path, or select a station to replay that part.'}
 ]},
 nudge:{title:'Milo Shepherd',steps:[
  {heading:'Shepherd',say:'Shepherd watches open pull requests for changes that need a response.'},
  {target:'.mon-head',say:'The header shows when Shepherd last checked. You can run a check now or pause monitoring.'},
  {target:'.mon-prs-bar',say:'Switch between watched, paused and merged work. Sort the table to focus on a project or a particular state.'},
  {target:'.mon-table',optional:true,say:'Read the reason next to the status. A failing test can start Repair. A workflow awaiting approval needs a maintainer first.'},
  {target:'.mon-table',optional:true,say:'The restarts column shows when Shepherd last sent work back to an agent. Open the pull request number to follow the repair in Agent Graph.'},
  {heading:'Shepherd',say:'When the blocker clears, Shepherd checks again and decides whether another repair is needed.'}
 ]},
 prs:{title:'Milo Pull requests',steps:[
  {heading:'Pull requests',say:'Pull requests brings your changes across repositories into one list.'},
  {target:'.pr-filters',say:'Use the filters to narrow the list by project or status. Search for a pull request by number or title.'},
  {target:'.pr-list',optional:true,say:'Check the status and the next step together. A change can be waiting for permission to run checks even after a reviewer approves the code.'},
  {target:'.bulk-bar',optional:true,say:'Select several changes to run an action across projects. Check the selection before starting a repair or requesting review.'},
  {target:'.page-header-actions',say:'Track a pull request by pasting its GitHub link.'},
  {heading:'Pull requests',say:'Come back here to see which changes are ready for review and which still need work.'}
 ]},
 activity:{title:'Milo Activity',steps:[
  {heading:'Activity',say:'Activity shows live runs and the last seven days of finished work.'},
  {target:'.activity-spaces',say:'The project list counts open pull requests. A purple indicator shows how many agents are working in that project.'},
  {target:'.activity-agents',say:'Pick an agent to follow its current stage and read the latest output as it arrives.'},
  {target:'.timeline',optional:true,say:'Live runs come first. Expand a finished run to see its report, duration and log. Look for the last completed step if a repair stopped.'},
  {heading:'Activity',say:'Use the project list to trace a single repair or return to the full timeline.'}
 ]},
 resources:{title:'Milo Resources',steps:[
  {heading:'Resources',say:'Resources shows how much of this Mac the factory is using.'},
  {target:'[data-do="resourcesTab"][data-value="usage"]',say:'CPU and Memory compares the load on the whole machine with the share used by agents. Look here if your Mac feels slow.'},
  {target:'[data-do="resourcesTab"][data-value="storage"]',say:'Storage separates the internal drive from connected external storage. Check free space and see what the cleanup can reclaim.'},
  {heading:'Resources',say:'If a run is waiting for space, check the drive that holds its project before starting more work.'}
 ]},
 improve:{title:'Milo Recursive Self-improvement',steps:[
  {heading:'Recursive Self-improvement',say:'Recursive Self-improvement checks for recurring failures, repeated repairs and delays in getting pull requests ready for review.'},
  {target:'.rsi-trends',optional:true,say:'The charts show stable runs, one-round handoffs, pull requests reaching review or maintainer approval, and server availability over seven days.'},
  {target:'.improve-scan',optional:true,say:'The factory check looks for delays and repeated repairs. Compare the latest scan with the last investigation to see what changed.'},
  {target:'.improve-page',say:'The improvement backlog shows five leading problems. Pause or resume automatic fixes for the platform and for project skills separately. Choose hourly, every twelve hours, or daily.'},
  {target:'.improve-filters',optional:true,say:'Filter by pending, applied or skipped. Follow a pull request link or expand a problem to see the proposal and other sources.'},
  {heading:'Recursive Self-improvement',say:'A shared fix can help several projects. Milo verifies the signed local commit before counting it as applied.'}
 ]},
 factory:{title:'Milo Tokenomics',steps:[
  {heading:'Tokenomics',say:'Tokenomics connects the time and cost of running agents with the results they deliver. Choose a project and a time window to begin.'},
  {heading:'Ready for review',say:'Start with the share of pull requests that reached review. The figures below the gauge show how many merged, how many were reverted and how many are still in progress.'},
  {heading:'Time to ready',say:'Time to ready measures the median wait from the first agent run to review. Compare weeks to see whether changes are moving faster.'},
  {heading:'Repair rounds',say:'A repair round is an agent turn. The chart groups rounds by what triggered them, such as a failed check, a review comment or a merge conflict.'},
  {heading:'Spend',optional:true,say:'Spend uses recorded token usage and model prices. Check the coverage before comparing costs. Some runs may have no price available.'},
  {heading:'Where rounds went',say:'Compare these weekly bars with time to ready. If a week took longer without extra repairs, look for time spent waiting on checks.'},
  {heading:'Quality',say:'Quality shows how much work went into each reviewable pull request and how often work came back. Use it to check whether a faster process also held up.'},
  {heading:'Scorers',optional:true,say:'Scorers flag patterns worth investigating. Reaching the round limit, for example, can point to a repair that kept repeating.'},
  {heading:'PR ledger',say:'The ledger connects those totals to individual changes. Follow a pull request to see the state, time to review and number of rounds behind it.'},
  {heading:'Tokenomics',say:'Use the same time window when comparing projects so the numbers tell a consistent story.'}
 ]},
 skills:{title:'Milo Skills',steps:[
  {heading:'Skills',say:'Skills are the instructions agents use to work in a repository.'},
  {target:'.side-nav',say:'Shared guidance covers the steps common to many projects. Project guidance adds the local build, test and contribution rules.'},
  {target:'.skills-main',say:'Select a skill to read its instructions. For example, check which validations a project expects before a change can be published.'},
  {target:'#skill-search',say:'Search across the library to find a command or a particular rule.'},
  {heading:'Skills',say:'The same library guides agents in the app and in chat.'}
 ]},
 guide:{title:'Milo Guide',steps:[
  {heading:'Guide',say:'The Guide walks you through a contribution and explains what each action can do.'},
  {target:'.guide-flow',say:'Choose a project, start work in the workspace, then follow the run in Activity.'},
  {target:'.callout.sapphire',say:'Check what an action can publish before running it. Permission to push a change and permission to merge it are separate.'},
  {target:'.guide-grid',say:'Use Status to inspect a pull request, Explain to understand a change and Repair to address a problem.'},
  {target:'.command-list',say:'Prefer chat? Copy a command from this list and replace the example project or pull request with your own.'},
  {heading:'Guide',say:'Return to the Guide whenever you need to check what a command will do.'}
 ]},
 settings:{title:'Milo Settings',steps:[
  {heading:'Settings',press:'[data-do="settingsTab"][data-value="projects"]',restore:false,say:'Settings controls project priorities, how agents work and your personal preferences.'},
  {heading:'Project priorities',say:'Core projects come first, followed by Active and Quiet projects. Adjust the activity window to decide how recent a response needs to be.'},
  {heading:'Connections',press:'[data-do="settingsTab"][data-value="agents"]',restore:false,say:'Connections shows which accounts are signed in. Check here if an agent cannot start.'},
  {heading:'AI agent',say:'Choose a provider and model for the work. Check project overrides when a repository needs a different setup.'},
  {heading:'Worker pool',say:'Set a lighter schedule for the day and allow more workers at night. You can switch modes when your plans change.'},
  {heading:'Provider allowance',optional:true,say:'Provider allowance helps reserve the remaining quota for your highest priority work.'},
  {heading:'You',press:'[data-do="settingsTab"][data-value="general"]',restore:false,say:'Personal settings identify the account and author details used for your contributions.'},
  {heading:'Appearance',say:'Choose a theme and page style. The recorder captures the style you see here.'},
  {heading:'Settings',press:'[data-do="settingsTab"][data-value="projects"]',restore:false,say:'For live CPU, memory and drive usage, open Resources.'}
 ]}
};

export const navTo=page=>`[data-do="nav"][data-page="${page}"]:not(a)`;
const OVERVIEW=[
 ['projects',{target:'.hero',say:'Start at Projects. The dashboard shows what has merged overall and how many agents are working now.'}],
 [null,{target:'.pr-flow',say:'Choose a time range to see what opened, what reached review and what needs a maintainer.'}],
 ['mission',{heading:'Mission Control',say:'Mission Control lets you ask about the factory and confirm a change before it takes effect.'}],
 ['workspace',{target:'.ws-header',say:'In Workspace, choose a repository. Triage finds candidate issues and Launch builds a change for a selected issue.'}],
 [null,{target:'#main .tabs',say:'Agent Graph replays the checks and repairs behind a pull request, one round at a time.'}],
 ['prs',{heading:'Pull requests',say:'Pull requests brings changes from different repositories together. Find a change and check who can take the next step.'}],
 ['activity',{heading:'Activity',say:'Activity shows live agents and seven days of history. Open a report to see what changed and what passed.'}],
 ['nudge',{heading:'Shepherd',say:'Shepherd checks for new failures and review comments. When a maintainer needs to approve a workflow, it waits for that decision.'}],
 ['factory',{heading:'Tokenomics',say:'Tokenomics compares time to review, repair rounds and spend. Use the ledger to investigate individual changes.'}],
 ['resources',{heading:'Resources',say:'Resources shows how much processor time, memory and storage the factory uses on your machine.'}],
 ['improve',{heading:'Recursive Self-improvement',say:'Recursive Self-improvement turns recurring problems into proposed fixes for the engine, project checks or shared skills.'}],
 ['skills',{heading:'Skills',say:'In Skills, read the instructions each agent follows, from shared practices to repository rules.'}],
 ['guide',{heading:'Guide',say:'The Guide walks through the workflow and gives you commands to use in chat.'}],
 ['settings',{heading:'Settings',say:'In Settings, choose project priorities, agent models and the number of workers to run by day or night.'}],
 [null,{target:'.brand',say:'That is Milo. Follow a change from the first issue to review, and see exactly what it took to land.'}]
];
export const overviewScript=(from='projects')=>({title:'Milo overview',steps:OVERVIEW.map(([page,step],i)=>
 page?{...step,press:navTo(page),restore:i===0?navTo(from):false}:step)});

export const scriptFor=page=>PAGE_SCRIPTS[page]?{...PAGE_SCRIPTS[page],steps:[...INTRO,...PAGE_SCRIPTS[page].steps]}:null;
export const scriptWords=script=>(script?.steps||[]).reduce((n,s)=>n+s.say.split(/\s+/).filter(Boolean).length,0);
