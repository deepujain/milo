# Switchyard bootstrap evidence

Observed 2026-09-22 at main `107f79853395b89eea26620cad7ca63a80b13ea0`.

- [CONTRIBUTING.md](https://github.com/NVIDIA-NeMo/Switchyard/blob/107f79853395b89eea26620cad7ca63a80b13ea0/CONTRIBUTING.md): fork/main, DCO, follow-up commits, required CI Success and DCO, validation commands, issue agreement for larger work.
- [AGENTS.md](https://github.com/NVIDIA-NeMo/Switchyard/blob/107f79853395b89eea26620cad7ca63a80b13ea0/AGENTS.md): crate ownership and small changes.
- [CI](https://github.com/NVIDIA-NeMo/Switchyard/blob/107f79853395b89eea26620cad7ca63a80b13ea0/.github/workflows/ci.yml): aggregate gate and Python/Rust lanes. Docs, package portability and getting-started workflows supply conditional additional checks.
- [CodeRabbit configuration](https://github.com/NVIDIA-NeMo/Switchyard/blob/107f79853395b89eea26620cad7ca63a80b13ea0/.coderabbit.yaml): automatic incremental review disabled.
- [PR 807](https://github.com/NVIDIA-NeMo/Switchyard/pull/807): maintainer directed target-configured reasoning dialect in runner/client; current branch implements that direction. Earlier bot review is stale.
- [PR 816](https://github.com/NVIDIA-NeMo/Switchyard/pull/816): merged narrow Responses correction, source evidence for bounded fixes.
- [PR 817](https://github.com/NVIDIA-NeMo/Switchyard/pull/817): closed duplicate of #803; author identified missed covering-PR ledger.
- [PR 818](https://github.com/NVIDIA-NeMo/Switchyard/pull/818): maintainer closed duplicate of approved #627.

Toolchain: Rust 1.96.1/edition 2024, Cargo, uv, Ruff, mypy, pytest,
maturin/PyO3, MkDocs and cargo doc. No code changed or tests executed during
bootstrap. No upstream numeric author cap or cryptographic signing mandate was
found. Exact branch-protection API visibility is not assumed. Refresh before use.
