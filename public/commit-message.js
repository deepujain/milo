// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// What is wrong with a commit message the user wrote for a project that forbids AI-written ones. Warp Speed reports each
// problem for the user to fix and never edits the text itself.
export function commitMessageProblems(text){
 const message=String(text||'').replace(/\r\n/g,'\n').replace(/\s+$/,''),lines=message.split('\n'),subject=lines[0]||'';
 if(!message.trim())return ['Write the commit message first.'];
 const out=[];
 if(!subject.trim())out.push('Start with the subject on the first line.');
 if(subject.length>72)out.push(`Keep the subject to 72 characters or fewer. It has ${subject.length}.`);
 if(/\.\s*$/.test(subject))out.push('End the subject without a period.');
 if(lines.length>1&&lines[1].trim())out.push('Leave one blank line between the subject and the body.');
 const long=lines.slice(2).filter(l=>l.length>72).length;
 if(long)out.push(`Wrap the body at 72 characters. ${long===1?'One line is':`${long} lines are`} longer.`);
 if(/\b(?:fix(?:e[sd])?|close[sd]?|resolve[sd]?)\s*:?\s+(?:[\w.-]+\/[\w.-]+)?#\d+/i.test(message))out.push('Leave out GitHub keywords such as "Fixes #123". The issue link belongs in the PR description.');
 if(/(?:^|[\s(])@[A-Za-z\d][\w-]*/.test(message))out.push('Leave out @mentions.');
 if(/^(?:Co-authored-by|Co-developed-by|Assisted-by|Generated-by):/im.test(message))out.push('Leave out co-author and assisted-by trailers.');
 if(message.length>5000)out.push('Keep the commit message under 5000 characters.');
 return out;
}
// The same rules as a checklist the composer ticks off while the user types: todo before any text, then ok or bad.
const RULES=[['subject','Subject of 72 characters or fewer',/subject on the first line|subject to 72/],['period','No period at the end of the subject',/without a period/],['blank','One blank line after the subject',/one blank line/],['wrap','Body lines of 72 characters or fewer',/Wrap the body/],['clean','No "Fixes #123", @mentions or co-author lines',/GitHub keywords|@mentions|trailers/]];
export function commitMessageChecks(text){
 const empty=!String(text||'').trim(),problems=empty?[]:commitMessageProblems(text);
 return RULES.map(([id,label,re])=>({id,label,state:empty?'todo':problems.some(p=>re.test(p))?'bad':'ok'}));
}
