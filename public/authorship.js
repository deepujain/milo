// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Project rules that ask for the contributor's own words or review. The user reads every description, comment, commit
// message and line before it lands, so with standing authorship authority none of them holds a PR.
export const AUTHORSHIP_LABELS=new Set(['ai-no-replies','ai-own-description','ai-own-commit','ai-human-review']);
export const authorshipAuthority=settings=>settings?.authorshipAuthority===true||settings?.descriptionAuthority===true;
export const authorshipHolds=(labels,settings)=>authorshipAuthority(settings)?(labels||[]).filter(l=>!AUTHORSHIP_LABELS.has(l.id)):(labels||[]);
export const authorshipHeld=(labels,settings,id)=>authorshipHolds(labels,settings).some(l=>l.id===id);
