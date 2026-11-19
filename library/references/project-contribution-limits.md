# Project Contribution Limits

This registry is the default authored-open-PR target and cap for supported
Warp Speed projects. It was refreshed from public repository policy on 2026-09-16.
Always recheck the selected repository's live policy before publication; a
repository-specific live cap overrides this registry when lower.

| Project | Repository | Warp Speed target/cap | Live upstream per-author cap | Evidence |
| --- | --- | ---: | --- | --- |
| AI PIM Utils | ai-cli/ai-pim-utils | untracked | Unknown | No contributions; hidden from Warp Speed by user decision 2026-09-30 |
| AIQ | NVIDIA-AI-Blueprints/aiq | 5 | Unknown | `CONTRIBUTING.md` has no numeric cap |
| Airflow | apache/airflow | 5 | Unknown | `AGENTS.md` has no numeric cap |
| Gateway API | kubernetes-sigs/gateway-api | 5 | Unknown; recommends one change at a time | Settings changed by the user 2026-11-19. AI-POLICY.md; local initial cap, checked 2026-09-28; human review and human-written public prose required |
| Hadoop | apache/hadoop | 5 | Unknown | No public numeric cap found |
| Spark | apache/spark | 5 | Unknown | No public numeric cap found |
| Superset | apache/superset | 5 | Unknown | No public numeric cap found |
| ClawHub | openclaw/clawhub | 5 | Unknown | `CONTRIBUTING.md` and `AGENTS.md` have no numeric cap |
| Hermes Agent | NousResearch/hermes-agent | 5 | Unknown | `CONTRIBUTING.md` and `AGENTS.md` have no per-author cap |
| Inspect AI | UKGovernmentBEIS/inspect_ai | 4 | None stated | Upstream removed its former cap; accepted-issue policy still applies |
| Inspect Petri | meridianlabs-ai/inspect_petri | 5 | Unknown | `CONTRIBUTING.md` and `AGENTS.md` have no numeric cap |
| Inspect Evals | UKGovernmentBEIS/inspect_evals | 5 | Unknown | Warp Speed default; dashboard restored by user decision 2026-10-16. Upstream accepts PRs only from contributors listed in `APPROVED_CONTRIBUTORS.md`; check eligibility before any launch. |
| Kubernetes | kubernetes/kubernetes | 5 | Unknown | Warp Speed default; AGENTS.md and CONTRIBUTING.md inspected 2026-10-21; delegated community policy and full Prow requirements unverified. Bootstrap only, local preparation; no publication or schedule authorized. |
| Leaflet | Leaflet/Leaflet | 5 | Unknown | No lower public cap found |
| Megatron-LM | NVIDIA/Megatron-LM | 5 | Unknown | `CONTRIBUTING.md` and `AGENTS.md` have no numeric cap |
| NAT | NVIDIA/NeMo-Agent-Toolkit | 5 | Unknown | `docs/source/resources/contributing/index.md` and `AGENTS.md` have no numeric cap; checked 2026-09-17 |
| NeMo Fabric | NVIDIA/NeMo-Fabric | 5 | Unknown | Contributions resumed by the user 2026-10-28. local bootstrap refreshed 2026-10-27 at 07281a40ad9c147f35531551e5d33c162f49321c. CONTRIBUTING.md still restricts PR creation to approved developers; external work needs maintainer adoption. |
| NeMo Relay | NVIDIA/NeMo-Relay | 5 | 3 open PRs including drafts for contributors outside the development team | Contributions resumed by the user 2026-10-28. Local bootstrap 2026-10-27 at 7018fefc1b3d4ea4274cb9fbcf913b4e78241123; contributions paused, no queue or publication authorized. CONTRIBUTING.md requires maintainer discussion before bug-fix PRs and design approval before feature PRs; development-team membership is unverified. |
| NemoClaw | NVIDIA/NemoClaw | 10 | 10 for {{you.github}} in `.github/pr-limits.json`, checked 2026-10-04; recheck before publication | User-configured target/cap 2026-10-04. Contributions resumed by user request 2026-09-29. Launch selected eligible issues and repair existing PRs; honor live author limits and repository gates. |
| OpenClaw | openclaw/openclaw | 5 | 20 | User decision 2026-11-17: new contributions restored. |
| PyTorch | pytorch/pytorch | 5 | Unknown | Settings changed by the user 2026-11-19. Warp Speed PyTorch adapter sets 20; live contribution guide has no numeric author cap |
| REA | morluto/rea | 5 | Unknown | Warp Speed default; no numeric cap in inspected CONTRIBUTING.md or AGENTS.md; checked 2026-10-12. Bootstrap only, local preparation; no publication or schedule authorized. |
| SkillSpector | NVIDIA/SkillSpector | 10 | Unknown | User-configured target/cap; no lower public cap found |
| SkillEvaluator | NVIDIA/SkillEvaluator | 5 | Unknown | `CONTRIBUTING.md` has no numeric cap |
| Slurm | SchedMD/slurm | untracked | Unknown | Contributions are SchedMD Bugzilla patches that need a login to list; hidden from Warp Speed by user decision 2026-09-30 |
| Switchyard | NVIDIA-NeMo/Switchyard | 5 | Unknown | Warp Speed adapter default target 5; added to the queue by user request 2026-11-18 so its PRs are synced and watched. `CONTRIBUTING.md` requires DCO and prohibits force-push unless requested. |
| ts-mono | meridianlabs-ai/ts-mono | 0 new; repair only | Unknown | Cold vault, user decision 2026-09-25: former target 10 inactive; excluded from Train/Launch; repair existing active PRs only. |

`oss-contribution-readme` is a documentation/template adapter, not a repository
with a contribution queue; it has no PR target or cap.
