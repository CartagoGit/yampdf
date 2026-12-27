---
id: x-3f491aa5
title: "Make YamPdf onboarding native to each consumer ecosystem"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-27
delendai-version: 0.4.47
createdAt: 2026-12-27T13:39:47.437Z
---

# x-3f491aa5 — Make YamPdf onboarding native to each consumer ecosystem

## goal

Give every supported SDK a comparable consumer-first guide and make the shared install catalog expose only its own package ecosystem.

## why

The root README opens with Bun workspace commands and stale distribution claims, the Java SDK guide gives Bun-only maintainer commands, and verified Python and Rust packages do not project their native installation in the shared Docs and MCP model. Consumers should start from their own package manager and language.

## non-goals

- Do not claim unpublished Java packages, add unverified runtimes or publish immutable releases here. Handle new CLI entry points and the reader application in their own proposals.

## slices

- global_gate: none

### S1 — Give the product and SDK READMEs a consumer-first structure
- **Status**: review
- **Files**: `README.md`, `product/yampdf/core/README.md`, `product/yampdf/bindings/ts/README.md`, `product/yampdf/bindings/python/README.md`, `product/yampdf/bindings/php/README.md`, `product/yampdf/bindings/go/README.md`, `product/yampdf/bindings/java/README.md`, `product/yampdf/bindings/dotnet/src/README.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun run validate` and confirm all root guide links resolve and every guide leads with its own install or availability and native usage."
- shipped-in: `3ad4a652f5b4`
- ledger: {"activeMs":59930,"agent":"gpt-6.2-sol","at":"2026-12-27T13:43:14.930Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3f491aa5-S1/consumer-first-readmes","wallMs":59930}
- review-state: in_review
- review-implementer: gpt-6.2-sol

### S2 — Use verified Python and Rust receipts for native install commands
- **Status**: review
- **Files**: `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `apps/docs/tests/distribution.spec.ts`, `apps/docs/src/components/distribution-page.component.tsx`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/distribution.spec.ts` and prove PyPI uses pip, crates.io uses Cargo and malformed evidence cannot enable registry installation."
- shipped-in: `3809e7821bbf`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass libs/package-downloads/tests/downloads-cli.spec.ts,apps/docs/tests/distribution.spec.ts @629e900
- ledger: {"activeMs":302000,"agent":"gpt-6.2-sol","at":"2026-12-27T13:48:45.948Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3f491aa5-S2/native-install-catalog","wallMs":302000}

## acceptance

- Run `bun run validate` and confirm all root guide links resolve and every guide leads with its own install or availability and native usage.
- Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/distribution.spec.ts` and prove PyPI uses pip, crates.io uses Cargo and malformed evidence cannot enable registry installation.
