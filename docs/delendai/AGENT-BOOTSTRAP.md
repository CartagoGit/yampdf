# YamPdf agent bootstrap (canonical source of truth)

Every agent working in this repository reads this file first. `AGENTS.md`, `CLAUDE.md` and `.github/copilot-instructions.md` are thin pointers here; the operational policy detail lives in `docs/delendai/PROJECT-POLICY.md`. If any copy drifts, this file and the policy win.

## Read before working

1. `docs/delendai/PROJECT-POLICY.md` — binding obligations (language, branches, releases, Docker, UX, method, gates), including [public distribution and product acceptance (§2.2)](PROJECT-POLICY.md#22-public-distribution-and-product-acceptance-owner-requirements).
2. `docs/planning/PLAN.md` — product specification and guiding principle; then the numbered planning docs in its reading order.
3. `docs/delendai/proposals/` — the work queue; pick work through delendai (`auto_work`), never freelance outside a proposal.

## Product rules (constraints, not suggestions)

- YamPdf is an importable dependency to generate, repeat, merge and compose PDFs with modern HTML/CSS. One core, idiomatic adapters per language.
- Do NOT implement a CSS engine or a template language. Do NOT interpret frameworks (Angular/React/Vue/Livewire). The host language resolves data and templates; YamPdf receives resolved HTML/CSS.
- No mandatory service/daemon, no global CLI dependency, no resident processes by default, no remote document shipping, no automatic data capture.
- Do not publish packages, create accounts, use secrets or change licenses without the owner's explicit authorization.
- Work one sprint at a time, starting with S0 (`docs/planning/ROADMAP.md`). Prefer a small prototype producing real PDFs over a monorepo of stubs.
- Never claim support, performance, security or passing tests without executed, recorded evidence. If a test cannot run, say why. Keep ADRs and a test log (versions, OS, commands, metrics, failures). Every new decision states alternatives and consequences.
- Do not freeze irreversible APIs before validating transport, memory management, dimensions and packaging.
- `.cache/` is ignored from creation; never commit business files or credentials. Synthetic fixtures only. Reviewed licenses, pinned versions for tests. No downloaded binaries without integrity/provenance checks and authorization; never disable the sandbox to hide failures. Processes on-demand, cleanup even on failure.

## Binding obligations (summary — full text in PROJECT-POLICY.md)

0. **English only** in every repo artifact; translations (locale files, `docs/planning/es/`) are the sole exception. Binds even when the owner chats in Spanish.
1. **`develop` is the main/default branch.** Shared checkout only follows it. Work in worktrees (`delendai work enter`), land only via `delendai work publish` after the gate. Never commit directly to `develop` or `main`.
2. **Releases**: validated PR `develop` → `main`; tag only on `main`; then rehydrate `develop` from `main`. Permanent mechanism.
3. **One Docker toolbox image** (`docker/toolbox/`) for any tool missing from the WSL host — cumulative and reusable, never many images nor invasive installs.
4. **Every visual surface**: multi-language (en/es minimum), multi-theme; primary theme uses the brand palette `#0A1E5E #3FE0D0 #F7F0E3 #2E6FD8 #E63946`. Canonical brand assets only in `assets/branding/` (banner.png, logo.png, favicon.svg); reference, never duplicate.
5. **Method**: delendai proposals with atomic slices and verifiable acceptance; autonomous work without asking except irreversible product/license/publishing decisions; token economy (delegate research to subagents, main thread orchestrates); clean code, SOLID, reuse before duplicating; commit per coherent step under the owner's name (git configured as Cartago).
6. **Gate**: `bun run validate` (declared in `validationMatrix`); `delendai validate` journals the evidence; nothing lands uncertified.
7. **Apps/tools**: runnable applications live under `apps/` (the preview is an app, not a repository tool); TypeScript/Bun tooling lives under `tools/scripts/{purpose}/{name}.script.ts`; other kinds use `tools/{kind}/{name}.{kind}.ts`. Non-TS only by documented necessity (PROJECT-POLICY §3.1). No new `.sh`/`.mjs` tools.

## Workflow mechanics (verified in this repo)

- Start a unit: `delendai work enter --proposal=<id> --slice=<slice> --agent=<model-id>`; edit/commit ONLY in the worktree it prints; pass it as `checkout` to delendai tools.
- Proposal authoring: mark creations `new:<path>`, removals `del:<path>`; acceptance lines name a command in backticks; no open decisions.
- Peer review: implementer submits (`proposal_review submit`), a DIFFERENT agent approves with empirical evidence (`evidence.commitHash` = the delivering merge, `validateExitCode: 0`, acceptance criteria covered). Reviewer never transitions a proposal it judged.
- Closing: run `delendai validate` in the unit (journals evidence), then `delendai proposals transition <id> done --reason=… --checkout=<unit>`; publish the unit.
- Runtime state under `.cache/` is untracked; never `git add` it.
- Set `DELENDAI_AGENT_ID` to the real model id (maker-model-version-tier) before delendai/git calls.