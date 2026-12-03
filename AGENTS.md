# Rules for coding agents in this project

Read docs/planning/PLAN.md, docs and planning before modifying code. Technical proposals are validated; product requirements do not change without approval. Do not implement a CSS engine or a template language. Do not introduce a mandatory service/daemon, a global CLI dependency, remote document shipping or automatic data capture. Do not add a framework-specific template interpreter. Do not publish packages, create accounts, use secrets or change licenses without authorization.

Work one sprint at a time. Start with S0. Prefer a small prototype that produces real PDFs and verifiable results over a monorepo full of stubs. Never claim support, performance, security or passing tests without evidence. If you cannot run a test, state why. Keep ADRs and a test log with versions, OS, commands, metrics and failures. Every new decision must state alternatives and consequences. Do not freeze irreversible APIs before validating transport, memory management, dimensions and packaging.

The `.cache/yampdf/` cache is ignored from creation; never add business files or credentials to the repository. Synthetic fixtures. Dependencies with reviewed licenses, pinned versions for tests. Do not run downloaded binaries without integrity/provenance and proper authorization; do not disable the sandbox to hide failures. Keep processes on-demand and clean up even when a job fails.

## Binding project obligations (read docs/delendai/PROJECT-POLICY.md)

The full policy lives in `docs/delendai/PROJECT-POLICY.md`; it summarizes and binds:

0. **Language**: everything in the repository is written in **English** — docs, proposals, policies, code, comments and commit messages. The only exception is translations (locale files, `docs/planning/es/`). This holds even when the owner speaks Spanish in chat.
1. **Branches**: `develop` is the main and default branch; the shared checkout only follows it. All WIP/PRs come from `develop`, work happens in worktrees (`delendai work enter`) and lands only via `delendai work publish` after the gate. Never commit directly to `develop` or `main`.
2. **Releases**: always a validated PR `develop` → `main`; the tag is created only on `main`; afterwards `develop` is rehydrated from `main`. This mechanism is permanent.
3. **Environment**: the machine is WSL. Tools missing from the host go into ONE reusable, cumulative Docker toolbox image (`docker/toolbox/`), never twenty images nor invasive installs.
4. **UX/UI**: every visual surface is multi-language (en/es minimum) and multi-theme; the primary theme uses the brand palette (`assets/branding/`: `#0A1E5E`, `#3FE0D0`, `#F7F0E3`, `#2E6FD8`, `#E63946`). The only brand assets are `assets/branding/banner.png`, `logo.png` and `favicon.svg`; reference them, do not duplicate.
5. **Method**: delendai proposals with atomic slices and verifiable acceptance; autonomous work without asking except irreversible decisions; token economy (delegate research to subagents, keep the main thread for orchestration); clean code, SOLID, reuse before duplicating; frequent commits under the owner's name (git is configured as Cartago).
6. **Gate**: `bun run validate` is the local gate; nothing lands uncertified; nothing is declared tested/supported without recorded evidence.


<!-- delendai:begin -->

# delendai host hints (auto-generated)

See `docs/delendai/host-hints/agent-instructions.generated.md` for the live agent catalog.

A unit commits after each coherent step; do not leave its work loose until the end.

- Bootstrap §7 (repo-level rules) is in effect.

<!-- delendai:end -->