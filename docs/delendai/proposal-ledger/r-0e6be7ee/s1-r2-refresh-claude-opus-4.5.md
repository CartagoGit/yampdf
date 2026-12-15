# r-0e6be7ee S1 — round-2 stale-verdict refresh (claude-opus-4.5)

Date: 2026-12-03 (UTC session). Reviewer: claude-opus-4.5 (round-1 approver). Implementer: qwen-4-max.
Review unit: `wip/review/claude-opus-4.5/batch-all-G6/s1-refresh`, worktree `.cache/delendai/.worktrees/claude-opus-4.5-batch-all-g6`, HEAD `e886a8bce95372a64051d1851d72bbc41f6caf51` (= origin/develop after fetch; includes the newer delivery merge `5860da4c61755e812d9c999884d4c84de48a3320`).

## Why this refresh

Close preflight reported stale-verdict: "S1 was approved at 74af92e2f003 and delivered again by 5860da4c6175". The newer delivery is the S2 wording fix; S1's own files are untouched by it. This record is the fresh empirical verification of S1 on the newer delivery.

## Newer delivery scope (check 5)

`git show 5860da4c --stat` (merge of `wip/create/qwen-4-max/r-0e6be7ee-all/domain-layout`):

- `bindings/ts/README.md` | 2 +- (title reworded, PROVISIONAL removed)
- `docs/engine-management.md` | 2 +- (title reworded)
- `tools/scripts/validate/validate.script.ts` | 24 ++++++++-------- (wording audit made recursive)

`git diff --stat 74af92e2 e886a8bc -- core/src core/Cargo.toml` → EMPTY. S1's domain layout and naming-audit substrate are byte-identical to the round-1 approved state.

## Checks (all run in the review worktree at e886a8bc)

1. Layout: all 8 domain folders each with mod.rs present — contract, engine, render, pdf, io, styles, transport, abi. Bins at `core/src/bin/yampdf_worker/main.rs` + `core/src/bin/yampdf_engine/main.rs`. `core/Cargo.toml` explicit paths at lines 24 and 28. PASS.
2. `cargo build --release` in core/ → exit 0 (cold build in this worktree). `cargo test --release -- --test-threads=1` → exit 0, **27/27** (suites 10+6+5+6, plus 0-test binaries; 0 failed). No cold-build orphan-engine flake this round; single clean run.
3. `bun tools/scripts/rust/worker-parity.script.ts` → exit 0. TS: 15 pass; Python: 10 tests OK; PHP: exit 0 (all checks); zero orphan engine processes. WORKER PARITY PASS. Engine via YAMPDF_ENGINE=/home/cartago/_projects/yampdf/.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell.
4. `bun run validate` → exit 0, `validate: PASS`, ok line: "Rust naming audited (23 files, {name}_{type}.rs) + 8 domain folders".
   Negative proof: planted `core/src/contract/bad.name.rs` → `bun run validate --only=rustNaming` FAILED (exit 1) naming it: "core/src/contract/bad.name.rs: Rust source must be {name}_{type}.rs (points are illegal in module names) or lib/main/mod.rs". Deleted → re-run PASS exit 0. Tree clean afterwards (git status --porcelain empty).
5. Newer delivery did not alter S1 structure — see diff above (empty on core/src + core/Cargo.toml).
6. `bunx tsc --noEmit` → exit 0.

## Verdict

S1 acceptance holds on the newer delivery. Acceptance criterion (verbatim from the proposal doc):

"`cargo build --release` and `cargo test --release -- --test-threads=1` in core/ exit 0 with core/src grouped into domain folders (contract/, engine/, render/, pdf/, io/, styles/, transport/, abi/), each with mod.rs; `bun tools/scripts/rust/worker-parity.script.ts` exits 0 (TS15/Py10/PHP) proving public API unchanged; `bun run validate` exits 0 including a Rust naming audit that every core/src/**/*.rs file is {name}_{type}.rs or lib.rs/main.rs/mod.rs"

Evidence: layout intact (8 domains + mod.rs, bins, explicit Cargo paths); cargo build 0 / cargo test 27/27 exit 0; worker-parity exit 0 TS15/Py10/PHP; validate exit 0 with rustNaming ok (23 files, 8 domains); negative naming proof FAIL→delete→PASS; newer delivery 5860da4c only README titles + validate recursive wording audit; tsc 0. Verified at develop head e886a8bce95372a64051d1851d72bbc41f6caf51.

**APPROVE** on e886a8bc (the current develop head, which includes 5860da4c).

## Tool anomaly (recorded for the operator)

The fresh approve could not be recorded through `proposal_review` on delendai 0.4.4 (stable):

- `proposal_review action=approve` (MCP and `delendai review approve` CLI, claim held via review_claim commit 1418a713) → refused: "nothing is in review (status: done); submit it first".
- `action=submit` → refused: "slice is already approved (done); open a new slice for further work".
- `action=reopen` → refused by design: "an approved slice is never reopened".
- `delendai work revalidate --proposals=r-0e6be7ee --slice=S1 --shipped-in=5860da4c…` → refused: "a live unit holds r-0e6be7ee" (four qwen-4-max units hold the proposal; revalidate requires no live unit).
- `slice_amend` refuses an approved slice; hand-off `openReviewRounds` skips done slices.

So the stale-verdict gate's prescribed remedy ("record a fresh approve on the newer commit") has no open tool path while the slice stands `review-state: done` and live implementer units hold the proposal. This ledger entry records the fresh verification and verdict as documents-only evidence in the review unit; settling the slice's review-log line on the newer commit needs either the implementer's units retired/revalidated (`delendai work revalidate` once no live unit holds it) or an operator decision. No proposal frontmatter, S2 lines, or shared checkout were touched.

Logs: /tmp/s1r-status.log, /tmp/s1r-cargo-build.log, /tmp/s1r-cargo-test.log, /tmp/s1r-worker-parity.log, /tmp/s1r-validate.log, /tmp/s1r-naming-negative.log, /tmp/s1r-naming-clean.log, /tmp/s1r-tsc.log (session-local).