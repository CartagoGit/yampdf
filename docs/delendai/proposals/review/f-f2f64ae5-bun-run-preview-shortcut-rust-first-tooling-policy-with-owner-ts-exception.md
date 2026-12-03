---
id: f-f2f64ae5
title: "bun run preview shortcut + Rust-first tooling policy with owner TS exception"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T22:13:31.064Z
last-transition-id: c595746c-161a-4621-a556-d8ce974f8ca6
last-correlation-id: c595746c-161a-4621-a556-d8ce974f8ca6
last-transition-from: in-progress
last-transition-at: 2026-12-03T22:19:59.567Z
shipped-in:
  - "7975a6e62b78b95c82153bfde0301a7530c29665"
---

# f-f2f64ae5 — bun run preview shortcut + Rust-first tooling policy with owner TS exception

## goal

Owner ergonomics + tooling-language policy: `bun run preview` (and build/parity shortcuts) in package.json; policy §3.1 records the owner's rule that the core is Rust and repo tooling defaults to Rust, with TypeScript+Bun as the owner-sanctioned exception for JS/TS-facing dev tools (preview, gates, wrappers) and plain-Node smokes as version-agnostic proofs.

## why

Owner: 'no estaria de mas tener bun tools/scripts/preview/preview.script.ts en un script de atajo en package.json... me es mas facil hacer bun run preview... si el proyecto esta en rust entiendo que los scripts y el resto de cosas todo deberia estar en rust, excepto lo que yo requiera (como en este caso)'. The preview shortcut is explicitly requested; the tooling-language direction must be recorded honestly in policy.

## non-goals

- No rewrite of existing working TS gates to Rust in this proposal (policy direction recorded; migration is future work only where it adds value)
- No contract changes
- No registry publication

## slices

- global_gate: none

### S1 — package.json shortcuts: bun run preview + build/parity/package aliases
- **Status**: done
- **Files**: `package.json`, `README.md`
- **Gate**: lint
- **Decisions**: Delivered: package.json shortcuts preview/build/test:fixtures/test:pdf/test:engine/test:worker/package/smoke; README Development leads with bun run preview and states library never starts a server. Verified end-to-end: bun run preview cold-built core then served /api/health 4780, killed after check. Commit 2ffb4bd. Gate validate PASS.
- acceptance:
  - "`bun run preview` launches the preview inspector (package.json script exists and resolves to tools/scripts/preview/preview.script.ts); `bun run build`, `bun run test:pdf`, `bun run test:engine`, `bun run test:worker`, `bun run test:fixtures`, `bun run package`, `bun run smoke` shortcuts exist and resolve to real tool paths; `bun run validate` exits 0"
- shipped-in: `2076f082cca1`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 7975a6e62b78, validate exit 0 and tests 29/29 claimed, no recorded run cited; acceptance 1/1: (1) Verified in review worktree claude-opus-4.5-batch-all-g7 at 7975a6e: all 9 shortcuts present in package.json and every target file exists; end-to-end bun run p… — Independent reviewer claude-opus-4.5: S1 verified empirically — shortcuts+targets, validate exit 0 (29 ok), end-to-end preview health ok then killed, README states no-server rule.

### S2 — Policy: Rust-first tooling direction with owner-sanctioned TS+Bun exception
- **Status**: done
- **Files**: `docs/delendai/PROJECT-POLICY.md`, `tools/scripts/validate/validate.script.ts`
- **Gate**: lint
- **Decisions**: Delivered: PROJECT-POLICY §3.1 Tools rewritten — Rust-first tooling direction with explicit owner-sanctioned TS+Bun exception for JS/TS-facing dev tools; .mjs only plain-Node agnostic proofs; shortcuts rule. validate checkShortcuts audits 9 required shortcuts point at real tools. Commit 0467fc4. Gates validate PASS tsc 0.
- acceptance:
  - "`bun run validate` exits 0; PROJECT-POLICY.md §3.1 states the Rust-core/tooling direction and the owner-sanctioned TS+Bun exception (owner is a JS/TS programmer; preview and dev gates stay TS+Bun by explicit owner request) and the plain-Node .mjs necessity exception; the validate gate's policy assertions still pass"
- shipped-in: `2076f082cca1`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 7975a6e62b78, validate exit 0 and tests 29/29 claimed, no recorded run cited; acceptance 1/1: (1) Verified in review worktree claude-opus-4.5-batch-all-g7 at 7975a6e: read PROJECT-POLICY §3.1 — Language direction (owner rule): core Rust, tooling defaults Ru… — Independent reviewer claude-opus-4.5: S2 verified — §3.1 text read, checkShortcuts source read, negative proof FAIL->restore->PASS, validate exit 0 (29 ok), tsc exit 0.

## acceptance

- `bun run preview` launches the preview inspector (package.json script exists and resolves to tools/scripts/preview/preview.script.ts); `bun run build`, `bun run test:pdf`, `bun run test:engine`, `bun run test:worker`, `bun run test:fixtures`, `bun run package`, `bun run smoke` shortcuts exist and resolve to real tool paths; `bun run validate` exits 0
- `bun run validate` exits 0; PROJECT-POLICY.md §3.1 states the Rust-core/tooling direction and the owner-sanctioned TS+Bun exception (owner is a JS/TS programmer; preview and dev gates stay TS+Bun by explicit owner request) and the plain-Node .mjs necessity exception; the validate gate's policy assertions still pass
