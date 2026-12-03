# Rules for coding agents in this project

Read docs/planning/PLAN.md, docs and planning before modifying code. Technical proposals are validated; product requirements do not change without approval. Do not implement a CSS engine or a template language. Do not introduce a mandatory service/daemon, a global CLI dependency, remote document shipping or automatic data capture. Do not add a framework-specific template interpreter. Do not publish packages, create accounts, use secrets or change licenses without authorization.

Work one sprint at a time. Start with S0. Prefer a small prototype that produces real PDFs and verifiable results over a monorepo full of stubs. Never claim support, performance, security or passing tests without evidence. If you cannot run a test, state why. Keep ADRs and a test log with versions, OS, commands, metrics and failures. Every new decision must state alternatives and consequences. Do not freeze irreversible APIs before validating transport, memory management, dimensions and packaging.

The `.cache/yampdf/` cache is ignored from creation; never add business files or credentials to the repository. Synthetic fixtures. Dependencies with reviewed licenses, pinned versions for tests. Do not run downloaded binaries without integrity/provenance and proper authorization; do not disable the sandbox to hide failures. Keep processes on-demand and clean up even when a job fails.

## Binding project obligations

Operational source of truth: `docs/delendai/PROJECT-POLICY.md` (read it before working). Binding summary:

- **English only**: every repository artifact (docs, proposals, code, comments, commit messages) is written in English; the only exception is translations (locale files, `docs/planning/es/`). This binds even when the owner speaks Spanish in chat.
- `develop` is the main and default branch; the shared checkout only follows it; WIP/PRs come from `develop`; work in worktrees (`delendai work enter`) and land only via `delendai work publish` with the gate. Committing directly to `develop` or `main` is forbidden.
- Releases ALWAYS via validated PR `develop` → `main`; tag only on `main`; then rehydrate `develop` from `main`.
- WSL machine: tools missing from the host go into ONE reusable Docker toolbox image (`docker/toolbox/`), never multiple images nor invasive installs.
- Every visual surface: multi-language (en/es minimum) and multi-theme; primary theme with the brand palette `#0A1E5E #3FE0D0 #F7F0E3 #2E6FD8 #E63946`. Canonical branding only in `assets/branding/` (banner.png, logo.png, favicon.svg); reference, do not duplicate.
- delendai proposals with atomic slices and verifiable acceptance; `bun run validate` is the local gate; autonomous work without asking (except irreversible product/license/publishing decisions); token economy: delegate research to subagents and keep the main thread for orchestration; clean code and recorded empirical evidence; commits and pushes under the owner's name (git configured as Cartago).

<!-- delendai:begin -->

# delendai host hints (auto-generated)

See `docs/delendai/host-hints/agent-instructions.generated.md` for the live agent catalog.

A unit commits after each coherent step; do not leave its work loose until the end.

- Bootstrap §8.1 (Copilot close-marker contract) is in effect. Save a fact, rule or feedback about this project in `/memories/repo/`, never in the user scope `/memories/`, which every workspace reads; the user scope holds only what is true of the person in every project.

<!-- delendai:end -->