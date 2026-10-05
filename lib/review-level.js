/* How deep a review goes. Both levels judge every area and share one approval rule; Principal reads wider and asks
   whether the change should exist in this form. Auto picks Principal for a PR that touches the project's risky paths. */
export const REVIEW_LEVELS={senior:'Sr. Software Engineer',principal:'Principal Engineer'};
export const LEVEL_CHOICES=['auto','senior','principal'];
const RISK={'nvidia/nemoclaw':[
 [/(^|[/_.-])(polic(y|ies)|sandbox(es)?|openshell|credentials?|secrets?|o?auth[nz]?|authenticat\w*|authoriz\w*|tokens?|keychain)([/_.-]|$)/i,'touches sandbox, policy or credential code'],
 [/(^|\/)(package(-lock)?\.json|pnpm-lock\.yaml|yarn\.lock|requirements[^/]*\.txt|pyproject\.toml|go\.(mod|sum)|Cargo\.(toml|lock)|Dockerfile[^/]*)$|(^|\/)[^/]*install[^/]*$|(^|[/_.-])pins?([/_.-]|$)/i,'changes dependencies, images or installer pins'],
 [/^\.github\/(workflows|actions)\/|^scripts\/checks\//,'changes CI or workflows'],
]};
const LARGE_LINES=600,LARGE_FILES=25;
export function reviewLevel(repo,pr,choice='auto'){
 if(choice==='senior'||choice==='principal')return {level:choice,reason:'set for this project'};
 const rules=RISK[String(repo||'').toLowerCase()];
 if(!rules)return {level:'senior',reason:'default'};
 if(!pr)return {level:'senior',reason:'default; the PR\'s files could not be read'};
 const files=(pr.files||[]).map(f=>f.path||f),lines=(pr.additions||0)+(pr.deletions||0);
 const why=rules.filter(([re])=>files.some(f=>re.test(f))).map(r=>r[1]);
 if(lines>LARGE_LINES||files.length>LARGE_FILES)why.push(`is large (${files.length} files, ${lines} lines)`);
 return why.length?{level:'principal',reason:why.join('; ')}:{level:'senior',reason:'no risky paths'};
}
const DEPTH={
 senior:'Sr. Software Engineer: read the changed files, their tests and direct callers; judge correctness, tests, readability, security and consistency with nearby code, and judge design and compatibility at that local depth.',
 principal:'Principal Engineer: also read the wider module, the design docs, the area\'s recent history and other code that relies on the same assumptions; ask whether the change should exist in this form, how it fits the architecture, what breaks across components, platforms and upgrades, and how it rolls out and is diagnosed. Add a short design note to the summary: the alternative you considered, the long-term cost, and follow-ups.',
};
export function reviewLevelText(levels){
 const list=Object.entries(levels||{});if(!list.length)return '';
 const used=[...new Set(list.map(([,l])=>l.level))];
 return ` Review level per PR: ${list.map(([url,l])=>`#${url.split('/').pop()} ${REVIEW_LEVELS[l.level]} (${l.reason})`).join('; ')}. Both levels judge every area and use the same approval rule; they differ in depth. ${used.map(l=>DEPTH[l]).join(' ')}`;
}
