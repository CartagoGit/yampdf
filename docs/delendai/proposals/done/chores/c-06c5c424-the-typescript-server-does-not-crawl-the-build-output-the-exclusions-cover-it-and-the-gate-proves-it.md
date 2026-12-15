---
id: c-06c5c424
title: "The TypeScript server does not crawl the build output — the exclusions cover it and the gate proves it"
kind: chore
status: done
type: proposal
track: general
date: 2026-12-08
delendai-version: 0.4.10
createdAt: 2026-12-08T05:40:23.643Z
shipped-in:
  - "29d64825eb618ea43e7ff3a927246b663d2a303a"
  - "c5b5467c97a42771d2fd3b1d46c05df9153bf8cd"
  - "0798175b9c1cb0a9639d65800aa72f5e91ce4282"
---

# c-06c5c424 — The TypeScript server does not crawl the build output — the exclusions cover it and the gate proves it

## goal

The editor must not watch, search or type-check the build output. The Rust target directory and the packaged release are excluded from the TypeScript project and from the file watcher, and the gate proves the exclusions are there.

## why

The owner observed the TypeScript server becoming slow on every change and added an 'exclude' to tsconfig.json. Measured from the repository, the observation is right and the change is directionally correct, but it covers only half of what is needed and one thing it covers is more important than it looks. WHAT WAS MEASURED. The TypeScript PROGRAM is not the problem: 'bun x tsc --noEmit --listFilesOnly' reports 474 files, and zero of them come from core/target or .cache, because the include globs are already narrow (tools/**, apps/**, bindings/ts/**). Three different exclude variants (none, the owner's, and a wider one) all produce the SAME 474-file program. The cost is the WATCHER, and there the gap is real: core/target holds 3103 files in 799M and is REWRITTEN by every 'cargo build --release' — which the core suite runs on every CI job and every local build — so the watcher re-checks thousands of files on every change. It is gitignored (.gitignore:9 'target/'), but files.watcherExclude does NOT read .gitignore, so ignoring it in git does not stop the editor from crawling it. .cache (4332 files, 1.1G) is already excluded from the watcher and from search; node_modules (3086 files) is excluded by the editor's default; dist (24 files) is neither. So the gap is exactly core/target and dist. WHY THE EXCLUDE STILL EARNS ITS PLACE. The exclude does not change today's program, but it makes two impossible things impossible. (1) dist/ holds a PACKAGED COPY of the TypeScript binding: dist/yampdf-linux-x64-0.6.0-slim/bindings/ts/src/client.service.ts is the same module at the same path as the real one. The narrow include keeps it out today; the moment an include broadens, or a tool resolves a module from dist, the typechecker sees a DUPLICATE declaration and fails in a way that looks like a code bug. (2) .cache/delendai/.worktrees/ holds a full copy of the repository for EVERY live worktree (395 TypeScript files at the time of measuring), each carrying its own copies of client.service.ts, index.ts and the test suites. The exclude makes the project immune to both. WHAT IS MISSING from the owner's change. core/target is not in it, and it is the heaviest directory in the workspace; and 'node_modules' as a bare pattern is stated relative to the project root, so '**/node_modules' is added to cover the nested ones (apps/preview/node_modules is a real directory here) without depending on how the editor and the compiler do with their defaults. The watcher and search exclusions live in .vscode/settings.json, which is where the editor reads them, and they are stated explicitly so the file does not depend on the editor's default-merge behaviour.

## non-goals

- No change to what the TypeScript project includes: the include globs stay as they are and the program stays the same 474 files
- No change to the typecheck strictness: the strict settings stay strict and no error is silenced
- No change to the build output itself: nothing is deleted from core/target or dist
- No change to the repository .gitignore: the exclusions that belong to the editor live in the editor settings, and the ones that belong to the compiler live in tsconfig.json
- No change to any product code

## slices

- global_gate: none

### S1 — tsconfig.json excludes the build output from the TypeScript project
- **Status**: done
- **Files**: `tsconfig.json`
- **Gate**: type
- **Decisions**: The exclude names the build output explicitly: node_modules and **/node_modules, dist, .cache, core/target and **/target. The bare 'node_modules' is kept AND the '**/node_modules' form is added, because the nested one (apps/preview/node_modules is a real directory in this repository) must be covered whatever the editor and the compiler do with their defaults. 'core/target' and '**/target' are added because a Rust crate's target directory is build output by definition and this repository has one that is 799M and rewritten on every build. The include globs are NOT touched: the program is the same 474 files before and after, and the proof says so.
- acceptance:
  - "`bun x tsc --noEmit` exits 0 and reports no error — the exclusions do not change what the project type-checks"
  - "`bun x tsc --noEmit --listFilesOnly` reports the same number of files as before the change, so the exclusions are a guard and not a behaviour change"
  - "`grep -n 'core/target' tsconfig.json` shows the Rust build output excluded from the TypeScript project"
  - "`bun run validate` exits 0"
- ledger: {"activeMs":49442,"agent":"minimax-m3.1-flash","at":"2026-12-08T05:43:52.442Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/minimax-m3.1-flash/c-06c5c424-S1/tsconfig-excludes-build-output","wallMs":49442}
- shipped-in: `c5b5467c97a4`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at c5b5467c97a4, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 4/4: (1) exact commit c5b5467c97a4 typecheck log is clean; exact validator passes. (2) exact parent and c5b5467c delivery list-files outputs each contain 474 files using the same pinned TypeScript and matching app package versions. (3) exact-delivery grep receipt shows core/target exclusion. (4) exact c5b5467c validator receipt ends validate: PASS. — Independent review passed for S1 at exact delivery c5b5467c97a42771d2fd3b1d46c05df9153bf8cd. Exact parent/delivery list-file count, matching locked packages, typecheck, Rust target exclusion and validator receipts are documented in .cache/yampdf/checkpoints/audit-2026-12-12/review-swarm/release/c-06c5c424-s1-s2.json. No publish.

### S2 — The editor does not watch or search the build output
- **Status**: done
- **Files**: `.vscode/settings.json`
- **Gate**: type
- **Decisions**: files.watcherExclude and search.exclude both name core/target/** and dist/**, alongside the .cache/** that was already there. The watcher is the lever that actually matters: it does not read .gitignore, so a gitignored build directory is still crawled on every change. The patterns are stated explicitly, including **/node_modules/**, so the file does not depend on how the editor merges its defaults with the user's.
- acceptance:
  - "`grep -n 'core/target' .vscode/settings.json` shows the Rust build output excluded from the file watcher"
  - "`grep -n 'core/target' .vscode/settings.json` shows the Rust build output excluded from search"
  - "`grep -n 'dist' .vscode/settings.json` shows the packaged release excluded from the watcher and from search"
  - "`bun run validate` exits 0"
- shipped-in: `0798175b9c1c`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 0798175b9c1c, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 4/4: (1) exact delivery grep output says files.watcherExclude core/target/** true. (2) exact delivery grep output says search.exclude core/target/** true. (3) exact delivery grep output says files.watcherExclude dist/** true and search.exclude dist/** true. (4) exact 0798175b9c1c validator receipt ends validate: PASS. — Independent review passed for S2 at exact delivery 0798175b9c1cb0a9639d65800aa72f5e91ce4282. Exact editor exclusion grep and validator receipts are documented in .cache/yampdf/checkpoints/audit-2026-12-12/review-swarm/release/c-06c5c424-s1-s2.json. No publish.

### S3 — The gate proves the exclusions are there
- **Status**: done
- **Files**: `tools/scripts/validate/validate.script.ts`
- **Gate**: type
- **Decisions**: A check in the local gate reads tsconfig.json and .vscode/settings.json and fails when a build-output path is not excluded. It exists so that a future edit which drops one of the exclusions is caught by the gate and not by an editor that has quietly become slow: a rule that is only written down is a rule that decays, and this repository's whole method is that a rule is PROVED. The check names the paths it requires, so the failure says exactly which one is missing. It reads the two files and compares their declared sets against the required ones; it does not measure the editor's behaviour, which cannot be measured from a terminal.
- acceptance:
  - "`bun run validate` exits 0 and the gate reports that the build output is excluded from the TypeScript project and from the editor"
  - "`bun run validate` exits 1 when tsconfig.json no longer excludes core/target, and the failure names the path that is missing (the negative proof: the entry is removed, the gate fails naming it, the entry is restored and the gate passes again)"
  - "`bun run validate` exits 1 when .vscode/settings.json no longer excludes core/target from the watcher, and the failure names the path that is missing (the negative proof: the entry is removed, the gate fails naming it, the entry is restored and the gate passes again)"
  - "`bun x tsc --noEmit` exits 0 (the whole project typechecks)"
- shipped-in: `29d64825eb61`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 29d64825eb61, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 4/4: (1) exact-delivery receipt records exit 0, the validator line `ok build output is excluded from the TypeScript project and the editor`, and `validate: PASS`. (2) disposable exact-commit worktree removed only the tsconfig core/target entry; validator exited 1 naming `tsconfig.json is missing core/target`; restoration ret… (3) disposable exact-commit worktree removed only the watcher core/target/** entry while retaining search; validator exited 1 naming the missing watcher key; resto… (4) exact-delivery typecheck exited 0 with no output. — Independent review of S3 only passed at exact delivery 29d64825eb618ea43e7ff3a927246b663d2a303a. Evidence receipt .cache/yampdf/checkpoints/audit-2026-12-12/review-swarm/oldest/c-06c5c424-s3.md records positive validator, whole-project typecheck and both negative exclusion gate oracles plus restoration. S1 and S2 remain unjudged because their own exact criteria receipts are incomplete. No finish or publish.

## acceptance

- `bun x tsc --noEmit` exits 0 and reports no error — the exclusions do not change what the project type-checks
- `bun x tsc --noEmit --listFilesOnly` reports the same number of files as before the change, so the exclusions are a guard and not a behaviour change
- `grep -n 'core/target' tsconfig.json` shows the Rust build output excluded from the TypeScript project
- `bun run validate` exits 0
- `grep -n 'core/target' .vscode/settings.json` shows the Rust build output excluded from the file watcher
- `grep -n 'core/target' .vscode/settings.json` shows the Rust build output excluded from search
- `grep -n 'dist' .vscode/settings.json` shows the packaged release excluded from the watcher and from search
- `bun run validate` exits 0
- `bun run validate` exits 0 and the gate reports that the build output is excluded from the TypeScript project and from the editor
- `bun run validate` exits 1 when tsconfig.json no longer excludes core/target, and the failure names the path that is missing (the negative proof: the entry is removed, the gate fails naming it, the entry is restored and the gate passes again)
- `bun run validate` exits 1 when .vscode/settings.json no longer excludes core/target from the watcher, and the failure names the path that is missing (the negative proof: the entry is removed, the gate fails naming it, the entry is restored and the gate passes again)
- `bun x tsc --noEmit` exits 0 (the whole project typechecks)

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"minimax-m3.1-flash","at":"2026-12-08T05:40:28.241Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"phase":"create","unit":"wip/create/minimax-m3.1-flash/c-06c5c424-all/ts-build-output-exclusions"}
