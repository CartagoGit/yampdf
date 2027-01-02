# Rules for coding agents in this project

**Canonical source of truth: [`docs/delendai/AGENT-BOOTSTRAP.md`](docs/delendai/AGENT-BOOTSTRAP.md).** Read it before working; binding obligations live in [`docs/delendai/PROJECT-POLICY.md`](docs/delendai/PROJECT-POLICY.md) (English-only repo — translations excepted; `develop` main branch, worktrees + `delendai work publish`; releases only via validated PR `develop`→`main`, tag on `main`, then rehydrate `develop`; one reusable Docker toolbox image on this WSL machine; every UI multi-language and multi-theme with the brand palette; proposals with gates; evidence-based autonomous work; commits under the owner's name).

This file is a thin pointer: edit the bootstrap, not this copy.

<!-- delendai:begin -->

# delendai host hints (auto-generated)

See `docs/delendai/host-hints/agent-instructions.generated.md` for the live agent catalog.

A unit commits after each coherent step; do not leave its work loose until the end.

- Bootstrap §8.2 (keep the main thread cheap) is in effect. Brief subagents with the task and the one fact they cannot find; the prompt cache lasts about an hour, so a large thread awaiting long work takes a turn before then, and one conversation compacts rather than restarting.

<!-- delendai:end -->