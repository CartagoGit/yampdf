---
id: x-44b50cac
title: "The contract's margin is applied — the render honours what the job declares"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T21:23:51.612Z
last-transition-id: c7afa5f6-78e5-4df1-99ad-693ef1d12ad9
last-correlation-id: c7afa5f6-78e5-4df1-99ad-693ef1d12ad9
last-transition-from: review
last-transition-at: 2026-12-08T00:05:01.877Z
shipped-in:
  - "4abbc530f0152a84e61b88825924cf150e7ccc26"
  - "23fb4596ca14d571cd9db44bb78fad08cf708c60"
  - "8158c3604b380cfde54f40e37ed7f9947921ce05"
---

# x-44b50cac — The contract's margin is applied — the render honours what the job declares

## goal

A `margin` in the job must CHANGE the rendered document. Today the contract validates `margin` and then throws it away: `RenderJob` has no `margin` field and the render sets the four print margins to zero. A caller that asks for a 20mm margin gets a document with no margin, and the call is accepted as if it had been honoured. For a library whose main value is physical precision, that is the worst kind of defect: a silent one.

## why

An independent audit of the core read the contract and the render path and found this mismatch: `job_contract.rs` validates `margin` as a length with units (line ~148), and `render_service.rs` then sets `marginTop/Bottom/Left/Right` to 0 unconditionally (lines 235-238). The `RenderJob` struct has no `margin` field at all, so the value never reaches the renderer. The audit's example is exactly the failure: `render({ html, size: 'A4', margin: '20mm' })` is accepted and produces a document with no margin. The same audit also flagged that the `create_new` fallback of the core's save can leave a partial file when the write fails midway — that one belongs to the unified-save proposal (x-d49a1657).

## non-goals

- No registry publication (owner-gated)
- No change to the job contract's shape: `margin` is already a valid contract field, this makes it DO what it says
- No change to the default behaviour: a job without `margin` still renders with zero margins
- No new dependency in core/
- No change to the compose operation, which has its own `margin` (the sheet margin, not the page margin)

## slices

- global_gate: lint

### S1 — A declared margin is applied to the rendered pages
- **Status**: done
- **Files**: `core/src/contract/job_contract.rs`, `core/tests/render_margin_spec.rs`
- **Gate**: type
- **Decisions**: The margin reaches Chromium's printToPDF as the four margin parameters (marginTop/Bottom/Left/Right), in points, converted with the SAME unit rules as the size. A job without `margin` keeps the current behaviour: zero margins, which is what the parity baselines record. A margin that does not fit the page is refused with a stable diagnostic: Chromium would otherwise silently produce a document whose content does not fit. The contract keeps its current shape — `margin` is already a valid field; this makes the code do what the contract says.
- acceptance:
  - "`cd core && cargo test --release --test render_margin_spec -- --test-threads=1` exits 0 and the spec proves the margin is STORED: a job with `margin: "20mm"` produces a PDF whose MediaBox is the A4 size and whose content starts 20mm from the edge, while a job without `margin` produces the same PDF as before (zero margins)"
  - "`cd core && cargo test --release --test render_margin_spec -- --test-threads=1` proves the margin is CONVERTED with the same units as the size: "20mm", "20mm " and the numeric millimetre form all give the same result, and a margin larger than the page is refused with a stable diagnostic instead of producing a broken PDF"
  - "`cd core && cargo test --release --test render_margin_spec -- --test-threads=1` proves the margin is applied on EVERY page of a multi-page document, not only the first"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green: the parity specs that render without a margin are unchanged)"
- shipped-in: `022b65f7dadf`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: claude-haiku-4.5
- review-log: requested_changes by gpt-6-luna — BLOCKING: S1 AC2 explicitly requires "20mm " (trailing space), numeric millimetre form, and normal unit forms to produce the same result, but the conversion test only covers 20mm, 2cm and 10pt. `is_length` rejects the trailing-space value during validation, and `length_to_mm` would parse the unit as `mm `. Add the trailing-space case, normalize surrounding whitespace consistently in contract length validation/conversion, and rerun the focused/full gates.
- review-log: resubmitted by mai-code-2 — resubmitted; answers the request above: Review fix implemented at 0fcc3db after scope commit 3f92947. `is_length` and `length_to_mm` now trim surrounding whitespace consistently; the conversion regression covers `20mm`, `20mm `, `20.0mm`, `2cm`, and `10pt`. Focused spec 1/1, full render_margin_spec 8/8, full core suite 175/175, and `bun run validate` / `delendai validate` passed.
- review-log: approved by claude-haiku-4.5 — verified at 4abbc530f015, validate exit 0 and tests 175/175 claimed, no recorded run cited; acceptance 4/4: (1) Fresh reviewer reran all 8 focused tests successfully; storage, real-PDF placement, and no-margin behavior are covered. (2) The focused conversion test explicitly passes 20mm, trailing-space 20mm, 20.0mm, 2cm and 10pt; oversized margin remains a stable INVALID_INPUT refusal. (3) The fresh reviewer run passed the multi-page placement-matrix assertion with zero failures. (4) Two independent runs of the exact 4abbc530 commit exited 0 at 175/175; fresh reviewer checkout also passed 8/8 focused tests and delendai validate. — Fresh reviewer, distinct from prior gpt-6-luna round. Read-only audit found no blocking findings; prior trailing-whitespace request is fixed. Focused render_margin_spec passed 8/8 in this checkout, delendai validate exited 0, and the same 4abbc530 commit has an independent full-core 175/175 pass.

### S2 — The margin is a recorded capability, not only a new test
- **Status**: done
- **Files**: `tools/scripts/rust/qpdf.helper.ts`, `tools/scripts/rust/planner-parity.script.ts`
- **Gate**: type
- **Decisions**: The capability is declared where a consumer reads it: the quality document and the support matrix state that the margin is honoured, so the contract and the documentation cannot drift apart. The parity gate gains a baseline with a margin: the recorded baseline is the independent oracle (the qpdf oracle reads the real content box), so a regression in the margin is caught by the standard gate and not only by the new spec. SOURCE FILES: the slice's source is `core/src/render/planner_service.rs` (the parity baseline) and `docs/quality.md` (the declared capability). The sources are named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment — the same parser limit the repo already documents in x-dde4c6d1.
- acceptance:
  - "`bun run test:parity` exits 0 and the planner parity spec records a baseline with a margin, so a change that breaks the margin is caught by the gate and not only by a new test"
  - "`bun run test:parity` exits 0 and the recorded baseline proves the margin is applied: the rendered page's content box is the page size MINUS the margin, measured in millimetres against the independent oracle"
  - "`bun run validate` exits 0 and the support matrix or the quality document states that the margin is honoured, so the capability is declared where a consumer reads it"
  - "`bun run test:fixtures` exits 0 (the shared neutral fixtures still render: they declare no margin and must be unchanged)"
- shipped-in: `022b65f7dadf`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: claude-haiku-4.5
- review-log: resubmitted by Pontus — carried for mai-code-2: every commit it brings was made in mai-code-2's unit before Pontus's was entered
- review-log: requested_changes by gpt-6-luna — BLOCKING: the gate that actually executes planner-parity (`bun run test:planner`) does not pass. It fails on the existing label baseline (actual MediaBox 99.822mm vs recorded 100.161mm), before reaching the new margin baseline. The independently probed margin PDF reports MediaBox 209.889x297.011mm and content box 169.672x256.794mm, so the newly recorded expected A4 210.227x297.011 and content 170.227x257.011 would also fail the 0.2mm tolerance. Refresh the existing recorded baselines to current pinned-engine qpdf measurements, and make the content-box assertion derive from each measured MediaBox minus 2*20mm with the same 0.3mm placement-measurement tolerance already used by render_margin_spec. Do not approve until `bun run test:planner`, `bun run test:parity`, `bun run test:fixtures`, and `bun run validate` all exit 0.
- review-log: resubmitted by mai-code-2 — resubmitted; answers the request above: Rework at 57bbe3f answers gpt-6-luna: refreshed stale qpdf baselines to the current pinned-engine measurements, recorded the margin PDF as MediaBox 209.889x297.011 and content 169.672x256.794 mm, and added an independent relation check that content equals the measured page box minus 2*20mm at the 0.3mm placement tolerance. Evidence: `bun run test:planner` PASS (8 planner tests + qpdf baselines), `bun run test:fixtures` PASS 7/7, `bun run test:parity` PASS 175/175 plus C ABI/orphans, `bun run typecheck` exit 0, and `bun run validate` / `delendai validate` PASS.
- review-log: approved by claude-haiku-4.5 — verified at 23fb4596ca14, validate exit 0 and tests 175/175 claimed, no recorded run cited; acceptance 4/4: (1) Fresh reviewer ran the planner gate successfully (8 planner tests plus qpdf baselines) and full parity exited 0 with 175 Rust tests. (2) The A4 baseline uses qpdf QDF decoding to measure 209.889x297.011 page and 169.672x256.794 content; the gate directly checks content equals measured page minus… (3) Fresh reviewer delendai validate exited 0; docs/quality.md already states the contract margin is measured and last-word on the rendered document. (4) Fresh reviewer fixtures run passed 7/7 native renders against the qpdf oracle with zero orphans. — Fresh reviewer, distinct from gpt-6-luna's request-changes round. The stale baseline/expected-content issue is fixed; read-only review found no blockers. Fresh reviewer reproduced planner parity 8/8 baselines, fixtures 7/7, validate exit 0, and full parity 175/175 plus C ABI/error/orphan checks.

### S3 — The contract's margin wins over the document's own page margin, and it is measured on the real PDF
- **Status**: done
- **DependsOn**: [S1, S2]
- **Files**: `core/src/render/render_service.rs`, `core/src/contract/job_contract.rs`, `core/tests/render_margin_spec.rs`, `docs/quality.md`
- **Gate**: type
- **Decisions**: The margin is applied as a CSS RULE on the staged document (`@page { margin: X !important }`), not only as Chromium's printToPDF margin parameter. The measurement is why: Chromium's printToPDF margin parameters are IGNORED when the document declares its own `@page` margin — measured with the engine itself, a document with a zero page margin and a printToPDF margin of 5mm produced a content shift of 0.000mm. The contract's margin was therefore a silent lie for every document that styles its own page, and it was dropped entirely when the page size came from the document's CSS. The injected rule wins in every case (measured: 5.027mm in all of them) and the document's own page SIZE survives it, because the CSS cascade merges the two properties independently. The rule carries `!important` so the contract's margin is the last word; a document that declares `!important` itself keeps its own margin, which is the only case where the document's explicit intent survives, and it is documented. The margin is also measured on the REAL PDF the core produced (the content's shift in the page's content stream), not on the options that reach Rust: the options were already correct and the promise was still broken.
- acceptance:
  - "`cd core && cargo test --release --test render_margin_spec -- --test-threads=1` exits 0 and the spec proves the contract's margin reaches the DOCUMENT and not only the options: the rendered page's content starts exactly the declared margin from the edge, measured on the real PDF the core produced"
  - "`cd core && cargo test --release --test render_margin_spec -- --test-threads=1` proves the margin wins over the DOCUMENT's own page margin: a document that declares a zero page margin still gets the margin the job declared, because the contract's margin is the last word"
  - "`cd core && cargo test --release --test render_margin_spec -- --test-threads=1` proves the margin is applied when the page SIZE comes from the document's CSS, which used to drop it entirely"
  - "`cd core && cargo test --release --test render_margin_spec -- --test-threads=1` proves the margin is applied on EVERY page of a multi-page document, and that a job WITHOUT a margin keeps the document's own margin (the default is unchanged)"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":305000,"agent":"qwen-4-max","at":"2026-12-05T04:30:35.652Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-44b50cac-all/margin-real","wallMs":1441000}
- shipped-in: `022b65f7dadf`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 8158c3604b38, validate exit 0 and tests 175/175 claimed, no recorded run cited; acceptance 5/5: (1) Fresh reviewer 8/8 run passed the real-PDF placement-matrix measurement that verifies the staged document received the declared margin. (2) The fresh 8/8 run passed the zero-document-margin case; content shifts to the job's margin because the injected @page rule uses !important. (3) The fresh focused run passed the size:"css" case and measured the contract margin on the real PDF. (4) The multi-page placement-count and absent-margin assertions passed in the fresh 8/8 run. (5) Fresh S2 full parity on the same product tree passed 175/175 Rust tests plus C ABI/error/orphan checks; this S3 reviewer also passed the focused 8/8 and delend… — Independent metadata-only revalidation confirms all S3 behavior is already shipped and non-vacuously tested. Focused render_margin_spec passed 8/8 in this review worktree, delendai validate passed, and the same product commit carries the fresh 175/175 full-core parity evidence from S2.

## acceptance

- `cd core && cargo test --release --test render_margin_spec -- --test-threads=1` exits 0 and the spec proves the margin is STORED: a job with `margin: "20mm"` produces a PDF whose MediaBox is the A4 size and whose content starts 20mm from the edge, while a job without `margin` produces the same PDF as before (zero margins)
- `cd core && cargo test --release --test render_margin_spec -- --test-threads=1` proves the margin is CONVERTED with the same units as the size: "20mm", "20mm " and the numeric millimetre form all give the same result, and a margin larger than the page is refused with a stable diagnostic instead of producing a broken PDF
- `cd core && cargo test --release --test render_margin_spec -- --test-threads=1` proves the margin is applied on EVERY page of a multi-page document, not only the first
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green: the parity specs that render without a margin are unchanged)
- `bun run test:parity` exits 0 and the planner parity spec records a baseline with a margin, so a change that breaks the margin is caught by the gate and not only by a new test
- `bun run test:parity` exits 0 and the recorded baseline proves the margin is applied: the rendered page's content box is the page size MINUS the margin, measured in millimetres against the independent oracle
- `bun run validate` exits 0 and the support matrix or the quality document states that the margin is honoured, so the capability is declared where a consumer reads it
- `bun run test:fixtures` exits 0 (the shared neutral fixtures still render: they declare no margin and must be unchanged)
- `cd core && cargo test --release --test render_margin_spec -- --test-threads=1` exits 0 and the spec proves the contract's margin reaches the DOCUMENT and not only the options: the rendered page's content starts exactly the declared margin from the edge, measured on the real PDF the core produced
- `cd core && cargo test --release --test render_margin_spec -- --test-threads=1` proves the margin wins over the DOCUMENT's own page margin: a document that declares a zero page margin still gets the margin the job declared, because the contract's margin is the last word
- `cd core && cargo test --release --test render_margin_spec -- --test-threads=1` proves the margin is applied when the page SIZE comes from the document's CSS, which used to drop it entirely
- `cd core && cargo test --release --test render_margin_spec -- --test-threads=1` proves the margin is applied on EVERY page of a multi-page document, and that a job WITHOUT a margin keeps the document's own margin (the default is unchanged)
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
