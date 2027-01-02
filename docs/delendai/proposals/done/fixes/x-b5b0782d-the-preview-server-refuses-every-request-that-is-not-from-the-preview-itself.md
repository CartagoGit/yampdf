---
id: x-b5b0782d
title: "The preview server refuses every request that is not from the preview itself"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-08
delendai-version: 0.4.13
createdAt: 2026-12-08T14:56:06.763Z
shipped-in:
  - "141ec200b30410006049d2350ffb94925d26f2ed"
  - "975e685d641e379040b78ce07a94f9c57636d901"
---

# x-b5b0782d — The preview server refuses every request that is not from the preview itself

## goal

A page in the user's browser, or a rebound name on the network, cannot make the local preview render a document, run a projection or write a file. Every state-changing route is guarded, and the guard checks the request against the address the server actually bound to — not against the Host header the caller sent.

## why

An independent audit found that the preview's local origin check was applied to the projection routes but not to the routes that modify state or save documents, and recommended a random session token, strict Host and Origin validation, and authorization on the sensitive endpoints. Reproduced from the repository itself, and the reproduction shows the gap is WIDER than the audit described: there are TWO independent flaws, and the second one makes the existing guard a no-op. FLAW 1 - COVERAGE: assertSameOrigin is called on exactly two routes, /api/projection/validate and /api/projection. The routes that render a document and write files to disk are unguarded: /api/render (POST), /api/preview (POST), /api/session/commit (POST) and /api/templates/export (POST). The server binds 127.0.0.1, which is correct, but it also runs the native executor on a caller's job, stages a PDF into the session and commits that session to disk — so a cross-origin page that can reach it can make the user's machine do work and write files. FLAW 2 - THE GUARD ITSELF: the check is origin !== url.origin, where url is new URL(req.url). In Bun.serve the request URL is reconstructed FROM THE HOST HEADER, so url.origin is the origin THE CALLER ASKED FOR. The guard therefore compares the caller against itself: a request with 'Host: attacker.test' and 'Origin: http://attacker.test' passes, because the two client-supplied headers agree by construction. That is the DNS-rebinding bypass, and it is exactly what the audit meant by strict validation of Host and Origin. MEASURED, against a live preview server on a random port: POST /api/render with NO Origin header -> 200 and a real PDF (%PDF-1.4); POST /api/render with Host: attacker.test and a matching Origin -> 200 and a real PDF; POST /api/projection with a foreign Origin -> 403 INVALID_ORIGIN (the one guarded route, correct). So the two flaws compose: the routes with the strongest capability (render, commit) are unguarded, and even the guard that exists cannot see a rebound name.

## non-goals

- No sandbox of the projection runtime: the process isolation of runIsolated stays as it is, and the trust boundary this slice moves is the NETWORK boundary
- No change to what the preview does: the same routes, the same answers and the same documents
- No change to the browser app behaviour: the preview own requests are unaffected
- No network policy change: whether JavaScript may reach the network is a separate question and is not touched here
- No registry publication (owner-gated)

## slices

- global_gate: none

### S1 — The guard checks the request against the address the server bound to, and it covers every state-changing route
- **Status**: done
- **Files**: `apps/preview/src/server/preview.script.ts`, `new:apps/preview/tests/preview-security.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/repeat.spec.ts`
- **Gate**: type
- **Decisions**: The server knows the address it bound to: it binds 127.0.0.1 on a port it chose, and it already publishes that address as its own url. The guard compares the request against THAT address - the Host header must be the one the server is serving, and the Origin, when present, must be that address too. A request with no Origin is REFUSED on a state-changing route: every browser sends Origin on a POST (same-origin and cross-origin alike), so a missing Origin is not the preview's own request. The state-changing routes are declared ONCE, in one set, and the guard is applied from that set before the route dispatch - so the coverage is a single decision instead of a call at each route, and a route added later is in the set, or visibly not in it. The error stays the one the caller already knows: INVALID_ORIGIN with the operation naming the route. The preview's own requests are unaffected: the browser's Origin is the server's own origin, and the Host is 127.0.0.1 with the server's port.
- acceptance:
  - "`bun test apps/preview/tests/preview-security.spec.ts` exits 0 and the test proves a POST to /api/render with NO Origin header is REFUSED and NO document is produced"
  - "`bun test apps/preview/tests/preview-security.spec.ts` exits 0 and the test proves a POST to EVERY state-changing route (/api/render, /api/preview, /api/session/commit, /api/templates/export) with a foreign Origin is REFUSED with INVALID_ORIGIN"
  - "`bun test apps/preview/tests/preview-security.spec.ts` exits 0 and the test proves a POST with a REBOUND Host (the Host header names another host) is REFUSED - the DNS-rebinding case the old guard could not see, because it compared the caller against itself"
  - "`bun test apps/preview/tests/preview-security.spec.ts` exits 0 and the test proves the preview's OWN request still works: a POST carrying the server's own address as both Host and Origin is accepted and renders a real PDF"
  - "`bun x tsc --noEmit` exits 0 (the whole project typechecks)"
  - "`bun run validate` exits 0"
- ledger: {"activeMs":155944,"agent":"minimax-m3.1-flash","at":"2026-12-08T15:30:18.944Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/minimax-m3.1-flash/x-b5b0782d-S1/preview-origin-guard","wallMs":1654944}
- review-state: done
- review-implementer: minimax-m3.1-flash
- review-reviewer: mai-code-2-reviewer-security
- review-log: approved by mai-code-2-reviewer-security — verified at 141ec200b304, validate exit 0 and tests 63/63 claimed, no recorded run cited; acceptance 6/6: (1) preview-security.spec.ts passes 6/6 and 25 expectations; missing-Origin status and absence of PDF session are asserted. (2) preview-security.spec.ts covers all seven guarded routes; all foreign-Origin cases return 403 INVALID_ORIGIN. (3) The rebound Host assertion passes; the guard compares Host to the server-bound authority. (4) The local positive path passes; preview.spec.ts also passes 42/42 with 1855 expectations. (5) bun x tsc --noEmit exited 0. (6) bun run validate exited 0; repeat.spec.ts also passes 15/15 with 225 expectations. — Independent review of 141ec200b30410006049d2350ffb94925d26f2ed. Origin security, positive local render, TypeScript and validate all pass. The PHP container engine-path issue observed in projection.spec.ts is separate from S1 and is not concealed.
- shipped-in: `141ec200b304`

### S2 — The gate proves every state-changing route is guarded
- **Status**: done
- **Files**: `tools/scripts/validate/validate.script.ts`
- **Gate**: type
- **Decisions**: A rule that is only written down is a rule that decays: the next route someone adds would be unguarded, and nothing would say so. The gate reads the preview server's source, collects the routes it handles with a state-changing method, collects the guarded set, and fails when a route is in the first and not in the second - naming the route. It reads the two declarations rather than guessing: the route table it looks for is the same text the server uses. The check is a structural comparison, not a behavioural one, because the behaviour is already proved by the spec in S1.
- acceptance:
  - "`bun run validate` exits 0 and the gate reports that every state-changing route of the preview server is guarded"
  - "`bun run validate` exits 1 when a POST route is added to the preview server without being added to the guarded set, and the failure names the route"
  - "`bun x tsc --noEmit` exits 0 (the whole project typechecks)"
  - "`bun run validate` exits 0"
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at 975e685d641e, validate exit 0 and tests 40/40 claimed, no recorded run cited; acceptance 4/4: (1) full bun run validate in the review worktree: PASS exit 0, reports 'every state-changing route of the preview server is guarded (8 routes)' (2) added a temporary /api/fake-mutation POST route outside STATE_CHANGING_ROUTES: validate exited 1 and named the route; reverted and it exits 0 again (3) ran bun x tsc --noEmit in the review worktree: exit 0 (4) full run exit 0 with 40 checks ok — Verified all four acceptance items in the review worktree: scoped previewGuard check passes (8 routes), mutation test fails naming the unguarded route, tsc clean, full validate PASS (40 ok)

## acceptance

- `bun test apps/preview/tests/preview-security.spec.ts` exits 0 and the test proves a POST to /api/render with NO Origin header is REFUSED and NO document is produced
- `bun test apps/preview/tests/preview-security.spec.ts` exits 0 and the test proves a POST to EVERY state-changing route (/api/render, /api/preview, /api/session/commit, /api/templates/export) with a foreign Origin is REFUSED with INVALID_ORIGIN
- `bun test apps/preview/tests/preview-security.spec.ts` exits 0 and the test proves a POST with a REBOUND Host (the Host header names another host) is REFUSED - the DNS-rebinding case the old guard could not see, because it compared the caller against itself
- `bun test apps/preview/tests/preview-security.spec.ts` exits 0 and the test proves the preview's OWN request still works: a POST carrying the server's own address as both Host and Origin is accepted and renders a real PDF
- `bun x tsc --noEmit` exits 0 (the whole project typechecks)
- `bun run validate` exits 0
- `bun run validate` exits 0 and the gate reports that every state-changing route of the preview server is guarded
- `bun run validate` exits 1 when a POST route is added to the preview server without being added to the guarded set, and the failure names the route
- `bun x tsc --noEmit` exits 0 (the whole project typechecks)
- `bun run validate` exits 0

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"minimax-m3.1-flash","at":"2026-12-08T14:56:13.829Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"phase":"create","unit":"wip/create/minimax-m3.1-flash/x-b5b0782d-all/preview-server-origin-guard"}
