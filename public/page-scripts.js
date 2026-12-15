// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Record's built-in narration, one script per page and one overview of the whole product, in orbit Record's format.
// A step names the heading it is about (an h1 or h3 on the page) or a target selector, for parts whose title changes
// with the data; Record scrolls to it, rings it and speaks the line. press is a control to click before the line,
// pressed back at the end; restore: false leaves it pressed. The local voice reads at most 240 characters a line.
// Every script opens with the same two lines about Warp Speed, then its own first step introduces the page at its top.
export const INTRO=[
 {target:'.brand',say:'Warp Speed runs AI coding agents on your pull requests, round by round, until each is ready for review. A person still decides what merges.'},
 {target:'.brand',say:'It records every run: what started it, what changed, which gates passed and what it cost. Every page reads those records.'}
];
export const PAGE_SCRIPTS={
 projects:{title:'Warp Speed Projects',steps:[
  {target:'.hero',say:'This is Projects, the home page. It greets you and says how many pull requests are waiting on you.'},
  {target:'.hero-gems',say:'These four numbers count the PRs merged, the PRs open, the PRs that need you, and the agents running right now.'},
  {target:'.project-grid',say:'Each card is one repository you contribute to: its open PRs against the project\'s limit, how many merged, and how many need you.'},
  {target:'.project-grid',say:'Tags like Maintainer, Stale or Repair only say how a project is doing and what Warp Speed may do there, and the last mark shows which models its runs use. Open a card to work in that project.'},
  {target:'#main .toolbar',say:'Sort by most merged, needs you, or name. Share saves a picture of the whole dashboard, Discover finds new projects, and Add project brings one in.'},
  {target:'.hero',say:'So Projects is where you pick what to work on.'}
 ]},
 workspace:{title:'Warp Speed Workspace',steps:[
  {target:'.ws-header',say:'This is the Workspace. Here you act: pick projects or PRs, choose an action, and Warp Speed starts an agent for it.'},
  {target:'#main .tabs',say:'The tabs follow an issue\'s path. Issues finds work you can take, Launch researches it and opens a PR, and Journey shows PRs in motion.'},
  {target:'#main .tabs',say:'Pull requests lists the open PRs, to tick and repair, close or ask for review. Receipts shows what landed in the last week.'},
  {target:'#main .panel',say:'Each run shows its result here: what the agent did, what passed, and what still blocks it. Details opens the full report.'},
  {target:'.ws-header',say:'Nothing is pushed unless you allow it for that run, and a person still decides what merges.'}
 ]},
 // The Workspace's PR Journey tab. Record first picks the PR it films (journeyRecordPick in app.js); the presses play the
 // orb from Issue, the timeline and the failures while their lines are spoken.
 journey:{title:'Warp Speed Journey',steps:[
  {target:'#journey-live .jl-picker',say:'This is Journey. Each chip is one of your PRs and where it stands. This one took the fewest repair rounds, so its whole path fits in one take.'},
  {target:'#journey-live .jl-stage',press:'#journey-live .jl-station[data-station="0"]',restore:false,say:'The stations are the path every PR takes. The orb starts at the issue the agent researched, then moves through repair, commit and push.'},
  {target:'#journey-live .jl-stage',say:'CI and Images run together, because one push starts both. Each station the orb passes says what happened there.'},
  {target:'#journey-live .jl-stage',say:'The PR Advisor reviews once CI is done. Leaving draft starts CodeRabbit, and the E2E tests run beside it. A red station is where a check failed, and the orb goes back to repair for another round.'},
  {target:'#journey-live .jl-stage',waitWhile:'#journey-live .jl-stage.replaying',say:'Once every gate is green, the PR waits for approval from people and merge rules, then lands on main. Click any station to replay from there.'},
  {target:'#journey-live .jl-tl',press:'#journey-live [data-do="tlPlay"]',restore:false,say:'The Agent Timeline shows each repair round: when the agent worked, and when CI, images, the reviewers and E2E ran on each push.'},
  {target:'#journey-live .jl-tl',say:'The totals at the top say where the time went, and stretches where nothing ran are marked idle.'},
  {target:'#journey-live .fr',press:'#journey-live [data-do="frPlay"]',restore:false,say:'Failures by repair round lists what failed after each push: a new problem, one the last fix caused, or one that came back.'},
  {target:'#journey-live .fr',say:'Read in order, it shows whether the repairs converge. Fewer failures each round means the agent is getting there.'},
  {target:'#journey-live .jl-picker',say:'So Journey shows how each PR got where it is, round by round, and what still stands in its way.'}
 ]},
 nudge:{title:'Warp Speed Shepherd',steps:[
  {heading:'Shepherd',say:'This is Shepherd. It watches every open PR you authored, across all projects, and keeps each one moving until it lands.'},
  {target:'.mon-head',say:'Every ten minutes it checks each PR. The button turns it off or on, and the time says when it last looked.'},
  {target:'.mon-table',say:'Each row is one PR and where it stands. Moving means a run is on it, and Waiting means reviewers or CI hold the next move.'},
  {target:'.mon-table',say:'Stalled means nothing is moving it. Shepherd reads the PR, finds the next step and starts a fresh Goal for it, at most four a day.'},
  {target:'.mon-table',say:'Once a PR is ready and two days pass with no review, it asks the reviewers politely on GitHub. Review comments start a fresh Repair, until the PR lands.'},
  {target:'.mon-table',say:'Every agent it starts and every review it asks for shows under Shepherd in Activity.'},
  {heading:'Shepherd',say:'So Shepherd is the one watcher that makes sure no PR sits still.'}
 ]},
 prs:{title:'Warp Speed Pull requests',steps:[
  {heading:'Pull requests',say:'This is Pull requests: every PR you have authored, across all your projects, in one list.'},
  {target:'#main .toolbar',say:'Switch between open, merged and closed. Needs you and Quiet 30+ days pick out the PRs waiting on you or gone silent. Filter by project, or search.'},
  {target:'.pr-list',say:'Each row shows the PR\'s checks, what blocks it, and whose move it is: yours, a reviewer\'s, or CI\'s. The next step is written out for you.'},
  {target:'.bulk-bar',say:'Tick PRs to repair, close or ask for review across projects at once. Each one gets the step it needs.'},
  {target:'.page-header-actions',say:'Track a PR adds any pull request by its link.'},
  {heading:'Pull requests',say:'So this page tells you, PR by PR, what to do next.'}
 ]},
 activity:{title:'Warp Speed Activity',steps:[
  {heading:'Activity',say:'This is Activity: every run Warp Speed has made, what it did, and what it found.'},
  {target:'.activity-spaces',say:'Projects run down the left, the ones with work running first, each with how many runs are running and how many need a look. Pick one to see only its runs.'},
  {target:'.activity-agents',say:'Below them, Agents working lists every agent running now, in any project, with what it is doing. Pick one to see only that agent: its stages, then its terminal, following live.'},
  {target:'.timeline',say:'Runs are grouped by day. A running one opens up to show its stages live, from prepare to ready for review, with the round it is on.'},
  {target:'.timeline',say:'Finished runs keep their report, how long they took, and anything that blocked them. You can stop a running one at any time.'},
  {heading:'Activity',say:'So Activity is the record of every run.'}
 ]},
 resources:{title:'Warp Speed Resources',steps:[
  {heading:'Resources',say:'Resources shows how much of this Mac Warp Speed is using.'},
  {target:'.settings-tabs',say:'CPU and Memory compares the load on your Mac with the share used by agents. The readings update every five seconds while this view is open.'},
  {target:'[data-do="resourcesTab"][data-value="storage"]',say:'Open Storage to see how much room is left on each drive and which projects take up the most space.'},
  {heading:'Resources',say:'If your Mac feels slow, start here to see which runs are using the most memory or CPU.'}
 ]},
 improve:{title:'Warp Speed Self-improvement',steps:[
  {heading:'Self-improvement',say:'This is Self-improvement. After each landed PR, Warp Speed studies how it carried that PR and finds what it could do better next time.'},
  {target:'.fx-imp-stats',say:'The totals show verified fixes, estimated savings, and improvements queued for each project.'},
  {target:'.fx-imp-cols',say:'Each fix goes where it belongs: the shared skills every agent follows, this project\'s adapter, or Warp Speed\'s own engine.'},
  {target:'.fx-save',say:'Each project gets its own top three fixes. Shared fixes apply once for all affected projects, and the queue rotates between projects automatically.'},
  {heading:'Self-improvement',say:'So Self-improvement is Warp Speed getting better at your projects, one landed PR at a time.'}
 ]},
 factory:{title:'Warp Speed Tokenomics',steps:[
  {heading:'Tokenomics',say:'This is the Tokenomics page. It shows how well Warp Speed carries pull requests to ready for review, and gives you the tools to make it better.'},
  {heading:'Ready for review',say:'Ready for review is the share of PRs that got there, every gate green on the latest commit. Reverted counts merged reverts on GitHub.'},
  {heading:'Time to ready',say:'Time to ready is the median time from the first run on a PR to ready, week by week.'},
  {heading:'Repair rounds',say:'A repair round is one agent turn on a PR, labeled by what started it: CI, review, conflict, E2E or local review. Reruns don\'t count.'},
  {heading:'Scorers',say:'Scorers are free rules that flag waste: hitting the round cap, a round started only by CodeRabbit, or a long wait with nothing done.'},
  {heading:'Spend',say:'Spend reads tokens from each agent\'s session log and prices them with the rates in Settings.'},
  {heading:'Self-improvement',say:'Self-improvement automatically applies each project\'s top three engine, factory, skill or check fixes, with verified local commits.'},
  {heading:'Benchmark',say:'Benchmark is an action: Replay reruns past rounds with a known fix on other models, in a checkout that never pushes, and scores each against its cost.'},
  {heading:'PR ledger',say:'The PR ledger lists every PR with its state, time to ready and rounds. Deeper color means more.'},
  {heading:'Settings',say:'Settings are the rules every run follows: the round cap, the effort for each kind of round, prices, and how many agents run at once.'},
  {heading:'Tokenomics',say:'So this page measures the work, and lets you change how it\'s done.'}
 ]},
 skills:{title:'Warp Speed Skills',steps:[
  {heading:'Skills',say:'This is Skills: the guidance your agents follow, shared across projects and written for each one.'},
  {target:'.side-nav',say:'Shared skills come first: the Warp Speed core, its references and playbooks. Each project adds its own guidance below them.'},
  {target:'.skills-main',say:'Open any skill to read it in full. Search finds a rule by any word in it.'},
  {target:'.skills-main',say:'Learn runs update this guidance from what landed, so the next run starts knowing more.'},
  {heading:'Skills',say:'So Skills is what your agents know.'}
 ]},
 guide:{title:'Warp Speed Guide',steps:[
  {heading:'Guide',say:'This is the Guide. It shows how Warp Speed moves your work from pull request to main.'},
  {target:'.jl-journey',say:'The journey at the top plays your PRs in motion: each commit moving through review, repair and checks toward ready.'},
  {heading:'Pick a project',say:'Work takes three steps: pick a project on Projects, do the work in Workspace, and follow the run in Activity.'},
  {target:'.callout.sapphire',say:'You stay in control. Nothing is pushed unless you allow it, and landing needs its own explicit switch.'},
  {heading:'Repair',say:'Repair takes each PR to ready for review, every check green. Autopilot takes one PR through review, repair and checks, round after round.'},
  {heading:'Triage',say:'For new work, Triage checks open issues for ones you can take, and Launch researches one and opens its PR.'},
  {heading:'Guide',say:'So the Guide is the map. Every action here can also be run from chat.'}
 ]},
 settings:{title:'Warp Speed Settings',steps:[
  {heading:'Settings',press:'[data-do="settingsTab"][data-value="projects"]',restore:false,say:'This is Settings, grouped into projects, agents and personal choices. Storage lives on the Resources page.'},
  {heading:'Project priorities',say:'Core projects come first, followed by Active and Quiet. The slider controls the activity window.'},
  {heading:'Connections',press:'[data-do="settingsTab"][data-value="agents"]',restore:false,say:'Connections checks that GitHub and both agents are signed in.'},
  {heading:'AI agent',say:'AI agent picks which agent Warp Speed starts for reviews, repairs and research, with its model and effort.'},
  {heading:'Provider allowance',say:'Provider allowance protects your Core projects when the account reports low quota. Disk recovery focus is separate and stays on until you turn it off.'},
  {heading:'You',press:'[data-do="settingsTab"][data-value="general"]',restore:false,say:'You is who the agents commit, sign off and filter PRs as.'},
  {heading:'Appearance',say:'Appearance sets light or dark and the page style. Record films the page in whichever style is on.'},
  {heading:'Skill library',say:'Skill library is where the shared skills and the project guidance live.'},
  {heading:'Settings',press:'[data-do="settingsTab"][data-value="projects"]',restore:false,say:'Settings keeps priorities and agent choices in one place, with the same engine serving the web and Mac app.'}
 ]}
};

// The overview walks every page by pressing its button, and goes back to the page it started on at the end.
export const navTo=page=>`[data-do="nav"][data-page="${page}"]:not(a)`;
const OVERVIEW=[
 ['projects',{target:'.hero',say:'Projects is home. Every repository you contribute to is a card: its open PRs, how many merged, and how many need you.'}],
 [null,{target:'.hero-gems',say:'Across all of them: the PRs merged, the PRs open, the PRs that need you, and the agents running now.'}],
 ['workspace',{target:'.ws-header',say:'Workspace is where you act. Pick projects or PRs, choose an action like Repair, and Warp Speed starts an agent.'}],
 [null,{target:'#main .tabs',say:'Its tabs follow the work: find an issue, launch a PR, watch it in Journey, and see what landed in Receipts.'}],
 ['prs',{heading:'Pull requests',say:'Pull requests lists every PR you have authored, with its checks, what blocks it, and whose move it is.'}],
 [null,{target:'.pr-list',say:'The next step is written on each row, so you always know what to do.'}],
 ['activity',{heading:'Activity',say:'Activity keeps every run: its live stages, the agent\'s report, and anything that blocked it.'}],
 [null,{target:'.activity-spaces',say:'Projects are listed down the left, so you can see where runs are going and open one project\'s runs.'}],
 ['nudge',{heading:'Shepherd',say:'Shepherd watches all your open PRs and restarts any that stall, until each lands.'}],
 ['factory',{heading:'Tokenomics',say:'Tokenomics tracks how many PRs reach ready for review and how long it takes.'}],
 [null,{heading:'Repair rounds',say:'See what triggered each repair and where agents repeated work.'}],
 ['resources',{heading:'Resources',say:'Resources shows CPU, memory and disk usage on this Mac.'}],
 ['improve',{heading:'Self-improvement',say:'Self-improvement studies every landed PR and improves the skills, the project adapter and Warp Speed itself.'}],
 ['skills',{heading:'Skills',say:'Skills is the guidance agents follow, shared and per project, and it improves from what landed.'}],
 ['guide',{heading:'Guide',say:'The Guide is the map, from picking a project to following the run, with every action explained.'}],
 ['settings',{heading:'Settings',say:'Settings holds your tools, your agents and their models, and how the pages look.'}],
 [null,{target:'.brand',say:'That is Warp Speed: agents carry your PRs to ready for review, and you decide what merges.'}]
];
export const overviewScript=(from='projects')=>({title:'Warp Speed overview',steps:OVERVIEW.map(([page,step],i)=>
 page?{...step,press:navTo(page),restore:i===0?navTo(from):false}:step)});

export const scriptFor=page=>PAGE_SCRIPTS[page]?{...PAGE_SCRIPTS[page],steps:[...INTRO,...PAGE_SCRIPTS[page].steps]}:null;
export const scriptWords=script=>(script?.steps||[]).reduce((n,s)=>n+s.say.split(/\s+/).filter(Boolean).length,0);
