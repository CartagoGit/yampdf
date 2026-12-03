# Rules for coding agents in this project

Read docs/planning/PLAN.md, docs and planning before modifying code. Technical proposals are validated; product requirements do not change without approval. Do not implement a CSS engine or a template language. Do not introduce a mandatory service/daemon, a global CLI dependency, remote document shipping or automatic data capture. Do not add a framework-specific template interpreter. Do not publish packages, create accounts, use secrets or change licenses without authorization.

Work one sprint at a time. Start with S0. Prefer a small prototype that produces real PDFs and verifiable results over a monorepo full of stubs. Never claim support, performance, security or passing tests without evidence. If you cannot run a test, state why. Keep ADRs and a test log with versions, OS, commands, metrics and failures. Every new decision must state alternatives and consequences. Do not freeze irreversible APIs before validating transport, memory management, dimensions and packaging.

The `.cache/yampdf/` cache is ignored from creation; never add business files or credentials to the repository. Synthetic fixtures. Dependencies with reviewed licenses, pinned versions for tests. Do not run downloaded binaries without integrity/provenance and proper authorization; do not disable the sandbox to hide failures. Keep processes on-demand and clean up even when a job fails.

## Binding project obligations

Read `docs/delendai/PROJECT-POLICY.md` (operational source of truth). Binding summary: **everything in the repo is written in English** (translations excepted, e.g. `docs/planning/es/`), even when the owner chats in Spanish; `develop` is the main branch (WIP/PRs come from it, worktrees + `delendai work publish`); releases only via validated PR `develop`→`main`, tag only on `main`, then rehydrate `develop`; one single reusable Docker toolbox image for missing tools (WSL machine); every UI multi-language and multi-theme with a brand-color primary theme (`assets/branding/`, palette `#0A1E5E #3FE0D0 #F7F0E3 #2E6FD8 #E63946`); canonical branding only in `assets/branding/`; proposals with slices and gates, `bun run validate` as the gate, autonomous, token-cheap, evidence-based work; commits under the owner's name.


<!-- delendai:begin -->

# delendai host hints (auto-generated)

See `docs/delendai/host-hints/agent-instructions.generated.md` for the live agent catalog.

A unit commits after each coherent step; do not leave its work loose until the end.

- Bootstrap §8.2 (keep the main thread cheap) is in effect. Brief subagents with the task and the one fact they cannot find; the prompt cache lasts about an hour, so a large thread awaiting long work takes a turn before then, and one conversation compacts rather than restarting.

<!-- delendai:end -->