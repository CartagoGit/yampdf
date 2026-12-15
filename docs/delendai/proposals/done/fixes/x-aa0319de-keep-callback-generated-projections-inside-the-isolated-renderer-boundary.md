---
id: x-aa0319de
title: "Keep callback-generated projections inside the isolated renderer boundary"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:07:21.032Z
shipped-in:
  - "811d87e3f4e5"
---

# x-aa0319de — Keep callback-generated projections inside the isolated renderer boundary

## goal

Ensure callback-generated render jobs are authorized against a narrow projection profile and are rendered within the same resource-bounded toolbox container, while preserving explicitly selected packaged media and generated inline assets.

## why

Independent read-only review found that callback execution is bounded in a toolbox container, but its returned renderBatch is only structurally checked before the native render worker is launched on the host. The canonical render contract supports filesystem paths, scripts, and explicit network access for ordinary trusted rendering, so structural validation alone does not express the narrower authority appropriate to callback output. This staged plan records the boundary and resource-authorization gap without reproducing a vulnerability.

## non-goals

- Do not change ordinary SDK render capabilities or silently redefine the canonical render contract for trusted callers.
- Do not ban selected packaged media or generated data-URL assets; authorize the exact selected package assets through controlled read-only mounts or equivalent staged inputs.
- Do not add callback capabilities, remote document shipping, a new public endpoint, or a new security model based on parsing or regular expressions over user HTML/CSS.
- Do not claim that callback output is secure based only on job-field filtering; the final renderer must remain inside an equivalent container boundary with explicit resource authorization.

## slices

- global_gate: none

### S1 — Authorize callback jobs and render them within the constrained toolbox
- **Status**: done
- **Files**: `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/src/server/projection-boundary.model.ts`, `apps/preview/src/server/projection-resource.service.ts`, `new:apps/preview/src/server/projection-render-policy.model.ts`, `new:apps/preview/src/server/projection-engine.service.ts`, `apps/preview/tests/projection.spec.ts`, `apps/preview/tests/projection-boundary.spec.ts`
- **Gate**: e2e
- **Decisions**: Treat the standard job.schema.json as the structural source of truth and add one typed projection-specific profile beside it, with a drift check rather than a second handwritten render schema. Authorize only the fields needed for callback projections: inline HTML and inline styles, bounded geometry, batch ordering, and the explicitly selected image-optimization policy. Reject callback-produced path-bearing fields and script/network/wait-for-network capabilities with stable diagnostics before rendering. Preserve generated inline data assets and exact selected packaged media by resolving them through the server's selected-template/package asset identity, then exposing only those bytes through controlled read-only inputs. Do not inspect HTML or CSS with regexes to infer trust. This proposal input was prepared from an independently read-only review; no vulnerability reproduction was performed. Keep the callback and its derived native render within the existing bounded toolbox container invocation. After the callback returns, a fixed trusted wrapper validates the typed projection profile, invokes the already-mounted native worker, and returns bounded structured results; callback code must not cause a same-user host worker launch. Preserve the existing one absolute deadline, CPU/memory/PID/output limits, network-disabled container, read-only root and explicit read-only mounts. Include only the exact selected packaged media and callback input assets needed for the render, with no repository-root or arbitrary host filesystem mount. If the current container protocol cannot run the fixed worker in the same invocation, use a second invocation with the same constraints and a newly staged allowlisted input set; never fall back to host rendering.
- acceptance:
  - "`bun test apps/preview/tests/projection.spec.ts apps/preview/tests/projection-boundary.spec.ts apps/preview/tests/projection-callback-contract.spec.ts --bail` proves accepted inline callback jobs retain exact document count/order and explicit image policy; each unsupported path/script/network capability is rejected with a stable diagnostic before any native render starts; selected packaged media and generated data assets remain available through the authorized resource path."
  - "`bun test apps/preview/tests/projection-boundary.spec.ts --bail` proves the projection profile remains aligned with job.schema.json and denies unlisted resource roots, symlinks, and caller-selected host paths without relying on HTML/CSS text scanning."
  - "`bun run typecheck` exits 0."
  - "`bun run validate` exits 0."
  - "`bun test apps/preview/tests/projection.spec.ts apps/preview/tests/projection-boundary.spec.ts --bail` proves a benign callback renders a real PDF through the container worker, default and explicit image policies retain their intended behavior, selected packaged media is readable, and denied or malformed callback output produces no host-side native worker invocation."
  - "`bun test apps/preview/tests/projection-boundary.spec.ts --bail` proves the container command, mounts, environment, resource limits, output cap and shared deadline remain bounded; no unselected filesystem root or network capability is introduced."
- criterion-evidence: 1 fail apps/preview/tests/projection.spec.ts @06db2f5
- criterion-evidence: 2 fail apps/preview/tests/projection-boundary.spec.ts @06db2f5
- criterion-evidence: 5 fail apps/preview/tests/projection.spec.ts @06db2f5
- criterion-evidence: 6 fail apps/preview/tests/projection-boundary.spec.ts @06db2f5
- ledger: {"activeMs":64563,"agent":"gpt-6.2-sol","at":"2026-12-11T21:02:57.563Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-aa0319de-S1/render-callback-pdfs-inside-the-bounded-toolbox","wallMs":64563}
- shipped-in: `811d87e3f4e5`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail apps/preview/tests/projection.spec.ts @06db2f5
- criterion-evidence: 2 fail apps/preview/tests/projection-boundary.spec.ts @06db2f5
- criterion-evidence: 5 fail apps/preview/tests/projection.spec.ts @06db2f5
- criterion-evidence: 6 fail apps/preview/tests/projection-boundary.spec.ts @06db2f5
- review-log: approved by mai-code-2-flash — verified at 811d87e3f4e5, validate exit 0 and tests 63/63 claimed, no recorded run cited; acceptance 6/6: (1) ran the exact command in G29: 48 pass / 0 fail, exit 0 (439 expect() calls); passing tests include denied callback path fields stopping before the container re… (2) ran the exact command: 15 pass / 0 fail, exit 0 (156 expect() calls); boundary policy tests cover omitted/over-limit code and byte budgets, exact host mounts w… (3) bun run typecheck (tsc --noEmit) exit 0 (4) bun run validate PASS, exit 0 (5) the cited two-file subset ran inside the criterion-1 three-file command: all projection.spec and projection-boundary tests passed (48/48 overall, exit 0), incl… (6) ran the exact command: 15 pass / 0 fail, exit 0; tests assert exact host mounts, bounded tmpfs scratch, wall/memory/process/CPU budgets, one monotonic deadline… — Candidate 811d87e3f4e5 (plus 5f135a705 and dd812ee0c) verified ancestor of G29 HEAD. All four acceptance commands run once each in the unit: 3-file projection suite 48/48, boundary suite 15/15, typecheck 0, validate PASS. Stale criterion-evidence fail markers @06db2f5 are superseded by runs at shipped-in HEAD. A parallel session of the same agent id ran the same projection command in this unit shortly before; no verdict existed when this one was recorded.
- review-attribution: gpt-6.2-sol from merge: land refs/heads/wip/implement/gpt-6.2-sol/x-aa0319de-S1/render-callback-pdfs-inside-the-bounded-toolbox on develop (refs/heads/wip/implement/gpt-6.2-sol/x-aa0319de-S1/render-callback-pdfs-inside-the-bounded-toolbox) (811d87e3f4e56f55987c58d015e37c6e58ef22b8), opened by mai-code-2-flash

## acceptance

- `bun test apps/preview/tests/projection.spec.ts apps/preview/tests/projection-boundary.spec.ts apps/preview/tests/projection-callback-contract.spec.ts --bail` proves accepted inline callback jobs retain exact document count/order and explicit image policy; each unsupported path/script/network capability is rejected with a stable diagnostic before any native render starts; selected packaged media and generated data assets remain available through the authorized resource path.
- `bun test apps/preview/tests/projection-boundary.spec.ts --bail` proves the projection profile remains aligned with job.schema.json and denies unlisted resource roots, symlinks, and caller-selected host paths without relying on HTML/CSS text scanning.
- `bun run typecheck` exits 0.
- `bun run validate` exits 0.
- `bun test apps/preview/tests/projection.spec.ts apps/preview/tests/projection-boundary.spec.ts --bail` proves a benign callback renders a real PDF through the container worker, default and explicit image policies retain their intended behavior, selected packaged media is readable, and denied or malformed callback output produces no host-side native worker invocation.
- `bun test apps/preview/tests/projection-boundary.spec.ts --bail` proves the container command, mounts, environment, resource limits, output cap and shared deadline remain bounded; no unselected filesystem root or network capability is introduced.
