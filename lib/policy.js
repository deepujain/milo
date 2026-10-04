// Policy labels come only from what the project adapter says; a label without a matching sentence is never shown.
const RULES=[
 ['ai-policy','AI policy file',/\bAI[-_ ]POLICY\.md\b/i],
 ['ai-disclosure','AI disclosure',/disclos\w*[^.]{0,40}\bAI\b|\bAI\b[^.]{0,30}disclos\w*|\bAI disclosure\b/i],
 ['ai-human-review','Human review of AI work',/human[^.]{0,80}(?:personally review|review (?:the|of the|every)|ownership)|personally review the entire diff/i],
 ['ai-no-replies','No AI replies',/AI-(?:generated|assisted)[^.]{0,80}(?:communication|comments?|repl\w*|responses?)[^.]{0,60}(?:prohibited|not (?:be )?(?:allowed|posted)|must not)|(?:no|never|must not|do not)[^.]{0,30}AI-(?:generated|assisted)[^.]{0,40}(?:communication|comments?|repl\w*|text)/i],
 ['ai-no-trailers','No AI trailers',/(?:no|never)[^.]{0,20}AI co-?author|assisted-by[^.]{0,40}trailers?/i],
 ['ai-no-large-prs','No large AI PRs',/large AI-generated PRs[^.]{0,60}prohibited/i],
 ['cla','CLA required',/\bCLA\b[^.]{0,20}(?:is )?required/i],
 ['dco','DCO sign-off',/\bDCO\b[^.]{0,40}(?:required|sign-?off)|Signed-off-by[^.]{0,40}required/i],
 ['issue-first','Discuss before a PR',/discuss[^.]{0,30}before[^.]{0,30}(?:PR|pull request)|tied to an issue labeled/i],
];

export function policyLabels(text=''){
 const flat=String(text).replace(/^---\n[\s\S]*?\n---\n?/,'').replace(/^#+ .*$/gm,'').replace(/`/g,'').replace(/\s+/g,' ');
 const sentences=flat.split(/(?<=[.!?])\s+/);
 const out=[];
 for(const [id,label,re] of RULES){
  const hit=sentences.find(s=>re.test(s));
  if(hit)out.push({id,label,ai:id.startsWith('ai-'),evidence:hit.trim().slice(0,240)});
 }
 return out;
}
