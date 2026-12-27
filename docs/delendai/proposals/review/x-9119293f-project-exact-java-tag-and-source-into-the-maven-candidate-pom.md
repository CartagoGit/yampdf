---
id: x-9119293f
title: "Project exact Java tag and source into the Maven candidate POM"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T22:39:37.782Z
---

# x-9119293f — Project exact Java tag and source into the Maven candidate POM

## goal

Include the immutable Java component tag and corresponding SDK source URL in the next certified Maven candidate POM.

## why

The private certified Java 0.3.4 POM serializes the SCM tag java/v${project.version}, and its source link moves with main. The release builder knows the exact component version and certified source commit.

## non-goals

- No remote registry writes, changes to archived 0.3.4 bytes or manual ledger edits.
- No change to Java coordinates, compiler floor, runtime dependencies or public API.

## slices

- global_gate: none

### S1 — Bind Maven candidate SCM metadata to the release version and source tree
- **Status**: review
- **Files**: `product/yampdf/bindings/java/pom.xml`, `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/package/registry-candidate.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/package/registry-candidate.spec.ts` and verify the built POM serializes exact component version, catalog tag and immutable binding source location, including prerelease versions."
  - "Run `bun run release:plan --json` and verify the Release Engine independently advances Java beyond 0.3.4 without a manual ledger edit."
  - "Use the existing pinned toolbox to run `bun tools/scripts/package/registry-candidate.script.ts --prepare-maven` against the proposed source and check exact staged POM and rehearsal ZIP identities before any registry operation."
- shipped-in: `9c61ecdefe92`
- ledger: {"activeMs":282099,"agent":"gpt-6.2-sol","at":"2026-12-27T22:48:29.099Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-9119293f-S1/exact-java-scm","wallMs":282099}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/registry-candidate.spec.ts @26efe54

## acceptance

- Run `bun test tools/scripts/package/registry-candidate.spec.ts` and verify the built POM serializes exact component version, catalog tag and immutable binding source location, including prerelease versions.
- Run `bun run release:plan --json` and verify the Release Engine independently advances Java beyond 0.3.4 without a manual ledger edit.
- Use the existing pinned toolbox to run `bun tools/scripts/package/registry-candidate.script.ts --prepare-maven` against the proposed source and check exact staged POM and rehearsal ZIP identities before any registry operation.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T22:39:44.790Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-9119293f-all/work"}
