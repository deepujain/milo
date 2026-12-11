// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Engine compatibility entrypoint. Browser clients use the existing status URL
// so a safe, deferred server reload does not break module loading.
export {EXECUTION_VERSION,EXECUTION_STATES,executionFacts,currentExecution,executionStep} from './pr-status.js';
