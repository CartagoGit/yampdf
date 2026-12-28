---
id: x-71c90de2
title: "Plan and explicitly soft-delete only verified historical wrong Packagist project versions"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T16:18:44.637Z
shipped-in:
  - "7f156159dc06"
---

# x-71c90de2 — Plan and explicitly soft-delete only verified historical wrong Packagist project versions

## goal

Safely retire only previously observed wrong numeric yampdf/yampdf listings after actual ordinary public PHP exact-version proof, preserving immutable reservations and every Git identity; optional npm proof does not delay PHP correction.

## why

Official Packagist now documents a reversible stable-version DELETE endpoint. Higher historical project-number listings prevent unqualified Composer resolution of the independent PHP alias. Existing source receipt and actual consumer proof must precede cleanup; package API may be cached for twelve hours, so fresh Composer p2 metadata must confirm per-version effects.

## non-goals

- No DELETE or package installation during implementation/tests; no live auth, package deletion, dev-version deletion, Git mutation or new registry.
- No use of private candidate receipts as ordinary public install evidence, no guessed versions, no token logging/persistence, no canonical delivery.
- No mutation of held x13 S3 or metadata x-0dbb8653 work.

## slices

- global_gate: none

### S1 — Add bounded read-only cleanup planning and explicitly gated per-version apply
- **Status**: done
- **Files**: `new:tools/scripts/release/engine/retire-packagist-versions.script.ts`, `new:tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts`, `new:tools/scripts/package/public-consumer-receipt.service.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Dry-run default, narrow explicit --apply only. Reuse x13 exact alias observer and source ledger registryObservations.packagist.reservations after held S3 lands; do not copy/fork S3. Missing dependency/evidence blocks mutation. Formalize validation of existing actual public-consumer-proof runner receipts: PHP ordinary public exact constraint as the cleanup prerequisite; optional npm public default receipt is validated when supplied but never delays PHP cleanup while npm is pending. Both actual PHP and npm verification remain required separately before Python publication. For supplied proofs require exact certified source/tags/registry source or integrity, inert import, cold and disconnected warm one-page A5/text/qpdf/process cleanup, official worker manifest and activated browser pin/digests, removed scratch. Candidate/failed/incomplete receipts cannot authorize. Recheck exact Composer p2 alias/source before mutation. Check current npm identity only when its optional proof was supplied. Select only exact pre-observed wrong raw numeric project versions with matching normalized identity, source/dist and annotated historical project tag/source; prove historical PHP component version differs, protect correct alias and all PHP primary identities. Never select dev refs, unknown entries, package or Git tags. Fresh bounded fixed p2 metadata verifies live source/ref before each action and disappearance after each. The full package API is historical inventory only; its12h cache never gates current alias admission or removal. Use local exact Git expectation and qualified PHP tags, fresh expanded p2 source/dist and actual public Composer lock/consumer receipts as current truth; never wait for cached UI JSON to agree. Respect p2 minifier protocol or fail closed unsupported; finite network/deadline/body bounds, no redirects/auth on reads. Auth only from PACKAGIST_USERNAME and PACKAGIST_MAIN_API_TOKEN environment at explicit apply; header Bearer USERNAME:TOKEN, never URL/log/receipt, sanitize errors and ignore response bodies. Sequential DELETE exact version endpoint only, accept204 or404 only after fresh absence verification, stop on any mismatch/auth/error/stale or unconfirmed removal, preserve prior successes in a sanitized result. Already absent versions are idempotent skips. Immutable reservations never removed or republished. No automatic broad retries or unknown targets. Actual public runner lives in ignored release0.37 checkpoint; integration of successful real receipts is prerequisite, no installations executed now. Official documentation https://packagist.org/apidoc verified2026-12-20. Keep all source held until current release ends.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts --bail`; injected fixtures cover known wrong versus correct/dev/unknown entries, source mismatch, stale metadata, failed/private/incomplete receipts, exact public source/integrity, dry-run no auth/mutation, sequential successful apply and fresh disappearance, already absent/404 idempotency, auth failure and stop, credentials redacted from errors/results. No external write in tests."
  - "Run `bun run typecheck` and `bun run validate`; preserve old S3 and metadata refs and ensure current source with missing public receipts/reservations fails closed. No Cargo/browser build or package install."
  - "Run `git diff --check`; inspect fixed endpoints, bounded metadata, version-only DELETE routing, env-only auth, per-target pre/post checks and integration order."
- shipped-in: `7f156159dc06`
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: gpt-6.2-sol
- review-log: approved by gpt-6.2-sol — verified at 7f156159dc06, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 3/3: (1) The exact 7f156159dc06 synthetic fixture suite passed 8/8. It exercised historical reservation/source identity, public versus private proof, stale and malforme… (2) bun run typecheck and bun run validate both exited 0 in the assigned reviewer unit. The live integration suite passed 10/10 including the later mirror-poll reg… (3) git diff --check passed on both the registered candidate and delivery merge 7a6b16e3e. Exact source fixes public GET endpoints, bounds time/body, refuses redir… — Independent verdict on registered candidate 7f156159dc06, verified ancestor of delivery 7a6b16e3e. No registry operations, installation, or unrelated implementation changes were performed.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts --bail`; injected fixtures cover known wrong versus correct/dev/unknown entries, source mismatch, stale metadata, failed/private/incomplete receipts, exact public source/integrity, dry-run no auth/mutation, sequential successful apply and fresh disappearance, already absent/404 idempotency, auth failure and stop, credentials redacted from errors/results. No external write in tests.
- Run `bun run typecheck` and `bun run validate`; preserve old S3 and metadata refs and ensure current source with missing public receipts/reservations fails closed. No Cargo/browser build or package install.
- Run `git diff --check`; inspect fixed endpoints, bounded metadata, version-only DELETE routing, env-only auth, per-target pre/post checks and integration order.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1587758,"agent":"gpt-6.1-sol","at":"2026-12-20T16:18:53.751Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.1-sol/x-71c90de2-all-G4/packagist-historical-soft-delete","wallMs":5241249}
