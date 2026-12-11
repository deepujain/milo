// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Cursor's sandbox runs each agent shell command as zsh reading its command on fd 5 and a state snapshot through cat on
   fd 3. Now and then that cat never gets its input, and the agent waits on the shell for good. Such a shell is found by
   that shape and its age, and only under the run's own agent process. */
export const STUCK_SHELL_MS=10*60000;

export const etimeMs=s=>{const m=/^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/.exec(String(s).trim());return m?((+(m[1]||0)*24+ +(m[2]||0))*60*60+ +m[3]*60+ +m[4])*1000:0;};

export function stuckSandboxShells(ps,root,minMs=STUCK_SHELL_MS){
 const rows=String(ps).split('\n').map(l=>/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/.exec(l)).filter(Boolean).map(([,pid,ppid,etime,command])=>({pid:+pid,ppid:+ppid,ms:etimeMs(etime),command}));
 const kids=new Map();for(const r of rows)kids.set(r.ppid,[...(kids.get(r.ppid)||[]),r]);
 const under=new Set(),walk=pid=>{for(const k of kids.get(pid)||[])if(!under.has(k.pid)){under.add(k.pid);walk(k.pid);}};walk(Number(root));
 const byPid=new Map(rows.map(r=>[r.pid,r]));
 const stuck=[];
 for(const r of rows){
  if(!under.has(r.pid)||!/^(?:\S*\/)?cat$/.test(r.command.trim())||r.ms<minMs)continue;
  const shell=byPid.get(r.ppid);if(!shell||!/__cursor_command/.test(shell.command))continue;
  const box=byPid.get(shell.ppid),sandbox=box&&/cursorsandbox/.test(box.command)?box:null;
  stuck.push([r.pid,shell.pid,...(sandbox?[sandbox.pid,...(kids.get(sandbox.pid)||[]).map(k=>k.pid).filter(p=>p!==shell.pid)]:[])]);
 }
 return stuck.flat();
}
