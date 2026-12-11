// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { NAME } from './brand.js';

/* Steps a person took on PRs by talking to an agent in chat: asking about a PR, or about a project's PRs while it was
   open, means it had to be looked after. A pasted screenshot or link carries no PR number, so the PRs the agent names
   in its answer to it count too. Read from Cursor chat transcripts; chats that Warp Speed itself started open
   with a long agent prompt and are skipped. */
const AGENT_OPENING = new RegExp(`^(You are|Your charter|MEMORY TIDY|${NAME}|The following|Continue|Implement the plan)`, 'i');

function stamp(text) {
  const m = /<timestamp>(?:\w+, )?([^<(]+?)\s*(?:\(UTC([+-]\d{1,2})(?::?(\d{2}))?\))?<\/timestamp>/.exec(text);
  if (!m) return null;
  const off = m[2] ? ` GMT${m[2][0]}${m[2].slice(1).padStart(2, '0')}${m[3] || '00'}` : '';
  return Date.parse(`${m[1].replace(/,(?=\s*\d{1,2}:)/, '')}${off}`) || null;
}

// The messages a person typed in one chat transcript, with the agent's answer, or nothing when an agent started the chat.
export function humanMessages(jsonl, fallbackAt = 0) {
  const out = []; let at = fallbackAt, first = true;
  for (const line of String(jsonl).split('\n')) {
    if (!line.trim()) continue;
    let j; try { j = JSON.parse(line); } catch { continue; }
    const text = (j.message?.content || []).map(c => c?.text || '').join(' ');
    if (j.role === 'assistant' && out.length) { out[out.length - 1].reply += `${text}\n`; continue; }
    if (j.role !== 'user') continue;
    const q = /<user_query>([\s\S]*?)<\/user_query>/.exec(text);
    if (!q) continue;
    const body = q[1].trim();
    if (first) { first = false; if (body.length > 600 || AGENT_OPENING.test(body)) return []; }
    at = stamp(text) || at;
    out.push({ at, text: body, pointed: /<image_files>|\[Image\]|localhost:\d+\/\?page=|github\.com\/[^\s/]+\/[^\s/]+\/pull\//.test(text), reply: '' });
  }
  return out;
}

const words = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function projectNames(projects) {
  const names = new Map(), firsts = new Map();
  for (const p of projects) {
    const short = String(p.repo || p.id || '').split('/').pop();
    names.set(p.repo, new Set([words(short), words(p.name)].filter(n => n.length >= 3)));
    const head = words(short).split(' ')[0];
    if (head.length >= 4) firsts.set(head, firsts.has(head) ? null : p.repo);
  }
  for (const [head, repo] of firsts) if (repo) names.get(repo).add(head);
  return names;
}
const openAt = (pr, at) => (Date.parse(pr.createdAt) || 0) <= at && !(Date.parse(pr.mergedAt || pr.closedAt) < at);

// Which PRs each message touched: the ones it names, or every open PR of a project it asks about in general.
export function chatTouches(messages, prs, projects) {
  const names = projectNames(projects), byNumber = new Map(), out = {};
  for (const pr of prs) byNumber.set(pr.number, [...(byNumber.get(pr.number) || []), pr]);
  const touch = (pr, at) => { (out[pr.id] ||= []).push({ at: new Date(at).toISOString(), what: 'chat' }); };
  const numbers = text => [...text.matchAll(/(?:#|pull\/|[?&]pr=|\bPR\s+)(\d{2,7})\b/gi)].map(m => Number(m[1]));
  const naming = (text, nums, at) => {
    const said = words(decodeURIComponent(text.replace(/%(?![0-9a-f]{2})/gi, '%25')));
    const mentioned = repo => names.get(repo)?.size && [...names.get(repo)].some(n => ` ${said} `.includes(` ${n} `));
    for (const n of nums) {
      const hits = (byNumber.get(n) || []).filter(pr => openAt(pr, at));
      const named = hits.filter(pr => mentioned(pr.repo));
      for (const pr of named.length ? named : hits.length === 1 ? hits : []) touch(pr, at);
    }
    return mentioned;
  };
  for (const { at, text, pointed, reply } of messages) {
    const nums = numbers(text), mentioned = naming(text, nums, at);
    if (pointed && reply) naming(reply, numbers(reply), at);
    if (nums.length || !/\bprs*\b|pull requests?/i.test(text)) continue;
    for (const pr of prs) if (mentioned(pr.repo) && openAt(pr, at)) touch(pr, at);
  }
  for (const id of Object.keys(out)) out[id] = out[id].filter((t, i, all) => all.findIndex(x => x.at === t.at) === i);
  return out;
}

async function transcripts(root, since) {
  const files = [];
  let projects = []; try { projects = await readdir(root); } catch { return files; }
  for (const project of projects) {
    const dir = join(root, project, 'agent-transcripts');
    let chats = []; try { chats = await readdir(dir); } catch { continue; }
    for (const chat of chats) {
      const file = chat.endsWith('.jsonl') ? join(dir, chat) : join(dir, chat, `${chat}.jsonl`);
      const info = await stat(file).catch(() => null);
      if (info?.isFile() && info.mtimeMs >= since) files.push({ file, mtimeMs: info.mtimeMs });
    }
  }
  return files;
}

export async function scanChatTouches({ root, prs, projects, since }) {
  const messages = [];
  for (const { file, mtimeMs } of await transcripts(root, since)) {
    const text = await readFile(file, 'utf8').catch(() => '');
    for (const m of humanMessages(text, mtimeMs)) if (m.at >= since) messages.push(m);
  }
  return chatTouches(messages, prs, projects);
}
