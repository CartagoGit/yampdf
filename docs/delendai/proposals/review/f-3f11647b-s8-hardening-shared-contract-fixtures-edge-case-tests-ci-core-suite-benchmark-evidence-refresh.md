---
id: f-3f11647b
title: "S8: hardening — shared contract fixtures, edge-case tests, CI core suite, benchmark evidence refresh"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T07:35:48.472Z
last-transition-id: 202e14bc-d60c-427c-b547-8becf42a6520
last-correlation-id: 202e14bc-d60c-427c-b547-8becf42a6520
last-transition-from: in-progress
last-transition-at: 2026-12-03T07:50:07.585Z
shipped-in:
  - "0b4e19d20deb"
---

# f-3f11647b — S8: hardening — shared contract fixtures, edge-case tests, CI core suite, benchmark evidence refresh

## goal

Roadmap S8 first slice: versioned shared fixtures executable by every SDK (quality doc minimum cases), edge-case negative tests (damaged PDFs, permission errors, engine failure cleanup, two simultaneous jobs, blocked network resources), CI runs the core contract suite + bindings smoke on Linux, and a refreshed benchmark record on the described reference machine. Visual regression and native macOS/Windows runners stay deferred honestly (no runners here).

## why

Quality doc: shared declarative fixtures + independent oracle, minimum cases list, benchmark gate with reference machine, CI per change with core contracts. S0-S7 built the surface; S8 hardens it with the negative/edge cases and makes CI execute the real suite, not just structure checks.

## non-goals

- No visual regression baselines yet (needs calibrated DPI pipeline + human review — deferred, documented)
- No macOS/Windows native runners (not available; no support claimed)
- No registry publication (owner permission gate)
- No PDF-hash-only comparisons (timestamps/IDs vary — oracle checks structure/geometry/text)

## slices

- global_gate: none

### S1 — Shared fixtures + edge-case negative tests (damaged PDF, permissions, engine failure, concurrent jobs, blocked network)
- **Status**: done
- **Files**: `new:fixtures/contract/cases.json`, `new:core/contract/fixtures.spec.ts`, `new:core/hardening.spec.ts`
- **Gate**: none
- **Decisions**: fixtures/contract/cases.json is the versioned declarative list each SDK can execute; oracle = qpdf --json (independent of the renderer); no visual baselines yet; concurrency test uses two planner instances in parallel
- acceptance:
  - "`bun test core/contract/fixtures.spec.ts core/hardening.spec.ts` exits 0: shared cases (grid/flex/calc/gradient/SVG/@page/breaks/tables, 100x50+A4+mixed, unicode+local fonts, callback labels, scss imports) render real PDFs verified by independent qpdf oracle (pages/boxes/text-bearing); damaged PDF -> PDF_INVALID, permission error -> IO_ERROR, engine failure -> cleanup zero orphans, two simultaneous jobs both succeed, blocked network resource does not hang (load-only default)"
- shipped-in: `0b4e19d20deb`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 0b4e19d20deb, validate exit 0 and tests 17/17 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g6: 17/17 pass (7 fixtures + 10 hardening); qpdf oracle independent of renderer; damaged/truncated PDFs error never silent; rea… — callback-labels case covered by repeat host-callback tests in planner/bindings suites; visual baselines deferred honestly in docs/quality.md

### S2 — CI executes core suite + bindings smoke; benchmark evidence refresh; docs
- **Status**: done
- **Files**: `.github/workflows/validate.yml`, `new:docs/planning/S8-RESULTS.md`, `new:docs/quality.md`, `README.md`
- **Gate**: none
- **Decisions**: CI engine download cached per lockfile; bindings smoke (python host runtime) in CI; PHP smoke stays local-toolbox (documented); benchmark = existing bench tool re-run, p50/p95 + RSS recorded, no network during measurement
- acceptance:
  - "CI workflow runs bun test core/ (engine provisioned via fetch script) + tsc + validate on Linux PR/push; `bun tools/scripts/spike/bench.script.ts` evidence recorded in S8-RESULTS.md with reference machine description; docs/quality.md states what is tested vs deferred honestly; README reflects current state"
- shipped-in: `0b4e19d20deb`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 0b4e19d20deb, validate exit 0 and tests 114/114 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g6: full suite 114/114 0 fail 282 expects (156.7s), tsc clean, validate PASS; workflow inspected: gate + core-suite (engine cac… — bench re-run by implementer on develop; reviewer verified suite+workflow+docs; CI execution itself will be observed on the PR for the next release

## acceptance

- `bun test core/contract/fixtures.spec.ts core/hardening.spec.ts` exits 0: shared cases (grid/flex/calc/gradient/SVG/@page/breaks/tables, 100x50+A4+mixed, unicode+local fonts, callback labels, scss imports) render real PDFs verified by independent qpdf oracle (pages/boxes/text-bearing); damaged PDF -> PDF_INVALID, permission error -> IO_ERROR, engine failure -> cleanup zero orphans, two simultaneous jobs both succeed, blocked network resource does not hang (load-only default)
- CI workflow runs bun test core/ (engine provisioned via fetch script) + tsc + validate on Linux PR/push; `bun tools/scripts/spike/bench.script.ts` evidence recorded in S8-RESULTS.md with reference machine description; docs/quality.md states what is tested vs deferred honestly; README reflects current state
