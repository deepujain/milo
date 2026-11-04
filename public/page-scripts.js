// The Record style's built-in narration, one script per page. A step names the heading it is about (an h1 or h3 on the
// page); the recorder scrolls to it, rings it and speaks the line. press is a control to click before the line, only
// while it matches, and the recorder clicks it again at the end so the page is left as it was. The voice reads at most
// 240 characters a line. target rings an element by selector instead of a heading. Every script opens with the same
// two lines about Warp Speed, then its own first step introduces the page under the page's h1.
export const INTRO=[
 {target:'.brand',say:'Warp Speed runs AI coding agents on your pull requests, round by round, until each is ready for review. A person still decides what merges.'},
 {target:'.brand',say:'It records every run: what started it, what changed, which gates passed and what it cost. Every page reads those records.'}
];
export const PAGE_SCRIPTS={
 factory:{title:'Warp Speed Performance',steps:[
  {heading:'Performance',say:'This is the Performance page. It shows how well Warp Speed carries pull requests to ready for review, and gives you the tools to make it better.'},
  {heading:'Ready for review',say:'Ready for review is the share of PRs that got there, every gate green on the latest commit. Reverted counts merged reverts on GitHub.'},
  {heading:'Time to ready',say:'Time to ready is the median time from the first run on a PR to ready, week by week.'},
  {heading:'Agent rounds',say:'An agent round is one agent turn, labeled by what started it: CI, review, conflict, E2E or local review. Reruns don\'t count.'},
  {heading:'Scorers',say:'Scorers are free rules that flag waste: hitting the round cap, a round started only by CodeRabbit, or a long wait with nothing done.'},
  {heading:'Spend',press:'[data-do="factoryCosts"][aria-pressed="false"]',say:'Show costs reads tokens from each agent\'s session log and prices them with the rates in Settings.'},
  {heading:'Self-improvement',say:'Self-improvement turns lessons from landed PRs into fixes. Small ones become local signed commits. Engine fixes wait for you to apply.'},
  {heading:'Benchmark',say:'Benchmark is an action: Replay reruns past rounds with a known fix on other models, in a checkout that never pushes, and scores each against its cost.'},
  {heading:'PR ledger',say:'The PR ledger lists every PR with its state, time to ready and rounds. Deeper color means more.'},
  {heading:'Settings',say:'Settings are the rules every run follows: the round cap, the effort for each kind of round, prices, and how many agents run at once.'},
  {heading:'Performance',say:'So this page measures the work, and lets you change how it\'s done.'}
 ]}
};

export const scriptFor=page=>PAGE_SCRIPTS[page]?{...PAGE_SCRIPTS[page],steps:[...INTRO,...PAGE_SCRIPTS[page].steps]}:null;
export const scriptWords=script=>(script?.steps||[]).reduce((n,s)=>n+s.say.split(/\s+/).filter(Boolean).length,0);
