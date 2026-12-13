// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Factory style assets & department placards mapping Warp Speed to a physical factory floor
// (Production Planner, Raw Materials, Production Line, Machine Operators, Quality Control,
// Repair Department, Finished Goods, Production Metrics, Continuous Improvement).

export const FACTORY_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 20V9l6 4V9l6 4V4h6v16H2z"/><path d="M17 10h.01M17 14h.01M11 16h.01M6 16h.01"/></svg>';

// Robotic PR assembly cart on wheels for the PR Journey rail.
export const CART_SVG='<svg viewBox="0 0 56 38" aria-hidden="true" focusable="false"><g class="fc-crate"><rect x="12" y="5" width="32" height="17" rx="3" class="fc-box"/><path d="M12 11h32" class="fc-strap"/><rect x="23" y="8" width="10" height="6" rx="1.2" class="fc-tag"/><path d="M26 11h4" class="fc-tag-line"/></g><rect x="6" y="21" width="44" height="6" rx="2" class="fc-chassis"/><rect x="8" y="23" width="6" height="2" rx="1" class="fc-led"/><circle cx="15" cy="30.5" r="5" class="fc-wheel"/><circle cx="15" cy="30.5" r="1.8" class="fc-hub"/><circle cx="41" cy="30.5" r="5" class="fc-wheel"/><circle cx="41" cy="30.5" r="1.8" class="fc-hub"/></svg>';

export const FACTORY_DEPARTMENTS={
 projects:'Production Planner · Plant Floor',
 workspace:'Production Line · Workstations',
 prs:'Finished Goods · Pull Requests',
 activity:'Machine Operators · Live Telemetry',
 nudge:'Factory Manager · Shepherd',
 factory:'Production Metrics · Cycle Time & Yield',
 improve:'Continuous Improvement · Kaizen',
 skills:'Standard Operating Procedures',
 guide:'Factory Manual',
 settings:'Plant Controls'
};
