---
id: x-a79e0b2a
title: "Version and package the canonical Java SDK README on Maven"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T04:54:06.689Z
shipped-in:
  - "48af14cc27ac8a6f9463b6d7059be1b511ef007a"
---

# x-a79e0b2a — Version and package the canonical Java SDK README on Maven

## goal

Make Java README corrections reach the next independently versioned Maven package and verify the exact documented source on the public channel.

## why

The live alpha documentation audit found that Java 0.3.6 has correct POM identity and source links but carries older SDK documentation. The Release Engine plans no Java update because its package catalog omits the canonical README.

## non-goals

- No manual version override, republishing Java 0.3.6, Maven publication or lifecycle promotion.

## slices

- global_gate: none

### S1 — Fingerprint, embed and verify the exact Java README
- **Status**: done
- **Files**: `releases/components.json`, `product/yampdf/bindings/java/pom.xml`, `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/release/engine/alpha-public-documentation.service.ts`, `tools/scripts/release/engine/record-alpha-distribution.script.ts`, `tools/scripts/release/engine/tests/alpha-public-documentation.spec.ts`
- **Gate**: type
- **Decisions**: Declare the tagged Java README as a package-owned artifact. Reuse the staged Maven META-INF resource path, and compare the shipped README bytes to the exact public JAR receipt when the tag declares the packaged README. Preserve historical Maven identity and Java 0.3.6 compatibility when the tag predates this declaration. Keep the POM source and Pages link verification.
- acceptance:
  - "Run the Release Engine with `bun run release:plan -- --json` before and after the declaration. Java must receive its own patch for the corrected guide, with no handwritten version."
  - "Run `bun test tools/scripts/release/engine/tests/alpha-public-documentation.spec.ts tools/scripts/package/registry-candidate.spec.ts` with exact and altered Java README artifacts. Run `bun run typecheck` and `bun run validate`."
- shipped-in: `4e1bc0ab34e5`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 48af14cc27ac, validate exit 0 and tests 31/33 claimed, no recorded run cited; acceptance 2/2: (1) Ran the plan at the implementation parent and the delivered unit: before, Java remained 0.3.6 with docs-only/no bump; after, Java is independently planned at 0… (2) Exact focused run passed 31, skipped 2 optional Maven integration tests, and had 0 failures. Typecheck and validate both passed locally. The private Maven proo…

## acceptance

- Run the Release Engine with `bun run release:plan -- --json` before and after the declaration. Java must receive its own patch for the corrected guide, with no handwritten version.
- Run `bun test tools/scripts/release/engine/tests/alpha-public-documentation.spec.ts tools/scripts/package/registry-candidate.spec.ts` with exact and altered Java README artifacts. Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":222000,"agent":"gpt-6.2-sol","at":"2026-12-28T04:54:13.707Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-a79e0b2a-all/version-java-sdk-documentation","wallMs":222000}
