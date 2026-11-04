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
 factory:{title:'Warp Speed Factory',steps:[
  {heading:'Factory',say:'This is the Factory page. It measures how Warp Speed carries pull requests to ready for review: how often, how fast and at what cost.'},
  {heading:'Ready for review',say:'Ready for review is the share of PRs that got there, with every gate green on the latest commit. Reverted counts merged reverts found on GitHub.'},
  {heading:'Time to ready',say:'Time to ready is the median time from the first run on a PR to ready, week by week.'},
  {heading:'Agent rounds',say:'An agent round is one agent turn, labeled by what started it: CI, review, conflict, E2E or local review. Reruns cost no agent turn, so they\'re counted apart.'},
  {heading:'Where rounds went',say:'Where rounds went shows rounds per PR each week, so heavy weeks stand out.'},
  {heading:'Scorers',say:'Scorers are free rules that flag waste: hitting the round cap, a round started only by CodeRabbit, or a long wait with nothing done.'},
  {heading:'Spend',press:'[data-do="factoryCosts"][aria-pressed="false"]',say:'Show costs reads tokens from each agent\'s session log and prices them with the project\'s factory file.'},
  {heading:'Self-improvement',say:'Self-improvement turns lessons from landed PRs into fixes. Small ones become local signed commits. Engine fixes wait for you.'},
  {heading:'Benchmark',say:'Benchmark replays past rounds with a known fix on other models, in a scratch checkout that never pushes, and scores each against its cost.'},
  {heading:'PR ledger',say:'The PR ledger lists every PR with its state, time to ready and rounds. Deeper color means more.'},
  {heading:'Factory',say:'Every number here comes from Warp Speed\'s own run records. See where the time goes, and fix it.'}
 ]}
};

export const scriptFor=page=>PAGE_SCRIPTS[page]?{...PAGE_SCRIPTS[page],steps:[...INTRO,...PAGE_SCRIPTS[page].steps]}:null;
export const scriptWords=script=>(script?.steps||[]).reduce((n,s)=>n+s.say.split(/\s+/).filter(Boolean).length,0);
