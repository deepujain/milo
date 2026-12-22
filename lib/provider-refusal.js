// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// A provider's safety filter refused the content itself. Waiting or resuming the same conversation never passes it.
const REFUSAL=/flagged for possible cyber ?security risk|access_programs\.cyber|cyber_policy_violation|flagged as potentially violating (?:our )?usage policy|invalid_prompt/i;
export const providerRefusal=text=>REFUSAL.test(String(text||''));
const PROVIDERS={codex:'OpenAI',cursor:'Grok Build',claude:'Anthropic',perplexity:'Perplexity',devin:'Devin'};
// The agents that take over refused work, in order.
export const REFUSAL_ORDER=['claude','codex','cursor'];
const named=w=>`${w.label} (${PROVIDERS[w.agent]||w.agent})`;
export const refusalSwitchNote=(from,to)=>`${PROVIDERS[from.agent]||from.label}'s safety filter refused to continue ${from.label} on this work. That is the provider's content filter, not a problem with the work. ${to.label} takes over the same work.`;
export const refusalError=refused=>`The safety filter of ${refused.map(named).join(' and ')} refused to continue this work. That is the provider's content filter, not a problem with the work. No other signed-in agent could take it over.`;
export const REFUSAL_HANDOFF='MILO HANDOFF. Another agent was working on this task until its provider\'s safety filter stopped it mid-turn; its conversation does not carry over. Continue the same task with the same permissions and instructions. Check the current state first: the worktrees and branches, git status and commits, what already ran, and what already exists on GitHub. Do not repeat a step that already completed and do not open a duplicate PR. Then finish the task as asked, ending with the report and blocks it requires.';
