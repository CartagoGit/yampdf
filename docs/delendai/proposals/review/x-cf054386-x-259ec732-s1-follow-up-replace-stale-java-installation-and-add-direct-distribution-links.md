---
id: x-cf054386
title: "x-259ec732 S1 follow-up: Replace stale Java installation and add direct distribution links"
kind: fix
status: review
type: proposal
track: sdk
date: 2026-12-28
follows: x-259ec732 S1
---

# x-cf054386 — x-259ec732 S1 follow-up: Replace stale Java installation and add direct distribution links

## goal

Meet the criteria gpt-6-luna found unmet in x-259ec732 S1:

- Run `bun run validate` and cross-check Maven and Gradle examples with the public Maven Central POM and the documented Java baseline.: The optional offline section links to the generic https://github.com/CartagoGit/yampdf/releases page, which does not publish the Java aggregate slim archive it tells users to use. The offline installation path therefore cannot obtain the documented JARs/worker from that link. Replace it with an accurate reference to the already obtained local archive and state how the user gets that archive; leave the Maven Central coordinates and API example intact.

## why

The review of x-259ec732 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-259ec732: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Replace stale Java installation and add direct distribution links
- **Status**: review
- **Files**: `product/yampdf/bindings/java/README.md`
- **Gate**: none
- **Decisions**: Use the actual published Maven coordinates, version listing and default constructor. Keep the offline archive as an explicitly optional path.
- acceptance:
  - "Run `bun run validate` and cross-check Maven and Gradle examples with the public Maven Central POM and the documented Java baseline. — proven by a spec `delendai work deliver` runs"
- shipped-in: `08a5a5893f96`
- ledger: {"activeMs":54127,"agent":"gpt-6.2-sol","at":"2026-12-28T03:46:50.127Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-cf054386-S1/java-offline-archive-documentation","wallMs":54127}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run validate` and cross-check Maven and Gradle examples with the public Maven Central POM and the documented Java baseline. — proven by a spec `delendai work deliver` runs
