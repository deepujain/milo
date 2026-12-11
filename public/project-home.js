// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Home identity is shared by allowance protection, repair focus and project ranking.
export const DEFAULT_PRIORITY_PROJECTS=['nvidia--nemoclaw','nvidia--nemoclaw--v1'];
export function quotaSettings(settings={}){
 const q=settings.quotaProtection||{};
 return {enabled:q.enabled!==false,threshold:q.threshold??20,priorityProjects:q.priorityProjects||DEFAULT_PRIORITY_PROJECTS,manual:q.manual||{}};
}
export function quotaPriority(project,settings={}){
 const ids=quotaSettings(settings).priorityProjects;
 return project?.id?ids.includes(project.id):ids.includes(project?.repo?.toLowerCase().replaceAll('/','--'));
}
