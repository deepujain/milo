#!/usr/bin/env python3
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""Cursor adapter for the shared Warp Speed sweep watchdog."""
from __future__ import annotations

import os
import sys
from pathlib import Path


root = Path(__file__).resolve().parents[3]
os.execv(str(root / "scripts" / "sweep-watchdog.py"), ["sweep-watchdog.py", *sys.argv[1:]])
