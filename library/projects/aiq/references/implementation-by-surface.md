# AIQ implementation rules by surface

Moved from the AIQ adapter. Read the section for each surface the change
touches before editing it. Live `AGENTS.md` and the maintainer skills under
`.agents/skills/` win over this file.

## Backend agents and API

- Preserve research graph state transitions, writer-only publication,
  citations, cancellation, checkpointing, and selected-source behavior.
- Treat async jobs, artifacts, WebSockets, auth, and report ownership as public
  contracts. Test success, rejection, failure persistence, and cross-user
  isolation as applicable.
- Sanitize provider exceptions before they can reach model context, logs, or
  API responses. Preserve useful successful evidence when sibling calls fail.
- For concurrency and circuit-breaking changes, test queued, in-flight,
  exception, threshold, late-success, and recovery behavior.

## Sources and tools

- Treat each `sources/*` directory as an independent package.
- Use `FunctionBaseConfig`, `@register_function`, and the package's
  `nat.plugins` entry point.
- Resolve API keys at runtime with `SecretStr`; missing-secret paths must return
  a graceful stub or skip, never crash or leak.
- Register toggleable retrieval sources in `data_source_registry`; general
  tools go directly in the agent's `tools` list.
- Return structured, citation-usable output and cover malformed/empty/provider
  failure responses.

## Configs, prompts, and models

- Copy a shipped profile; do not invent schema fields.
- Keep every LLM alias defined and every role mapping explicit. Protect
  orchestrator, source-router, planner, researcher, writer, clarifier, shallow,
  and summary roles relevant to the profile.
- Keep prompts task-agnostic and preserve citation requirements. Prefer
  structural/behavior tests over brittle literal prompt assertions.
- Validate changed configs with `nat validate --config_file <config>` and any
  repository config validator used by the relevant maintainer skill.

## MCP

- Treat `mcp/` as an independent uv project. Keep `mcp/uv.lock` separate from
  the root lock and run MCP tests with `--project mcp`.
- Document runtime/platform support when dependency changes cross an upstream
  compatibility boundary. Keep root docs, MCP docs, security policy, and agent
  guidance consistent.

Validate:

```bash
uv sync --project mcp --extra dev
uv run --project mcp --extra dev pytest mcp/tests
uv lock --check
uv lock --project mcp --check
```

## UI

- Reuse existing KUI and adapter patterns; preserve auth-aware states.
- For proxy/auth changes, test the integration boundary, not only a helper.
- Include a screenshot for visible changes and validate lint, types, unit tests,
  and build. From `frontends/ui/`:

```bash
npm ci
npm run lint
npm run type-check
npm run test:ci
npm run build
```

## Deployment, docs, and CI

- For container changes, use clean builds plus runtime import/user/entrypoint
  smoke tests; keep Docker documentation exact.
- For Helm/Compose changes, lint or render the relevant assets and exercise the
  affected deployment path when practical.
- Keep workflow permissions least-privilege and preserve copy-pr-bot mirror
  semantics. Do not weaken secret detection, auth, DCO, or code-owner gates.
- Clear notebook outputs and validate notebook/docs links and executable
  commands. Do not claim a documented safety boundary that the selected config
  does not actually attach.

## Durable lessons from merged PRs

Source-linked evidence for these lives in
[recent-merged-prs.md](recent-merged-prs.md).

- Separate release PRs from automated forward-merges; never copy bot PR bodies
  as contributor practice.
- Exact surface proof matters: clean container build plus runtime smoke, API or
  proxy-boundary test, config validation, or real research runs often provide
  stronger evidence than a generic suite alone.
- Reviewers expect docs, examples, notebooks, configs, skills, and runtime
  defaults to stay synchronized.
- Security/reliability changes need negative paths: sanitized exceptions,
  auth-cookie removal, platform support boundaries, structured provider errors,
  in-flight concurrency, and failure recovery.
- Backports should remain content-aligned with the original fix; explicitly
  defer unrelated improvements to avoid release/develop divergence.
