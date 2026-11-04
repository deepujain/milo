// The Record style's built-in narration, one script per page. A step names the heading it is about (an h1 or h3 on the
// page); the recorder scrolls to it, rings it and speaks the line. press is a control to click before the line, only
// while it matches, and the recorder clicks it again at the end so the page is left as it was. The voice reads at most
// 240 characters a line.
export const PAGE_SCRIPTS={
 factory:{title:'Warp Speed Factory',steps:[
  {heading:'Factory',say:'This is the Factory. It measures how Warp Speed carries pull requests to ready for review: how often, how fast, how many rounds, and at what cost. Pick 7, 28 or 90 days.'},
  {heading:'Ready for review',say:'Ready for review is the share of PRs Warp Speed worked on that got there, with every gate green on the latest commit. Reverted comes from GitHub: a merged revert that names the PR.'},
  {heading:'Time to ready',say:'Time to ready is the median time from Warp Speed\'s first run on a PR to ready, week by week, with the fastest and the slowest.'},
  {heading:'Agent rounds',say:'An agent round is one turn of the agent fixing something, labeled by what started it: CI, review, conflict, E2E or local review. Reruns and E2E dispatches cost no agent turn, so they\'re counted apart.'},
  {heading:'Where rounds went',say:'Where rounds went shows rounds per PR each week, so a week with a lot of rework stands out.'},
  {heading:'Scorers',say:'Scorers are free rules over stored runs that flag waste: hitting the round cap, a round started by CodeRabbit alone, a long wait with nothing done. The worst runs come first.'},
  {heading:'Spend',press:'[data-do="factoryCosts"][aria-pressed="false"]',say:'Show costs reads tokens from each agent\'s own session log and prices them with the rates in the project\'s factory file.'},
  {heading:'Self-improvement',say:'Self-improvement turns lessons from landed PRs into fixes. Small ones become local signed commits, never pushed. Engine fixes wait for you, with the time each would save.'},
  {heading:'Benchmark',say:'Benchmark replays past rounds whose fix is known, with different models and efforts, in a scratch checkout that never pushes, and scores each against its cost.'},
  {heading:'PR ledger',say:'The PR ledger lists every PR with its state, time to ready and rounds. Deeper color means more time or more rounds.'},
  {heading:'Factory',say:'Every number here comes from Warp Speed\'s own run records. See where the time goes, and fix it.'}
 ]}
};

export const scriptFor=page=>PAGE_SCRIPTS[page]||null;
export const scriptWords=script=>(script?.steps||[]).reduce((n,s)=>n+s.say.split(/\s+/).filter(Boolean).length,0);
