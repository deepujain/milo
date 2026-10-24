# Bootstrap task receipt

Outcome: configure NVIDIA/NeMo-Fabric locally in kokoro, with no contribution work.

## Completed playbook steps

1. Confirm canonical repository, public access, main branch and Apache-2.0 license.
2. Verify authenticated gh reads. Connector and transport mutation probes skipped
   by explicit user constraint; no credentials or global configuration changed.
3. Inspect README, AGENTS, contribution/security policy, CODEOWNERS, PR template,
   workflows, manifests, open issue and PR snapshot. Candidate-specific screening
   skipped because no issue is selected during bootstrap.
4. Map runtime, CLI, native bridge, SDK, adapters, schemas and generated surfaces.
5. Map Rust, Python, TypeScript, uv/npm/just, test and documentation commands.
6. Compare coding guidance with source and accepted changes.
7. Inspect merged PRs 355, 348 and 342, including files, bodies and reviews.
8. Inspect closed-unmerged PRs 344, 331 and 330; preserve unknown closure reasons.
9. Extract narrow lessons about backports, test evidence and attribution.
10. Scaffold and populate one adapter, source-linked report, queue policy and
    learning log; add one registry entry.
11. Verify structural layout, project discovery, local links and patch hygiene.

## Decisions and verification

Smallest owning boundary: new library/projects/nemo-fabric plus a registry row.
Evidence ladder: upstream commands are source-inspected, not runtime-tested.
Actual integration proof: discoverProjects returned exactly one NVIDIA/NeMo-Fabric
entry, with this adapter, cap 5, and parsed issue-selection criteria.
kokoro structural validator (including its graph runtime suite) passed.
Local Markdown links and scaffold replacement checks passed. git diff --check passed.
The provisional cap 5 is the kokoro default, not a user-selected queue request.

Graph evidence is in workspace TMPDIR/kokoro-nemo-fabric-bootstrap/graph.
Initial graph initialization rejected an incorrect input key without starting a
run; corrected to the declared input schema. Graph records were populated after
source inspection; their timestamps are recording times, not the inspection times.
Final review performed by the primary agent; no independent reviewer requested.

## Limits and authority

Upstream builds, live inference, protected checks, developer membership and push
transport were not verified. No full development environment was prepared; source
setup includes an excluded Hermes repository. No issue or PR was created, changed,
reviewed, merged or commented on. No branch, worktree, commit or schedule created.
Publication-dependent steps are blocked by this run's local-only authorization;
future publication also requires verified approved-developer access or maintainer
adoption. Neither limit blocks this local bootstrap outcome.
Existing lib/commands.js and server.js changes were preserved.
