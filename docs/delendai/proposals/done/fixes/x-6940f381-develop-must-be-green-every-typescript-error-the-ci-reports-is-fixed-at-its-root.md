---
id: x-6940f381
title: "develop must be GREEN — every TypeScript error the CI reports is fixed at its root"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.3.0
createdAt: 2026-12-05T17:29:59.440Z
shipped-in:
  - "b33de2c75703875aa68347cba4cfad9b4ee99051"
  - "99b480f3a46e04a2b1f5052267033eb632601c24"
---

# x-6940f381 — develop must be GREEN — every TypeScript error the CI reports is fixed at its root

## goal

The integration branch must pass its own gate. Today `bunx tsc --noEmit` reports nine errors and the CI run fails on the typecheck, so every delivery is certified against a branch that does not compile.

## why

An independent audit read the GitHub Actions logs of the current develop and found the CI RED: the typecheck job fails with nine diagnostics and the workflow audit job fails with it, so the final aggregator never runs and the whole PR suite is skipped. The audit named every site: four unchecked index reads and a string compared with a number in `tools/scripts/ci/workflows.script.ts` (the audit's own new code), an incompatible `string | [string, string]` in the preview's editor spec, and two untyped module imports (pdf.js and Less) that the preview's new features brought in. The audit's judgement is the right one: the fix is to resolve the OFFICIAL type declarations, never to loosen the strict checks or to sprinkle `any`. The certification gap is the deeper problem: a delivery is certified on ITS branch, and the merge that follows can introduce errors nobody proved were absent — so the gate that runs on the integrated result is the one that matters.

## non-goals

- No registry publication (owner-gated)
- No change to the strict TypeScript settings: the checks stay strict
- No `any` and no `@ts-ignore`: every error is fixed at its root
- No change to what the preview does: only how its types are declared

## slices

- global_gate: none

### S1 — The CI audit's own type errors are fixed
- **Status**: done
- **Files**: `tools/scripts/ci/workflows.script.ts`
- **Gate**: lint
- **Decisions**: Four unchecked index reads become explicit: the line the loop reads falls back to an empty string, and the indent is read with the optional chain. The string compared with a number is split in two: the INDEX of the filters block is compared with 0 and the TEXT is what carries the paths, so the audit says which path is uncovered. SOURCE FILE: `tools/scripts/ci/workflows.script.ts`. It is declared in Files: it carries no `src/`-like segment, so the file-token resolver keeps it whole.
- acceptance:
  - "`bunx tsc --noEmit` exits 0 and reports no error in `tools/scripts/ci/workflows.script.ts`"
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit still refuses a workflow whose filters do not watch `docker/**` and `releases/**`"
- shipped-in: `b33de2c75703875aa68347cba4cfad9b4ee99051`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: minimax-m3.1-flash
- review-log: approved by minimax-m3.1-flash — verified at b33de2c75703, validate exit 0 and tests 78/78 claimed, no recorded run cited; acceptance 2/2: (1) `bun x tsc --noEmit` exits 0 (whole project) and reports no error in that file (2) exits 0 on the real workflows, and the negative proof was RUN: I copied the audit and the three workflows into an isolated tree, deleted the 'docker/**' and 'r… — Reviewed as an independent reviewer (not the implementer, qwen-4-max). Audited the slice's delivering commit b33de2c75703875aa68347cba4cfad9b4ee99051, which touches only tools/scripts/ci/workflows.script.ts, the file the slice declares.

The fix is at the ROOT and not a loosening: the unchecked index reads became explicit fallbacks, the indent is read with the optional chain, and the string that was compared with a number was split into an INDEX comparison against 0 plus the text that carries the paths. The check that names the uncovered path can now actually run — which is why the negative proof below passes where the old code could not have produced it.

Non-goals hold: tsconfig.json is untouched by the delivery and still carries strict:true and noUncheckedIndexedAccess; the delivery adds no `any`, no @ts-ignore and no @ts-expect-error (the only textual matches for 'any' are the words 'no `any`, no hand-written stub' inside the commit's own comment); nothing is published.

No blocking finding on this slice.

### S2 — The preview's type errors are fixed with the OFFICIAL declarations
- **Status**: done
- **Files**: `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/src/client/style-compiler.ui.ts`, `apps/preview/tests/editor.spec.ts`, `package.json`
- **Gate**: type
- **Decisions**: pdf.js ships its OFFICIAL declarations at `pdfjs-dist/types/src/pdf.d.ts`; the import points at the ESM build (`pdfjs-dist/build/pdf.mjs`), which carries no types of its own. A local ambient declaration resolves that module to the official ones, so `getDocument` and `GlobalWorkerOptions` are typed by the library itself and the implicit `any` on the page disappears with them. Less ships no declarations, so `@types/less` is added as a devDependency — the types the ecosystem publishes, not a hand-written stub. The editor spec asserts the example's SIZE, which may be a name or a `[width, height]` tuple: the assertion reads the shape it really has instead of pretending it is always a string. SOURCE FILES: the three preview files and the manifest. The preview sources are named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `tools/scripts/preview/ui/pdfview.ui.ts` is read as `scripts/preview/ui/pdfview.ui.ts` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1.
- acceptance:
  - "`bunx tsc --noEmit` exits 0 and reports no error in `tools/scripts/preview/ui/pdfview.ui.ts` — the pdf.js module resolves to the library's own declarations"
  - "`bunx tsc --noEmit` exits 0 and reports no error in `tools/scripts/preview/ui/style-compiler.ui.ts` — the Less module resolves to the published `@types/less`"
  - "`bunx tsc --noEmit` exits 0 and reports no error in `tools/scripts/preview/editor.spec.ts` — the example's size is asserted in the shape it has"
  - "`bunx tsc --noEmit` exits 0 (the whole project typechecks) and `bun run validate` exits 0"
- shipped-in: `b8c5aa75e370af034bcec3aece8d58a09f4de531`
- ledger: {"activeMs":71919,"agent":"qwen-4-max","at":"2026-12-05T17:39:02.919Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-6940f381-S2/preview-types","wallMs":71919}

What is wrong: the slice's declared Files no longer exist on develop. The preview moved from tools/scripts/preview/ to apps/preview/ in 4472e346dc55, which renamed all three:
  tools/scripts/preview/ui/pdfview.ui.ts      -> apps/preview/src/client/pdfview.ui.ts
  tools/scripts/preview/ui/style-compiler.ui.ts -> apps/preview/src/client/style-compiler.ui.ts
  tools/scripts/preview/editor.spec.ts          -> apps/preview/tests/editor.spec.ts
The deliverable cannot be certified against paths that no longer exist, so the slice cannot be approved as declared.

How to reproduce: `git diff 99b480f3a46e 99b480f3a46e -- tools/scripts/preview/ui/pdfview.ui.ts` resolves to nothing on develop; `ls tools/scripts/preview/ui/` in the review unit says 'No such file or directory'; the current paths are apps/preview/src/client/pdfview.ui.ts, apps/preview/src/client/style-compiler.ui.ts and apps/preview/tests/editor.spec.ts, and the substance (the ambient declaration at apps/preview/src/client/pdfjs.d.ts, @types/less 3.0.8 in apps/preview/package.json) travelled with the move.

What must hold to approve: the slice's Files must name the paths as they stand — apps/preview/src/client/pdfview.ui.ts, apps/preview/src/client/style-compiler.ui.ts and apps/preview/tests/editor.spec.ts — so the delivery can be certified against the tree it actually lands in. The code itself needs no change.
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: glm-5.3-flash
- review-log: requested_changes by minimax-m3.1-flash — The delivery 99b480f3a46e is correct and its substance still holds — the pdf.js ambient declaration resolves the ESM module to the library's own types, @types/less is the published Less types, and the editor spec still asserts the example's size in the shape it really has (I verified all three where they live now, and the delivered assertion is byte-for-byte the one in the file today). What is wrong is the SLICE RECORD, not the code.
- review-log: resubmitted by qwen-4-max — resubmitted; answers the request above: the Files are amended to the paths as they stand after the preview move (4472e346dc55); the code needed no change — the pdf.js ambient declaration, the published @types/less and the shape-reading size assertion all travel with the move (delivering commit 99b480f3a46e04a2b1f5052267033eb632601c24)
- review-log: approved by glm-5.3-flash — verified at 99b480f3a46e, validate exit 0 and tests 38/38 claimed, no recorded run cited; acceptance 4/4: (1) Whole-project `bunx tsc --noEmit` exit 0 in the review unit at develop head 10ff336e. The file now lives at apps/preview/src/client/pdfview.ui.ts (the preview … (2) tsc exit 0 with no error in the file at its current path apps/preview/src/client/style-compiler.ui.ts; apps/preview/package.json declares "@types/less": "3.0.8… (3) tsc exit 0 with no error in apps/preview/tests/editor.spec.ts; lines 373-380 branch on typeof e.size === 'string' and assert the tuple's length and entries oth… (4) Both run to completion in the review unit's worktree: `bunx tsc --noEmit` exit 0; `bun run validate` PASS with exit 0 (23 checks ok) — Verified as an independent reviewer (implementer was qwen-4-max; round-1 reviewer minimax-m3.1-flash). The round-1 objection (Files naming pre-move paths under tools/scripts/preview/) is resolved: the slice's Files now name apps/preview/src/client/pdfview.ui.ts, apps/preview/src/client/style-compiler.ui.ts and apps/preview/tests/editor.spec.ts. I certified the delivery at those current paths on develop head 10ff336e: whole-project `bunx tsc --noEmit` exits 0; the ambient declaration apps/preview/src/client/pdfjs.d.ts resolves 'pdfjs-dist/build/pdf.mjs' to the official pdfjs-dist/types/src/pdf; @types/less 3.0.8 is declared in apps/preview/package.json; the editor spec asserts the example size in its real shape (string name vs [w,h] tuple) and passes 38/38; `bun run validate` exits 0. The acceptance prose still cites the pre-move paths (echoed above verbatim as the document declares them); the substance was proven where the code actually lives.

## acceptance

- `bunx tsc --noEmit` exits 0 and reports no error in `tools/scripts/ci/workflows.script.ts`
- `bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit still refuses a workflow whose filters do not watch `docker/**` and `releases/**`
- `bunx tsc --noEmit` exits 0 and reports no error in `tools/scripts/preview/ui/pdfview.ui.ts` — the pdf.js module resolves to the library's own declarations
- `bunx tsc --noEmit` exits 0 and reports no error in `tools/scripts/preview/ui/style-compiler.ui.ts` — the Less module resolves to the published `@types/less`
- `bunx tsc --noEmit` exits 0 and reports no error in `tools/scripts/preview/editor.spec.ts` — the example's size is asserted in the shape it has
- `bunx tsc --noEmit` exits 0 (the whole project typechecks) and `bun run validate` exits 0

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"qwen-4-max","at":"2026-12-05T17:30:02.286Z","generation":1,"models":[{"model":"qwen-4-max","role":"primary"}],"phase":"create","unit":"wip/create/qwen-4-max/x-6940f381-all-G2/green-develop"}
