---
id: x-259ec732
title: "Document ordinary Java installation from Maven Central"
kind: fix
status: review
type: proposal
track: sdk
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T03:39:31.322Z
---

# x-259ec732 — Document ordinary Java installation from Maven Central

## goal

Make the Java SDK README use the verified Maven Central coordinates and the ordinary default client.

## why

Maven Central serves 0.3.6 but the SDK README still says publication is pending and leads every consumer to a local archive.

## non-goals

- No registry publication, coordinate rename, version override or Java API change.

## slices

- global_gate: none

### S1 — Replace stale Java installation and add direct distribution links
- **Status**: review
- **Files**: `product/yampdf/bindings/java/README.md`
- **Gate**: none
- **Decisions**: Use the actual published Maven coordinates, version listing and default constructor. Keep the offline archive as an explicitly optional path.
- acceptance:
  - "Run `bun run validate` and cross-check Maven and Gradle examples with the public Maven Central POM and the documented Java baseline."
- shipped-in: `ba330cb205ac`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run validate` and cross-check Maven and Gradle examples with the public Maven Central POM and the documented Java baseline.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":71124,"agent":"gpt-6.2-sol","at":"2026-12-28T03:39:37.876Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-259ec732-all/java-public-install-docs","wallMs":71124}
