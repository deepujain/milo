// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Open PRs by `login` in the repository's own list that the search-backed `--author` listing did not return.
export function missedBySearch(listed=[],rows=[],login=''){
  const me=String(login).toLowerCase(),have=new Set(rows.map(r=>r.number));
  return (Array.isArray(listed)?listed:[]).filter(p=>String(p.author?.login||'').toLowerCase()===me&&!have.has(p.number)).map(p=>p.number);
}
