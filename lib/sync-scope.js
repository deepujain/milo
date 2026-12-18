// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* The projects a background refresh reads from GitHub. A project that has never synced is included, so one added
   through setup, the API or another machine fills in its open and merged counts without anyone opening its page.
   A branch project is read through its repository project. */
export const refreshableProjects=(projects=[])=>projects.filter(p=>p?.provider==='github'&&!p.branchOf);
