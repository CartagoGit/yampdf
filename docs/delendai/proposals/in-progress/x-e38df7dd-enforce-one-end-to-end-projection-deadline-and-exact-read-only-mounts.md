---
id: x-e38df7dd
title: "Enforce one end-to-end projection deadline and exact read-only mounts"
kind: fix
status: in-progress
type: proposal
track: security
date: 2026-12-10
delendai-version: 0.4.14
createdAt: 2026-12-10T02:41:54.462Z
---

# x-e38df7dd — Enforce one end-to-end projection deadline and exact read-only mounts

## goal

Close the P1 residual preview-projection risk by binding toolbox discovery, container startup, source/data setup, execution and descendant cleanup to one monotonic deadline, and by mounting only canonical explicitly allowed runtime, worker, engine, source and data paths read-only; fail closed when the deadline or exact mount set cannot be guaranteed.

## why

x-1bf38186 removes inherited environment, broad writable state and an unbounded projection process, but its per-process wall-time decision does not yet prove that toolbox discovery, source setup, container startup, execution and final cleanup consume one end-to-end budget. Work can therefore spend time in setup or teardown that a later phase treats as a fresh allowance.
The current projection plan still bind-mounts the repository root read-only. That is broader than the runtime, worker, engine, source and data paths the operation requires and exposes unrelated repository-local secrets or sentinels whenever they are present outside the functional allowlist.
x-1bf38186 S2-S4 are the conceptual and operational prerequisites: this proposal consumes their container boundary, auxiliary cleanup/delivery and visible consent behavior. It does not duplicate, weaken or replace their numeric CPU/memory/process/output values, environment policy or consent UX; it starts only when those behaviors are available.

## why this design

- One deadline object is the only way to prevent toolbox lookup, source staging or cleanup from silently extending the operation one phase at a time. An injected monotonic clock makes reset regressions deterministic and avoids dependence on wall-clock time.
- One shared path-role policy prevents the runtime planner and tests from inventing different mount interpretations. Exact canonical descriptors make a repository-root mount and an unmounted-but-host-visible path observable as policy failures before Docker starts.
- Pure policy tests own phase budgeting and path classification; integration tests own the actual Docker argument plan, confidentiality sentinel and descendant cleanup. That split keeps path and time invariants executable without creating a second projection implementation.

## architecture

| Layer | Responsibility |
|---|---|
| Shared boundary policy | Defines one monotonic end-to-end deadline and canonical allowed mount roles; reuses the x-1bf38186 finite values. |
| Projection runtime | Resolves the required runtime, worker, engine, source and data paths and stages only the owned per-run source/data/scratch structure. |
| Container/resource planner | Emits exact read-only host mounts plus one owned writable scratch mount, never a repository-root or ancestor mount. |
| Process/cleanup controller | Carries the same deadline through start, execution and teardown, terminates descendants and verifies container/filesystem cleanup. |
| Security evidence | Negative fixtures prove secret sentinels outside the allowlist are unreadable and exact-mount/deadline mutations fail closed. |

## non-goals

- Do not restate or change x-1bf38186's numeric resource ceilings, environment allowlist, one-toolbox decision, consent labels or host-fallback denial.
- Do not add a host projection fallback, second toolbox image, remote execution service, browser SDK or OS sandbox claim.
- Do not change loopback Host/Origin protection, document-network authorization, public render APIs or the browser-local projection path.
- Do not mount the repository root, an ancestor directory, a home directory or an arbitrary glob to make a projection work; missing or ambiguous access fails closed.
- Do not implement the slices in this proposal authoring unit; this proposal records executable future work only.

## slices

- global_gate: e2e

### S1 — Define one monotonic deadline and a shared exact mount policy
- **Status**: pending
- **Files**: `apps/preview/src/server/projection-boundary.model.ts`, `apps/preview/tests/projection-boundary.spec.ts`
- **Gate**: e2e
- **Decisions**: Extend the existing x-1bf38186 boundary model with one immutable monotonic deadline and one shared allowed-path policy consumed by every projection phase. The deadline is captured before toolbox discovery and is never renewed; discovery, container startup, source/data preparation, execution and cleanup receive only the same remaining absolute budget. The mount policy names each permitted role explicitly: required runtime/tooling, worker, engine when needed, source, data and the owned writable scratch/output area. Every mounted host path is canonical, exact, non-overlapping and classified by the policy; required inputs are read-only, only owned scratch is writable, and repository-root, ancestor, home-directory and glob mounts are invalid. Missing or non-monotonic deadlines, unavailable or ambiguous paths, symlink escapes and plans that cannot prove the exact allowlisted set fail closed before spawn and never degrade to the host. The policy reuses x-1bf38186's existing finite resource values instead of declaring parallel values.
- acceptance:
  - "`bun test apps/preview/tests/projection-boundary.spec.ts --bail` exits 0 and an injected monotonic clock proves toolbox discovery, container startup, source/data setup, execution and cleanup consume one absolute deadline with no phase reset."
  - "`bun test apps/preview/tests/projection-boundary.spec.ts --bail` exits 0 and the shared mount policy accepts only canonical explicitly allowed runtime/worker/engine/source/data roles, keeps required inputs read-only and the single owned scratch area writable."
  - "`bun test apps/preview/tests/projection-boundary.spec.ts --bail` exits 0 and a missing/decreasing deadline, unresolved path, symlink escape, repository-root/ancestor mount or incomplete exact mount set returns a stable fail-closed diagnostic before any spawn."
  - "`bun run validate` exits 0 and `bunx tsc --noEmit` exits 0."
- criterion-evidence: 1 fail apps/preview/tests/projection-boundary.spec.ts @28fc115
- criterion-evidence: 2 fail apps/preview/tests/projection-boundary.spec.ts @28fc115
- criterion-evidence: 3 fail apps/preview/tests/projection-boundary.spec.ts @28fc115
- ledger: {"activeMs":122559,"agent":"gpt-6.2-sol","at":"2026-12-11T07:40:56.559Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-e38df7dd-S1/exact-projection-deadline-and-mount-policy","wallMs":122559}

### S2 — Enforce exact projection mounts and the end-to-end deadline at runtime
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/src/server/projection-resource.service.ts`, `apps/preview/tests/projection.spec.ts`, `docs/planning/05-runtime-security.md`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: Build the projection plan and prepare source/data only through the S1 policy, then carry its one immutable deadline through toolbox discovery, Docker start, execution and teardown. The container receives explicit canonical read-only mounts for the selected runtime/tooling, worker, engine when required, generated source and serialized data; no repository-root or ancestor bind mount is emitted. A separate owned scratch/output path is the only writable mount. The operation fails closed if the exact mount plan, canonical source/target, remaining deadline or container identity cannot be guaranteed, and uses no host runtime fallback. Deadline expiration in any phase prevents later work, terminates the complete process/container group, waits for pipe readers, removes descendants, and removes the owned run state before reporting failure; cleanup is part of the same absolute budget rather than a timer reset. Existing x-1bf38186 consent, resource ceilings, bounded streams and network policy remain the sole values for those concerns.
- acceptance:
  - "`bun test apps/preview/tests/projection.spec.ts --bail` exits 0 for server TS/JS/Python/PHP and every executable test plan contains only exact policy-approved runtime, worker, engine, source and data mounts read-only, one owned writable scratch mount and no repository-root or ancestor mount."
  - "`bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and a synthetic secret sentinel placed outside the shared allowlist is unreadable from every server projection runtime; the test asserts no sentinel bytes and no host fallback."
  - "`bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and injected delay/expiry in toolbox discovery, container start, source setup, execution and cleanup proves each phase uses the same monotonic deadline and fails closed when its remaining budget is exhausted."
  - "`bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and cancellation or expiry removes the container, detached descendants, inherited-pipe holders and owned run/source/data directories, with before/after process, container and filesystem sets equal."
  - "`bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and a negative mutation that adds the repository-root mount is rejected by the exact-mount audit and names the offending source mount."
  - "`bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0."

### S3 — Carry the same projection deadline through HTTP publication
- **Status**: pending
- **DependsOn**: [S2]
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/src/server/request-json.service.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/tests/projection.spec.ts`, `apps/preview/tests/preview-security.spec.ts`
- **Gate**: e2e
- **Decisions**: Capture the absolute request deadline before reading the HTTP body. Use the same remaining budget in bounded request reading, isolated projection, managed native render and inspection, and the final pre-commit publication check. Use the existing native worker and owned cancellation facilities. Release the response only after verifying the current request and keeping all previously committed PDF data coherent. Use deterministic delay injection and benign documents to verify phase deadlines and cleanup.
- acceptance:
  - "`bun test apps/preview/tests/projection.spec.ts` proves that time spent in request reading, native render, inspection and publication is charged to the same monotonic deadline."
  - "`bun test apps/preview/tests/preview-security.spec.ts` proves cancelled and expired requests preserve the prior published revision and do not leave owned work running."

## dependency graph

```mermaid
graph LR
  X1S2["x-1bf38186 S2 container + resource boundary"] -. prerequisite .-> S1["S1 end-to-end deadline + exact mount policy"]
  X1S3["x-1bf38186 S3 auxiliary deadlines + cleanup"] -. prerequisite .-> S1
  X1S4["x-1bf38186 S4 visible consent"] -. prerequisite .-> S2["S2 runtime enforcement + security evidence"]
  S1 --> S2
```

## risks

- **Path resolution race:** a path that is canonical at planning time can change before Docker opens it. S1 requires exact canonical descriptors and S2 fails before start when the canonical plan cannot be established for the operation that consumes it.
- **Cleanup after deadline:** descendant teardown may itself exceed the remaining budget. The operation still fails closed, names the teardown phase, kills the complete owned group/container and verifies cleanup state instead of reporting projection success.
- **Dependency drift:** a later x-1bf38186 resource or consent change could leave duplicated prose stale. This proposal references its delivered behavior and owns no parallel numeric/resource/consent values.

## notes

- Audit coverage already has named owners and is not duplicated here: cumulative CI is x-b9199d6f; the five preview regressions are x-f683995c; optimizer policy is x-ee977e75; app decomposition, immutable fingerprints and CDP correlation are r-29021364; Node 18 and native Sass are f-5f37066f; governance/backpressure is c-42f43d79; atomic save is x-d49a1657 across core and bindings; visual/source truth is the user-owned f-4f76e795, which this authoring work only inspected and did not edit.
- x-1bf38186 S2-S4 remain authoritative for their delivered container/resource behavior, auxiliary operations and consent. This proposal adds only the residual single-deadline and exact-read-only-mount guarantees.

## acceptance

- `bun test apps/preview/tests/projection-boundary.spec.ts --bail` exits 0 and an injected monotonic clock proves toolbox discovery, container startup, source/data setup, execution and cleanup consume one absolute deadline with no phase reset.
- `bun test apps/preview/tests/projection-boundary.spec.ts --bail` exits 0 and the shared mount policy accepts only canonical explicitly allowed runtime/worker/engine/source/data roles, keeps required inputs read-only and the single owned scratch area writable.
- `bun test apps/preview/tests/projection-boundary.spec.ts --bail` exits 0 and a missing/decreasing deadline, unresolved path, symlink escape, repository-root/ancestor mount or incomplete exact mount set returns a stable fail-closed diagnostic before any spawn.
- `bun run validate` exits 0 and `bunx tsc --noEmit` exits 0.
- `bun test apps/preview/tests/projection.spec.ts --bail` exits 0 for server TS/JS/Python/PHP and every executable test plan contains only exact policy-approved runtime, worker, engine, source and data mounts read-only, one owned writable scratch mount and no repository-root or ancestor mount.
- `bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and a synthetic secret sentinel placed outside the shared allowlist is unreadable from every server projection runtime; the test asserts no sentinel bytes and no host fallback.
- `bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and injected delay/expiry in toolbox discovery, container start, source setup, execution and cleanup proves each phase uses the same monotonic deadline and fails closed when its remaining budget is exhausted.
- `bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and cancellation or expiry removes the container, detached descendants, inherited-pipe holders and owned run/source/data directories, with before/after process, container and filesystem sets equal.
- `bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and a negative mutation that adds the repository-root mount is rejected by the exact-mount audit and names the offending source mount.
- `bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0.
- `bun test apps/preview/tests/projection.spec.ts` proves that time spent in request reading, native render, inspection and publication is charged to the same monotonic deadline.
- `bun test apps/preview/tests/preview-security.spec.ts` proves cancelled and expired requests preserve the prior published revision and do not leave owned work running.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-10T02:41:58.708Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/x-e38df7dd-all/projection-deadline-exact-mounts"}
