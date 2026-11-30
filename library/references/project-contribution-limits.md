# Project Contribution Limits

This registry is the default authored-open-PR target and cap for supported
Warp Speed projects. It was refreshed from public repository policy on 2026-09-16.
Always recheck the selected repository's live policy before publication; a
repository-specific live cap overrides this registry when lower.

| Project | Repository | Warp Speed target/cap | Live upstream per-author cap | Evidence |
| --- | --- | ---: | --- | --- |
| nvidiagpubeat | eBay/nvidiagpubeat | 5; repair only | Unknown | Existing PRs #38 through #42 only, authorized 2026-11-30 after the first repair group. README legacy Beats/Glide setup and Makefile inspected; refresh upstream policy before repair. |
| Open Math Agents | lefttosolve2/open-math-agents | 3 | Unknown | Settings changed by the user 2026-11-30. Existing proof PRs #133784, #134515 and #135461 only, authorized 2026-11-30 after the first repair group. CONTRIBUTING.md requires the official check-proof result and independent reviews; no self-review. |
| AI PIM Utils | ai-cli/ai-pim-utils | untracked | Unknown | No contributions; hidden from Warp Speed by user decision 2026-09-30 |
| AIQ | NVIDIA-AI-Blueprints/aiq | 0 new; repair only | Unknown | `CONTRIBUTING.md` has no numeric cap. Repair only, user decision 2026-11-19: nothing merged upstream in 116 days. |
| Airflow | apache/airflow | 5 | Unknown | `AGENTS.md` has no numeric cap |
| Gateway API | kubernetes-sigs/gateway-api | 5 | Unknown; recommends one change at a time | Settings changed by the user 2026-11-19. AI-POLICY.md; local initial cap, checked 2026-09-28; human review and human-written public prose required |
| Hadoop | apache/hadoop | 0 new; repair only | Unknown | No public numeric cap found. Repair only, user decision 2026-11-19: our PRs waited about 254 days to merge. |
| Spark | apache/spark | 5 | Unknown | No public numeric cap found |
| Superset | apache/superset | 5 | Unknown | No public numeric cap found |
| ClawHub | openclaw/clawhub | 5 | Unknown | `CONTRIBUTING.md` and `AGENTS.md` have no numeric cap |
| Hermes Agent | NousResearch/hermes-agent | 5 | Unknown | `CONTRIBUTING.md` and `AGENTS.md` have no per-author cap |
| Inspect AI | UKGovernmentBEIS/inspect_ai | 4 | None stated | Upstream removed its former cap; accepted-issue policy still applies |
| Inspect Petri | meridianlabs-ai/inspect_petri | 5 | Unknown | `CONTRIBUTING.md` and `AGENTS.md` have no numeric cap |
| Inspect Evals | UKGovernmentBEIS/inspect_evals | 0 new; repair only | Unknown | Repair only, user decision 2026-11-19: outside PRs wait about 64 days to merge. Dashboard restored by user decision 2026-10-16. Upstream accepts PRs only from contributors listed in `APPROVED_CONTRIBUTORS.md`; check eligibility before any launch. |
| Kubernetes | kubernetes/kubernetes | 5 | Unknown | Warp Speed default; AGENTS.md and CONTRIBUTING.md inspected 2026-10-21; delegated community policy and full Prow requirements unverified. Bootstrap only, local preparation; no publication or schedule authorized. |
| Leaflet | Leaflet/Leaflet | 5 | Unknown | No lower public cap found |
| LiteLLM | BerriAI/litellm | 5 | Unknown | Contributions resumed by the user 2026-11-20. Added by the user 2026-11-19. No numeric author cap found in `CONTRIBUTING.md`, `AGENTS.md` or the PR template. Needs a signed CLA, a fork, a maintainer CI approval for a first contribution and live end-to-end proof with real provider credentials; maintainers often fix fresh issues first and a bot closes the superseded PRs. Local bootstrap at 7865f473435cffc2e666168e1a3fa6a269d5fa3d. |
| Megatron-LM | NVIDIA/Megatron-LM | 5 | Unknown | `CONTRIBUTING.md` and `AGENTS.md` have no numeric cap |
| NAT | NVIDIA/NeMo-Agent-Toolkit | 5 | Unknown | `docs/source/resources/contributing/index.md` and `AGENTS.md` have no numeric cap; checked 2026-09-17 |
| NeMo Fabric | NVIDIA/NeMo-Fabric | 0 new; repair only | Unknown | Repair only, user decision 2026-11-19: no outside PRs merged; members only. Contributions resumed by the user 2026-10-28. local bootstrap refreshed 2026-10-27 at 07281a40ad9c147f35531551e5d33c162f49321c. CONTRIBUTING.md still restricts PR creation to approved developers; external work needs maintainer adoption. |
| NeMo Relay | NVIDIA/NeMo-Relay | 5 | 3 open PRs including drafts for contributors outside the development team | Contributions active, user decision 2026-11-19: launch new work. Local bootstrap 2026-10-27 at 7018fefc1b3d4ea4274cb9fbcf913b4e78241123. CONTRIBUTING.md requires maintainer discussion before bug-fix PRs and design approval before feature PRs; development-team membership is unverified. |
| NeMo Speech | NVIDIA-NeMo/Speech | 5 | Unknown | Contributions resumed by the user 2026-11-20. Added by the user 2026-11-19 as NVIDIA/NeMo, which GitHub redirects here. `CONTRIBUTING.md` and `AGENTS.md` have no numeric author cap and `.github/pr-limits.json` is absent. Outside bug-fix PRs merge (median about 48 days) but need a DCO sign-off that matches the author and a maintainer `/ok to test <sha>` after every push; duplicates are the main failure. The contributor account has pull-only access. Local bootstrap at 16c8a9e64756a33e074b74311ffa52bc18f363a7. |
| NemoClaw | NVIDIA/NemoClaw | 10 | 10 for {{you.github}} in `.github/pr-limits.json`, checked 2026-10-04; recheck before publication | User-configured target/cap 2026-10-04. Contributions resumed by user request 2026-09-29. Launch selected eligible issues and repair existing PRs; honor live author limits and repository gates. |
| OpenAI Agents SDK | openai/openai-agents-python | 5 | Unknown | Settings changed by the user 2026-11-20. Added by the user 2026-11-19. `CONTRIBUTING.md` says pull requests are limited to repository collaborators, including docs and examples; the contributor account has pull-only access, so no PR can be opened. Issues, minimal reproductions and root-cause analysis are the accepted outside route. Local bootstrap at 91fb508a8931016efa793b033147d08cd20308cf. |
| OpenClaw | openclaw/openclaw | 5 | 20 | User decision 2026-11-17: new contributions restored. |
| PhotoCraft | storytold/photocraft | 5 | Unknown | Contributions resumed by the user 2026-11-22. contributions paused. Local bootstrap 2026-11-22 at 976919707a294f2a8d80f112988118d3485bf81a. No numeric cap found in the inspected PhotoCraft policy; recheck before publication. |
| Pydantic AI | pydantic/pydantic-ai | 5 | Unknown | Contributions resumed by the user 2026-11-19. Added by the user 2026-11-19. `CONTRIBUTING.md` and `pr-guard.yml` close non-maintainer PRs unless they link an open issue assigned to the author (docs-only PRs exempt); no numeric author cap found. Local bootstrap at 4df9988f5e54fac97223c0ad989400d04ca3b766. |
| PyTorch | pytorch/pytorch | 5 | Unknown | Settings changed by the user 2026-11-19. Warp Speed PyTorch adapter sets 20; live contribution guide has no numeric author cap |
| REA | morluto/rea | 5 | Unknown | Warp Speed default; no numeric cap in inspected CONTRIBUTING.md or AGENTS.md; checked 2026-10-12. Bootstrap only, local preparation; no publication or schedule authorized. |
| Riemann Hypothesis | leanprover-community/riemann-hypothesis | 5 | Unknown | Contributions resumed by the user 2026-11-21. Added by the user 2026-11-20 by bootstrap only; contributions not authorized. No `CONTRIBUTING.md`, license or numeric cap; repository created 2026-11-20. Byte-exact mirror of a published Lean submission: CI fails any change to `src/` (except `Challenge.lean`), `lean-toolchain`, `lake-manifest.json` or the original `lakefile.toml`, so only verification infrastructure can be contributed. The contributor account has pull-only access (forks allowed). Local bootstrap at 371a1a26d5e17f604428e3a8ce6ce341cf517434. |
| SkillSpector | NVIDIA/SkillSpector | 10 | Unknown | User-configured target/cap; no lower public cap found |
| SkillEvaluator | NVIDIA/SkillEvaluator | 5 | Unknown | `CONTRIBUTING.md` has no numeric cap |
| Slurm | SchedMD/slurm | untracked | Unknown | Contributions are SchedMD Bugzilla patches that need a login to list; hidden from Warp Speed by user decision 2026-09-30 |
| Switchyard | NVIDIA-NeMo/Switchyard | 5 | Unknown | Warp Speed adapter default target 5; added to the queue by user request 2026-11-18 so its PRs are synced and watched. `CONTRIBUTING.md` requires DCO and prohibits force-push unless requested. |
| ts-mono | meridianlabs-ai/ts-mono | 0 new; repair only | Unknown | Cold vault, user decision 2026-09-25: former target 10 inactive; excluded from Train/Launch; repair existing active PRs only. |

`oss-contribution-readme` is a documentation/template adapter, not a repository
with a contribution queue; it has no PR target or cap.
