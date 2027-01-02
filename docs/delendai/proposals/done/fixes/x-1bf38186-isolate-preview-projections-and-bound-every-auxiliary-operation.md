---
id: x-1bf38186
title: "Isolate preview projections and bound every auxiliary operation"
kind: fix
status: done
type: proposal
track: security
date: 2026-12-09
delendai-version: 0.4.14
createdAt: 2026-12-09T21:11:38.315Z
shipped-in:
  - "27a36965186275e16e9f29376fbe6130358a0f6d"
  - "00f91dbd863f094ae34e43cf24d2535bb2c923a2"
  - "627fecb25e566e9f1152cb2af2b29b6323424f58"
---

# x-1bf38186 — Isolate preview projections and bound every auxiliary operation

## goal

Replace inherited-environment, writable-repository and unbounded process behavior for preview server projections with an explicit threat model, an allowlisted per-run environment, temporary filesystem, read-only container mounts, bounded streams/resources/network and cancel-safe deadlines, plus explicit imported-code labeling/consent and matching engine auxiliary time/resource limits.

## why

Current server projection code copies all of process.env into Bun, Python and PHP child processes, stages scripts under .cache/yampdf inside the repository, mounts the repository writable into the PHP toolbox container and reads complete stdout/stderr before returning. Only PHP takes the Docker path today; Bun/Python host fallbacks execute imported code as the same local user. The existing timeout kills a process group, but it does not bound memory, process count, output or host-runtime access and does not label server projection as imported code execution.

## why this design

- The trust boundary is tied to the operation: imported server code gets an explicit toolbox container and read-only inputs, while browser-local code remains labeled as browser execution. Same-user host code is not relabeled as isolation.
- Denial is safer than silent degradation for an absent container. Projection can remain unavailable without pretending that inherited environment, repository access or network access were harmless.
- Limits are independently observable: request/source size, output streams, wall time, memory, process count, CPU and network each have a finite policy and a negative fixture. A single timeout cannot substitute for all of them.

## architecture

| Layer | Protection and limitation |
|---|---|
| Threat policy | Enumerates secrets, files, network, availability and imported-code assets; defines allowed reads/writes and an explicit honest residual risk. |
| Per-run filesystem | One 0700 directory outside the repository for input/script/output; removed on every exit/cancel path. |
| Container boundary | One existing toolbox image, read-only repository/runtime/engine mounts, writable per-run mount only, read-only root, `network=none`, CPU/memory/swap/process limits. |
| Process controller | Bounded incremental stdout/stderr, closed stdin, unique container/group identity, monotonic deadlines and descendants removed after cancel/failure. |
| Auxiliary deadline wrapper | Worker build, engine verification/status and digest work use the same bounded operation/cancel semantics before projection render begins. |
| Consent UI | Bilingual one-run user authorization names the selected server runtime, imported-code nature and applied boundary. |

## non-goals

- Do not claim an OS sandbox, strong same-UID isolation or kernel escape resistance when a runtime executes directly on the host.
- Do not change the loopback Origin/Host network boundary already owned by x-b5b0782d.
- Do not duplicate x-7e5332bc document network authorization; this proposal bounds the projection process and labels imported code.
- Do not ship browser TypeScript/JavaScript projections as a browser-native YamPdf SDK or claim they execute PHP/Python/C.
- Do not weaken the user's ability to render local trusted documents; resource limits apply to server-side imported projection and auxiliary operations, not public PDF result types.

## slices

- global_gate: e2e

### S1 — Declare the projection threat model and pure execution-boundary policy
- **Status**: done
- **Files**: `new:apps/preview/src/server/projection-boundary.model.ts`, `new:apps/preview/tests/projection-boundary.spec.ts`, `docs/planning/05-runtime-security.md`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: The exact threat protects inherited secrets, readable/writable repository files outside the approved roots, network exfiltration, process exhaustion and unbounded output for untrusted imported server code. Server TS/JS/Python/PHP projection uses the one Docker toolbox boundary; an unavailable/unsafe container is RUNTIME_UNAVAILABLE, never a silent same-user host fallback. Browser TS/JS remains in the browser and is labeled separately. The pure policy allowlists only executable, locale and YamPdf worker/engine variables needed by the selected runtime, creates a 0700 per-run filesystem outside the repository and sets request/source/output/time/memory/process/CPU ceilings. This is a process/container boundary with honest Linux kernel/container caveats, not an OS sandbox claim.
- acceptance:
  - "`bun test apps/preview/tests/projection-boundary.spec.ts --bail` exits 0 and proves the environment allowlist excludes a synthetic secret and includes only the declared YamPdf/locale/runtime keys."
  - "`bun test apps/preview/tests/projection-boundary.spec.ts --bail` exits 0 and proves an unavailable container makes every server projection runtime fail RUNTIME_UNAVAILABLE rather than use a host fallback."
  - "`bun test apps/preview/tests/projection-boundary.spec.ts --bail` exits 0 and proves request, source, decoded output, wall-time, memory, process, CPU and network policies have finite values and reject omitted/over-limit input."
  - "`bun run validate` exits 0 and the threat model explicitly distinguishes container controls from absent OS sandbox claims."
- ledger: {"activeMs":219316,"agent":"mai-code-2","at":"2026-12-09T21:48:04.316Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/mai-code-2/x-1bf38186-S1/isolate-preview-projections-and-bound-every","wallMs":219316}
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: claude-opus-5-5
- review-log: approved by claude-opus-5-5 — verified at 27a369651862, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 4/4: (1) Ran in review worktree: exit 0, 6 pass/0 fail/6 total, 81 expect() calls. Test 1 feeds AWS_SECRET_ACCESS_KEY, GITHUB_TOKEN, ARBITRARY_SECRET and NODE_OPTIONS p… (2) Test 2 loops all PROJECTION_SERVER_RUNTIMES (server-ts/js/python/php): toolboxAvailable:false with sameUserHostAvailable:true and undefined availability both y… (3) Tests 3-6: all 9 numeric limits finite and >0, network {mode:none,maxConnections:0}; input/stdout/stderr/decodedOutput reject undefined and limit+1 and accept … (4) bun run validate exit 0 (38 ok checks, 'validate: PASS'); bunx tsc --noEmit exit 0. docs/planning/05-runtime-security.md new 'Preview server projection boundar… — Independent review by claude-opus-5-5 (implementer mai-code-2). Judged delivery merge 27a36965 vs first parent d6de0357: adds projection-boundary.model.ts and spec, moves the proposal ready->in-progress, extends 05-runtime-security.md and quality.md. No later commit changed these delivery files (changedSince empty). Gates run in the review worktree: bun test projection-boundary.spec.ts --bail exit 0 (6/6, 81 assertions); bunx tsc --noEmit exit 0; bun run validate exit 0. Non-goals: (1) no OS sandbox / same-UID / escape-resistance claim, explicitly disclaimed; (2) no loopback Origin/Host route or server file touched (x-b5b0782d intact); (3) document network authorization paragraph unchanged, the policy only bounds the projection process (no x-7e5332bc duplication); (4) browser TS/JS explicitly excluded and not shipped as SDK, no PHP/Python/C browser claim; (5) pure model is imported only by its spec, so no renderer path or public PDF result type is changed and local trusted rendering is not weakened.
- shipped-in: `27a369651862`

### S2 — Enforce bounded per-run containers, streams and cancellation
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `apps/preview/src/server/projection-runtime.service.ts`, `new:apps/preview/src/server/projection-resource.service.ts`, `apps/preview/tests/projection.spec.ts`
- **Gate**: e2e
- **Decisions**: Every server projection writes its input/script to an owned temporary directory outside the repository, closes child stdin after the prepared input and starts the selected runtime in the one toolbox image. The repository, worker and engine are read-only mounts; only the per-run directory is writable; the root filesystem is read-only with bounded tmpfs. Docker uses network=none, a CPU cap, 256 MiB memory, zero swap, a finite process cap and a unique name. stdout and stderr are drained incrementally with independent byte ceilings; overflow terminates the group/container and returns a bounded safe diagnostic. A timeout/cancel kills the complete group, removes the container and temp directory, waits for pipe readers and never leaves a runtime/container behind on success, rejection or validation failure.
- acceptance:
  - "`bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and proves TS/JS/Python/PHP server projection commands use the toolbox boundary with read-only repository/worker/engine mounts, one writable per-run directory, network=none and finite CPU/memory/process/output limits."
  - "`bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and a synthetic secret is absent from all child environments while a declared YamPdf variable reaches the child unchanged."
  - "`bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and proves stdin, stdout and stderr over-limit fixtures are terminated with stable diagnostics and do not freeze or leak unbounded content."
  - "`bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and proves timeout, rejection and cancellation remove the container/temp directory/process group, including descendants that hold pipes open."
  - "`bun test apps/preview/tests/projection.spec.ts --bail` exits 0 with the existing cross-runtime immutable base and page-size behavior preserved."
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: deepseek-v4.1-flash-free
- review-log: requested_changes by minimax-m3 — REQUEST_CHANGES by independent reviewer MiniMax-M3 (implementer mai-code-2), judging delivery a5d4ce59d8847f19f6731c649690811d5ad81e9b versus first parent f13cf35479d8d38f2d7204ace642f85edf470a44; submit 63aa110de34d7d2474c58be9a6b114c5047d6df7. Defect at apps/preview/src/server/projection-resource.service.ts lines 111-113 and 144-153: pathContains uses lexical resolve/relative, and withProjectionRunDirectory creates its writable directory under os.tmpdir() before only lexically rejecting repository containment. This lets a symlinked TMPDIR physically place the writable projection directory inside the repository while appearing outside. Repro: create <repo>/.cache/yampdf/tmpdir-symlink-target, symlink /tmp/yampdf-s2-review-tmp-alias to that directory, set process.env.TMPDIR to the alias before dynamically importing the module, then call withProjectionRunDirectory(process.cwd(), async runDirectory => realpathSync(runDirectory).startsWith(process.cwd() + '/')). The delivered code accepts the callback and produced canonicalInsideRepository=true, with realpath /<review-worktree>/.cache/yampdf/tmpdir-symlink-target/yampdf-projection-OVdQmv. Synthetic paths were cleaned and the review worktree remained clean. Impact: violates S2's explicit one-writable-0700-run-directory-outside-repository boundary and can put imported code's script/input/container.id in the repository. Approval condition: canonicalize/realpath the created run directory and repository (including symlinked TMPDIR ancestry) before accepting the directory, reject when the canonical path is inside the repository, and add a regression test for a repository-local TMPDIR symlink. Passing evidence otherwise: exact projection.spec command exit 0 after the pre-existing ignored .cache/yampdf prerequisite; independently run later security cases 5/5 (26 expect calls); boundary spec 6/6 (81 calls); `bun x tsc --noEmit` exit 0; `bun run validate` exit 0 with 38 ok checks. Real Docker normal timeout/cancellation/output tests left no container/run dir; ignored docker-rm status remains residual risk, not a proven orphan. No S2 issue found with Docker-only runtime/no host fallback, read-only mounts, network/resource caps, allowlisted env, bounded streams, or stated security non-goals (no OS-sandbox claim, no Origin/Host/document-network behavior, no browser SDK claim, no trusted-local/PDF type regression).
- review-log: resubmitted by mai-code-2 — resubmitted; answers the request above: Addressed MiniMax-M3 request: canonicalize repo and temp roots before/after creation; symlinked TMPDIR into repo now fails, no run dir is created; 10 projection tests and 6 boundary tests pass.
- review-log: requested_changes by gpt-6.1-terra — Round 2 reviewer gpt-6.1-terra, independent of implementer mai-code-2 and prior reviewer minimax-m3; delivery merge 13ba52f232d07cff575b0619fe9de63c32cff99a and resubmit ad92636f75f23f4b658fabc45492237feb1de4fd. The requested canonical TMPDIR behavior passes: canonical repository /home/cartago/_projects/yampdf/.cache/delendai/.worktrees/gpt-6.1-terra-batch-all and canonical symlink temporary root /home/cartago/_projects/yampdf/.cache/delendai/.worktrees/gpt-6.1-terra-batch-all/.cache/s2-review-target-te1i1X were inside the review worktree; the call returned IO_ERROR, callback count was 0, no run directory remained, and cleanup was complete. A separate post-mkdtemp injected-inside check rejected and cleaned the created directory. All gates exit 0: projection 19/19, 182 expect calls; boundary 6/6, 81 expect calls; tsc exit 0; validate 38 ok checks. Blocking gap: S2 acceptance 3 is not proven. The closed-stdin test around projection.spec.ts line 297 verifies EOF only, while over-limit cases around line 428 cover stdout, stderr and decoded output but no stdin over-limit fixture. Exact repro: run `bun test apps/preview/tests/projection.spec.ts --bail`, observe 19/19 passing, then inspect those two test blocks; the pass does not prove oversized stdin. Approval requires a fixture whose stdin payload exceeds the declared input limit and assertions for termination with the stable RUNTIME_INPUT_LIMIT/input-limit diagnostic, no freeze, and unchanged or clean run-directory, container and process state.
- review-log: approved by deepseek-v4.1-flash-free — verified at 00f91dbd863f, validate exit 0 and tests 27/27 claimed, no recorded run cited; acceptance 5/5: (1) Command exited 0: 21/21 projection tests and 189 expect() calls. Independent plan inspection confirmed all four runtimes use one writable /projection mount, re… (2) The executed 21/21 test gate verified all four child runtimes saw no synthetic secret while YAMPDF_TOOLBOX_IMAGE and locale values arrived unchanged; source an… (3) Projection tests exited 0. Independent 2,000,001-byte stdin rejected pre-spawn as INVALID_INPUT with the stable 2,000,000-byte limit message; marker absent, pg… (4) Real timeout, missing/rejection, output-limit and detached-descendant cancellation paths passed and returned before==after container/run-directory/process stat… (5) The 21/21 test gate covered immutable base snapshots, page-size normalization, all four runtimes and real PDF interleaved ordering; tsc exit 0, validate exit 0… — APPROVE: Round 3 fresh independent peer review by deepseek-v4.1-flash-free (provider model opencode/deepseek-v4.1-flash-free), independent of implementer mai-code-2 and prior S2 reviewers minimax-m3 and gpt-6.1-terra. Judged delivery merge 00f91dbd863f094ae34e43cf24d2535bb2c923a2 and submit 9bda77f7f9bf8a29f5c88a0a454ef2917c5dc749; submitted/merged product trees are identical and the review worktree stayed clean. Evidence: projection.spec.ts 21/21, 189 expect() calls; projection-boundary.spec.ts 6/6, 81 expect() calls; bunx tsc --noEmit exit 0; bun run validate exit 0 with 38 ok checks. Independent probes proved 2,000,001 stdin bytes are rejected before spawn as INVALID_INPUT with the stable bounded 2,000,000-byte limit message: marker absent, pgrep exit 1, payload secret absent; 196,625 multi-chunk bytes reached EOF with exact SHA-256 and exit 0. Production TS/JS/Python/PHP pass no stdin and all read fd 0 as empty. All four runtime plans keep one writable /projection run mount, read-only /work/worker/engine mounts, allowlisted env, network=none, CPU/memory/swap/PID/output ceilings, cap-drop ALL and no-new-privileges. Canonical TMPDIR symlink/injection paths were rejected with no callback/residue. Real timeout, output overflow and detached-descendant cancellation tests left before==after process/container/temp state. No yampdf-projection container remained. A single pre-existing /tmp/yampdf-projection-g7OiYv from 2026-12-09 23:54 was present before and after and is unrelated to this delivery; no new run directory or probe directory remained. Residual accepted risks remain: external SIGKILL cleanup limitation, ignored docker-rm status with no observed orphan, negligible randomUUID collision risk, and the proposal's stated container/kernel caveats. No product files or other edits were made.
- shipped-in: `00f91dbd863f`

### S3 — Apply deadlines and cancel-safe cleanup to engine auxiliary operations
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `tools/scripts/rust/native.helper.ts`, `product/yampdf/core/src/engine/engine_manager_service.rs`, `product/yampdf/core/tests/engine_trust_spec.rs`, `product/yampdf/core/tests/worker_engine_trust_spec.rs`, `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Worker build/resolve, engine verification/status, digest checks and native auxiliary execution inherit explicit operation budgets rather than only the outer projection deadline. Each long-running auxiliary operation has a monotonic deadline, bounded stdout/stderr, a process-group guard and cancel-safe owned-directory cleanup; verification never reads unbounded output or trusts a process after its deadline. The same trust/digest result is preserved after the deadline wrapper. A cancelled build or verification is classified with the existing stable operation diagnostic and removes temporary/build-helper files owned by the operation without deleting the pinned engine or repository cache wholesale.
- acceptance:
  - "`cd product/yampdf/core && cargo test --release --test engine_trust_spec -- --test-threads=1` exits 0 and a delayed verifier/digest reader reaches its declared deadline, is terminated with descendants and leaves the prior verified engine state intact."
  - "`cd product/yampdf/core && cargo test --release --test worker_engine_trust_spec -- --test-threads=1` exits 0 and proves bounded auxiliary output, stable diagnostics and cancel-safe cleanup for worker/engine verification."
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves projection cannot enter its render step until the worker/engine auxiliary checks have passed within their own budgets."
  - "`bunx tsc --noEmit` exits 0 and `bun run validate` exits 0."
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6.2-sol
- review-log: requested_changes by mai-code-2-independent-reviewer-s3 — REQUEST_CHANGES by independent reviewer mai-code-2-independent-reviewer-s3 (implementer mai-code-2), judging delivery merge 6c2cbde68a9a281195e2a7caf1a4d7e3977873bf against first parent 60b699414f20488ed27707d3ae3caa86f003ba70; the product tree of the merge equals implementation second parent d19fddfca7a852b6318832f50d0d8b60819b23c2. Blocking defects: (1) core/src/engine/engine_manager_service.rs lines 393-453 and core/src/io/process_guard.rs lines 145-153 kill only the verifier's current process group, then run_engine_version unconditionally joins stdout/stderr reader threads. Reproduction through public yampdf-engine verify: create a digest-recorded fake managed verifier whose script runs `setsid /bin/sh -c 'echo $$ > detached.pid; exec sleep 30' &` and then `sleep 30`; set YAMPDF_ENGINE_VERIFY_TIMEOUT_MS=150 and YAMPDF_HOME to that cache. Observed the declared 150 ms budget did not return: the outer safety timeout fired at 2005 ms with ETIMEDOUT/SIGTERM, stderr empty, and the detached verifier descendant was still alive. The descendant inherited the captured pipes, so the joins have no cancellation/deadline after group kill. Expected: verification returns the stable ENGINE_UNAVAILABLE / engine.verify deadline diagnostic near the declared budget (plus an explicitly bounded cleanup grace), all verifier descendants are terminated even if they change process group/session, inherited pipes are closed/cancelled, and prior verified cache state stays intact; add a public-path regression fixture that proves the PID is gone and the call cannot outlive the deadline. (2) tools/scripts/rust/native.helper.ts lines 16 and 54-88 hard-code /usr/bin/timeout and classify only status 124/ETIMEDOUT. Reproduction A: runNativeAuxiliary('engine.status', '/bin/sh', ['-c', `trap '' TERM; sleep 30`], {timeoutMs:150}) took 1155 ms and reported `ENGINE_UNAVAILABLE engine.status: engine status exited unsuccessfully` (GNU timeout returned a post-kill status rather than 124). Reproduction B: a command starting a setsid descendant that inherited stdout took 5155 ms for the 150 ms request and left the detached PID alive. Expected: deadline expiry has one stable `engine status exceeded 150 ms` diagnostic after any TERM/grace period; bounded output readers cannot extend the operation to the unrelated 5s spawn timeout; escaped descendants and open pipes are owned/terminated or closed; the timeout controller must not require an absolute /usr/bin/coreutils path. Keep the output caps and stable stream diagnostics, and add deadline-resistant and detached-pipe cases to the preview/FFI helper tests. Passing baseline evidence (not sufficient to disprove the defects): engine_trust_spec 6/6 in 1.76s; worker_engine_trust_spec 5/5 in 0.03s; preview.spec.ts 9/9; bunx tsc --noEmit exit 0; bun run validate exit 0 with 38/38 checks. No S3 file changed between 6c2cbde68a9a281195e2a7caf1a4d7e3977873bf and handoff 371f2b87602d3c6d99725baf07d4efbc569acaf9. The existing tests only use same-process-group background `sleep` descendants, so they do not exercise the unbounded join/escaped-process case.
- review-log: resubmitted by mai-code-2 — resubmitted; answers the request above: Rework addresses escaped setsid descendants and nonportable timeout wrapper: bounded cancelable readers, owned PID/start-time ancestry cleanup, no unbounded pipe join, Bun child monitor with stable deadline diagnostics, and regression fixtures for resistant/escaped descendants.
- review-log: approved by gpt-6.2-sol — verified at 627fecb25e56, validate exit 0 and tests 265/265 claimed, no recorded run cited; acceptance 4/4: (1) Hosted develop core run 48718653479: engine_trust_spec 7/7, including retained prior verified state and bounded descendant cleanup. (2) Hosted develop core run 48718653479: worker_engine_trust_spec 7/7, including cancellation and stable timeout diagnostics. (3) Release candidate bed2321f full Preview: 251/251, including pre-render FFI gating and bounded auxiliary cleanup. (4) Release candidate bed2321f scoped gate and TypeScript validation passed. Protected release PR 29 validation, core, binding and Preview jobs passed. — Independent Luna review confirmed the original findings are addressed in the delivered scope. Hosted core 48718653479 and the v0.10.0 release candidate Preview run exercise the corrected behavior.
- shipped-in: `627fecb25e56`

### S4 — Require visible bilingual consent for imported-code execution
- **Status**: done
- **DependsOn**: [S3]
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: The server projection controls carry a bilingual trust label that names imported TS/JS/Python/PHP source, states which container/resource boundary applies and requires an explicit one-run consent control before validation/execution. No generic run button silently opts the user into imported code. Browser TS/JS is labeled as browser-local, not server-isolated. Brand, light and dark themes, keyboard focus, reduced motion, 1280 by 640 and 390 by 844 preserve reachability. Consent resets on changed code/runtime and never becomes a persistent authorization flag.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and proves server imported-code execution is disabled until explicit consent, while changing code or runtime revokes consent without changing document state."
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and proves English/Spanish labels accurately distinguish browser-local from toolbox-isolated server execution and expose the finite resource/network facts."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1280 by 640 and 390 by 844 in all themes and proves the label, consent control, focus and reduced-motion state do not overlap or hide any existing control."
  - "`bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0."
- shipped-in: `610d45b04aec`
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @ecc3491
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @ecc3491
- criterion-evidence: 3 fail apps/preview/tests/design.spec.ts @ecc3491
- ledger: {"activeMs":596000,"agent":"gpt-6-luna","at":"2026-12-11T08:25:27.260Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"},{"model":"gpt-6-luna","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-1bf38186-S4/implement-one-run-projection-consent","wallMs":596000}

## dependency graph

```mermaid
graph LR
  S1["S1 threat model + pure boundary policy"] --> S2["S2 container/stream/cancel enforcement"]
  S2 --> S3["S3 engine auxiliary deadlines + cleanup"]
  S3 --> S4["S4 bilingual imported-code consent"]
  XB5["x-b5b0782d loopback origin guard"] -. existing network boundary .-> S1
  X7["x-7e5332bc render network authorization"] -. existing document policy .-> S2
```

## risks

- **Container escape or daemon compromise:** Docker kernel/container security remains outside the proposal's proof. The threat model states that residual risk and never calls the boundary a full OS sandbox.
- **Host dependency for isolation:** server projection becomes unavailable when the approved container cannot run. That is safer than silently falling back to same-user host code and is tested as `RUNTIME_UNAVAILABLE`.
- **Functionality/resource regression:** lower memory/process/output ceilings may reject legitimate large projections. Finite defaults are measured in the preview and remain explicit enough to revise through a future security proposal rather than hidden retry logic.
- **Auxiliary verification races:** cancellation wrappers can terminate a valid verifier too early. Stable diagnostic and prior verified-engine state are acceptance requirements, not best-effort cleanup.

## notes

- x-b5b0782d remains authoritative for Host/Origin and DNS-rebinding protection; x-7e5332bc remains authoritative for document network authorization.
- Atomic save and binary merge do not belong here. They remain implemented/owned independently and are named only to avoid audit duplication.
- The one toolbox image is reused; no second container image is introduced.

## acceptance

- `bun test apps/preview/tests/projection-boundary.spec.ts --bail` exits 0 and proves the environment allowlist excludes a synthetic secret and includes only the declared YamPdf/locale/runtime keys.
- `bun test apps/preview/tests/projection-boundary.spec.ts --bail` exits 0 and proves an unavailable container makes every server projection runtime fail RUNTIME_UNAVAILABLE rather than use a host fallback.
- `bun test apps/preview/tests/projection-boundary.spec.ts --bail` exits 0 and proves request, source, decoded output, wall-time, memory, process, CPU and network policies have finite values and reject omitted/over-limit input.
- `bun run validate` exits 0 and the threat model explicitly distinguishes container controls from absent OS sandbox claims.
- `bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and proves TS/JS/Python/PHP server projection commands use the toolbox boundary with read-only repository/worker/engine mounts, one writable per-run directory, network=none and finite CPU/memory/process/output limits.
- `bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and a synthetic secret is absent from all child environments while a declared YamPdf variable reaches the child unchanged.
- `bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and proves stdin, stdout and stderr over-limit fixtures are terminated with stable diagnostics and do not freeze or leak unbounded content.
- `bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and proves timeout, rejection and cancellation remove the container/temp directory/process group, including descendants that hold pipes open.
- `bun test apps/preview/tests/projection.spec.ts --bail` exits 0 with the existing cross-runtime immutable base and page-size behavior preserved.
- `cd product/yampdf/core && cargo test --release --test engine_trust_spec -- --test-threads=1` exits 0 and a delayed verifier/digest reader reaches its declared deadline, is terminated with descendants and leaves the prior verified engine state intact.
- `cd product/yampdf/core && cargo test --release --test worker_engine_trust_spec -- --test-threads=1` exits 0 and proves bounded auxiliary output, stable diagnostics and cancel-safe cleanup for worker/engine verification.
- `bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves projection cannot enter its render step until the worker/engine auxiliary checks have passed within their own budgets.
- `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0.
- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and proves server imported-code execution is disabled until explicit consent, while changing code or runtime revokes consent without changing document state.
- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and proves English/Spanish labels accurately distinguish browser-local from toolbox-isolated server execution and expose the finite resource/network facts.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1280 by 640 and 390 by 844 in all themes and proves the label, consent control, focus and reduced-motion state do not overlap or hide any existing control.
- `bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-09T21:11:43.359Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/x-1bf38186-all/projection-isolation-and-operation-deadlines"}
