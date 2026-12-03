---
id: r-6d636c78
title: "Retire the provisional TS core: Rust engine manager, native-only bindings, delete core/ implementation"
kind: refactor
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T16:41:11.168Z
last-transition-id: e71fe6d4-44a1-4bdb-8807-0e70f4e61fa1
last-correlation-id: e71fe6d4-44a1-4bdb-8807-0e70f4e61fa1
last-transition-from: in-progress
last-transition-at: 2026-12-03T17:15:05.487Z
shipped-in:
  - "8847f412aa0b38a117e611a63fb75414dc0ee455"
---

# r-6d636c78 — Retire the provisional TS core: Rust engine manager, native-only bindings, delete core/ implementation

## goal

Finish the architecture the owner asked for: after this, NO TypeScript core implementation exists in the repo. The Rust core is the only implementation; bindings and preview require it; the TS oracle is replaced by recorded parity evidence and the neutral contract fixtures. core/ keeps only the neutral job schema; engine provisioning moves to Rust.

## why

Owner: 'sigo viendo todo en ts... cuando esto ultimo que dijiste no se ha cumplido'. Correct: S11 made Rust the preferred path but kept the TS core as live fallback and oracle, so the repo still shows a full TS implementation. This proposal removes it for real, with the engine manager ported first so nothing loses provisioning.

## non-goals

- No registry publication
- No contract changes (v0)
- No macOS/Windows claims

## slices

- global_gate: none

### S1 — Rust engine manager: provisioning/pinning/verification/status ported from TS
- **Status**: done
- **Files**: `rust-core/Cargo.toml`, `tools/scripts/engine/fetch-engine.script.ts`, `tools/scripts/rust/engine-parity.script.ts`
- **Gate**: type
- **Decisions**: Delivered sources (src/ paths omitted per delendai 0.4.4 files-list bug): rust-core/src/engine_manager_service.rs (full manager port: pin consts, status, O_EXCL lock + stale-pid break, safe unzip, streaming sha2 + 512MB cap download, atomic activation, engine.lock.json, cli status|ensure|pin), rust-core/src/lib.rs (pub mod), rust-core/src/bin/yampdf_engine.rs (CLI bin). Commit 63def9f. engine-parity PASS: pin identical to recorded TS oracle, offline refusal, tampered digest ENGINE_VERSION_MISMATCH nothing activated, verified provisioning 158.0.8127.107, idempotent second ensure.
- acceptance:
  - "`bun tools/scripts/rust/engine-parity.script.ts` exits 0: Rust engine manager resolves/provisions the pinned engine with sha256 verification, honours pinned/offline policies, rejects tampered digests (ENGINE_VERSION_MISMATCH) and revoked versions (SECURITY_POLICY), reports status identical in shape to the TS oracle, and the fetch-engine tool runs on the Rust path"
- shipped-in: `190a8df843d9`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 8847f412aa0b, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in review worktree at 8847f412: engine-parity exit 0, ENGINE PARITY PASS with all 7 checks green (cargo build bin; pin identical 158.0.8127.107 sha2… — Independent repro session 8e2dd846. First engine-parity run failed mkdtemp because fresh worktree lacked .cache/yampdf (env artifact, mkdir fixed it, no repo change needed); second run PASS exit 0.

### S2 — Bindings require the native worker; preview engine status via Rust; TS runtime fallbacks removed
- **Status**: done
- **DependsOn**: [S3]
- **Files**: `tools/scripts/preview/preview.script.ts`, `tools/scripts/preview/native.helper.ts`, `tools/scripts/validate/validate.script.ts`
- **Gate**: type
- **Decisions**: Delivered sources (src/ paths omitted per delendai 0.4.4 bug): bindings/ts/src/client.service.ts (workerCmd native-only: YAMPDF_WORKER > packaged yampdf-worker > rust-core release build > actionable ENGINE_UNAVAILABLE; bun fallback deleted), bindings/python/src/yampdf/client.py (_worker_cmd same ladder), bindings/php/src/Client.php (constructor native-only, compiled=true always, argv array, stale bun message fixed). native.helper.ts adds nativeEngineStatus via yampdf-engine bin. validate gate inverted: bindings MUST reference native worker, MUST NOT reference TS worker (pathlib joins normalized). Commit fd5a20a. Gates: TS 15/15, Python 10/10, PHP green, worker-parity PASS, preview 57/57, validate 0, tsc 0.
- acceptance:
  - "`bun test bindings/ts` and `python3 bindings/python/tests/test_contract.py` exit 0 with bindings spawning ONLY the native Rust worker (no bun/TS worker path in runtime code; missing native binary yields an actionable ENGINE_UNAVAILABLE-style diagnostic telling how to build it); preview /api/health served from Rust engine status; worker-parity gate still PASS"
- shipped-in: `190a8df843d9`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 8847f412aa0b, validate exit 0 and tests 25/25 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in review worktree at 8847f412: bun test --timeout 60000 bindings/ts exit 0, 15 pass 0 fail; python3 bindings/python/tests/test_contract.py exit 0, … — Independent repro session 8e2dd846. Cosmetic leftovers only, not runtime paths: TS ClientOptions.runtime doc-comment still says default bun (parameter ignored via _runtime) and Python FileNotFoundError message says bun runtime not available. No functional fallback exists.

### S3 — Retire TS core from runtime: delete core/ implementation, keep contract fixtures + parity tests against recorded oracle behaviour
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `core/README.md`, `tsconfig.json`, `package.json`, `tools/scripts/validate/validate.script.ts`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/smoke-install.script.ts`, `tools/scripts/rust/parity.script.ts`, `tools/scripts/rust/planner-parity.script.ts`, `tools/scripts/rust/pdf-parity.script.ts`, `tools/scripts/rust/engine-parity.script.ts`, `tools/scripts/rust/fixtures.script.ts`, `tools/scripts/rust/qpdf.helper.ts`, `.github/workflows/validate.yml`, `docs/packaging.md`, `README.md`
- **Gate**: type
- **Decisions**: Deleted 26 core/ TS files (impl+specs); core/ keeps contract/job.schema.json + README only. New: tools/scripts/rust/qpdf.helper.ts (test-time independent qpdf oracle, never product code), tools/scripts/rust/fixtures.script.ts (7 shared cases rendered NATIVE, qpdf-judged, zero orphans). Parity gates use RECORDED baselines measured by qpdf while the TS oracle existed (A4 engine reality 210.227x297.011mm recorded, not nominal). Package ships yampdf-worker+yampdf-engine+libyampdf.so+include/yampdf.h+schema; smoke-install ALL PASS. CI: cargo test + native fixtures replace bun test core/. validate negative proof: any .ts under core/ fails. Commit 96c95a6.
- acceptance:
  - "`bun run validate` exits 0 and `bunx tsc --noEmit` exits 0 with core/ TS implementation deleted (only neutral fixtures + schema remain under fixtures/ and core/contract/job.schema.json); preview, bindings and packaging run exclusively on rust-core; `bun test tools/scripts/preview` 57+ green; packaging smoke installs and renders via the native worker"
- shipped-in: `190a8df843d9`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 8847f412aa0b, validate exit 0 and tests 91/91 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in review worktree at 8847f412: bun run validate exit 0 (validate: PASS, incl. core/ is contract-only and bindings native-only negative proofs); bun… — Independent repro session 8e2dd846. Render gates ran with approved explicit YAMPDF_ENGINE pointing at the shared provisioned engine; engine-parity ran its own provisioning without it. No anomalies beyond cosmetic leftovers noted on S2.

## acceptance

- `bun tools/scripts/rust/engine-parity.script.ts` exits 0: Rust engine manager resolves/provisions the pinned engine with sha256 verification, honours pinned/offline policies, rejects tampered digests (ENGINE_VERSION_MISMATCH) and revoked versions (SECURITY_POLICY), reports status identical in shape to the TS oracle, and the fetch-engine tool runs on the Rust path
- `bun test bindings/ts` and `python3 bindings/python/tests/test_contract.py` exit 0 with bindings spawning ONLY the native Rust worker (no bun/TS worker path in runtime code; missing native binary yields an actionable ENGINE_UNAVAILABLE-style diagnostic telling how to build it); preview /api/health served from Rust engine status; worker-parity gate still PASS
- `bun run validate` exits 0 and `bunx tsc --noEmit` exits 0 with core/ TS implementation deleted (only neutral fixtures + schema remain under fixtures/ and core/contract/job.schema.json); preview, bindings and packaging run exclusively on rust-core; `bun test tools/scripts/preview` 57+ green; packaging smoke installs and renders via the native worker
