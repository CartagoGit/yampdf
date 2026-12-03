---
id: f-553d326f
title: "S4: compose (imposition, no scaling, explicit overflow) and save (atomic, no overwrite)"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T04:42:28.519Z
last-transition-id: c9e2bc10-6516-4f3f-ae89-d94ec8edd98c
last-correlation-id: c9e2bc10-6516-4f3f-ae89-d94ec8edd98c
last-transition-from: in-progress
last-transition-at: 2026-12-03T04:56:52.142Z
shipped-in:
  - "bab7b74af98f"
---

# f-553d326f — S4: compose (imposition, no scaling, explicit overflow) and save (atomic, no overwrite)

## goal

Complete the roadmap S4 pure-PDF surface: compose imposes source pages onto physical sheets with explicit size/gap/margin, never scales implicitly, and reports OVERFLOW explicitly; save writes bytes atomically without overwriting by default. Both run without the HTML engine.

## why

Roadmap S4: 'Compose/imposition, geometry, no scaling, resources/optimization — size and position within tolerance; explicit overflow; vectors/text preserved in fixtures'. Contract 03-api-contract.md lists compose and save as core operations; labels/catalogs are the target user's main use case.

## non-goals

- No implicit scaling or rotation of source pages
- No new toolbox images (extend the ONE yampdf-toolbox image)
- No HTML engine involvement in compose/save
- No optimize/compress/watermark (post-contract-stability per product doc)

## slices

- global_gate: none

### S1 — compose backend: pypdf imposition in the toolbox + core/pdf/compose.ts
- **Status**: done
- **Files**: `docker/toolbox/Dockerfile`, `new:tools/scripts/pdf/impose.script.py`, `new:core/pdf/compose.ts`, `new:core/pdf/compose.spec.ts`
- **Gate**: none
- **Decisions**: pypdf (BSD, pure python) pinned in the existing toolbox image; row-major shelf layout, new sheet when a row/sheet is full; a single page that cannot fit the usable sheet area is OVERFLOW (never scaled); python helper is a documented necessity exception to the TS tools convention
- acceptance:
  - "`bun test core/pdf/compose.spec.ts` exits 0: 100x50mm labels imposed on A4 with gap/margin within 0.5mm tolerance, no scaling (source MediaBox content preserved), page larger than sheet usable area -> OVERFLOW, no engine process started"
- shipped-in: `bab7b74af98f`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at bab7b74af98f, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g6 (image rebuilt from Dockerfile, pypdf 5.1.0): exit 0, 8/8 pass 48 expects; geometry asserted against real engine MediaBoxes … — row-major shelf layout verified: 10 labels 5mm gap -> 2 sheets of 5; 14 labels gap0 -> sheet 2; boundary A4-on-A4 fits

### S2 — save + contract v0 compose/save shape + public API
- **Status**: done
- **Files**: `new:core/io/save.ts`, `new:core/io/save.spec.ts`, `core/contract/index.ts`, `core/contract/job.schema.json`, `core/index.ts`, `core/README.md`
- **Gate**: none
- **Decisions**: save is a plain IO helper (not a planner job): explicit path, no overwrite by default, write temp file in same dir + rename; compose job shape added to contract v0 (sheet size, gap, margin, inputs)
- acceptance:
  - "`bun test core/io` exits 0: save writes bytes, refuses overwrite by default (IO_ERROR), overwrite:true opt-in, atomic temp+rename; `bun test core/` exits 0 overall with compose()/save() exported and tsc strict clean"
- shipped-in: `bab7b74af98f`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at bab7b74af98f, validate exit 0 and tests 69/69 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g6: bun test core/io exit 0 6/6 (exact bytes roundtrip, overwrite refusal leaves file untouched, opt-in replaces, no .yampdf-sa… — save staging dir in same target dir -> rename atomic on same fs; compose planner branch never starts engine

## acceptance

- `bun test core/pdf/compose.spec.ts` exits 0: 100x50mm labels imposed on A4 with gap/margin within 0.5mm tolerance, no scaling (source MediaBox content preserved), page larger than sheet usable area -> OVERFLOW, no engine process started
- `bun test core/io` exits 0: save writes bytes, refuses overwrite by default (IO_ERROR), overwrite:true opt-in, atomic temp+rename; `bun test core/` exits 0 overall with compose()/save() exported and tsc strict clean
