// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Light copy-editing of text the user wrote, the use AI policies such as Gateway API's allow: spelling, grammar and
   wording only. The check refuses an edit that adds content, so the text stays the user's own. */
export const TIDY_LIMIT=4000;

export function tidyPrompt(text){
 return `Light copy-edit only. Fix spelling, grammar, punctuation and capitalization in the text between the markers.
Keep the author's words, order, meaning, length, format and tone. Do not add facts, sentences, headings, bullets, links or explanations, and do not remove content.
Keep code spans, numbers, issue and PR references, file names and identifiers exactly as written. Do not use em dashes.
Reply with only the edited text, no preamble and no markers.
<<<
${text}
>>>`;
}

const words=s=>String(s).trim().split(/\s+/).filter(Boolean);
const facts=s=>new Set(String(s).match(/#\d+|`[^`]+`|\b\d[\d.,:/-]*\b|https?:\/\/\S+/g)||[]);

export function lightEdit(original,edited){
 const a=words(original).length,b=words(edited).length;
 if(!String(edited).trim())return {ok:false,reason:'The edit came back empty.'};
 if(b>Math.ceil(a*1.2)+3)return {ok:false,reason:'The edit added content, so Warp Speed kept your text.'};
 if(b<Math.floor(a*0.7))return {ok:false,reason:'The edit dropped content, so Warp Speed kept your text.'};
 const had=facts(original),added=[...facts(edited)].filter(f=>!had.has(f));
 if(added.length)return {ok:false,reason:`The edit added ${added.slice(0,3).join(', ')}, so Warp Speed kept your text.`};
 return {ok:true};
}

export function cleanTidy(out){
 return String(out||'').trim().replace(/^<<<\s*|\s*>>>$/g,'').replace(/^```[a-z]*\n|\n```$/g,'').trim();
}
