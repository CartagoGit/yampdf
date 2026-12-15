---
id: x-e5ddae7b
title: "Fetch the pinned Maven distribution from Apache downloads"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T22:06:51.290Z
shipped-in:
  - "d865ae2c7cd0c7e24e0aa80223fcbd5d8342cf98"
---

# x-e5ddae7b — Fetch the pinned Maven distribution from Apache downloads

## goal

Keep hosted Docs and release toolbox builds working when Maven Central rate-limits the pinned Maven distribution download.

## why

Docs workflow run 49031859900 on 96d998dd failed before the offline examples because the Maven 3.9.16 distribution download returned HTTP 429 on every retry. Apache publishes the same binary at downloads.apache.org and in the Apache release archive. Both official SHA-512 receipts match the existing toolbox pin.

## non-goals

- Changing the Maven version, checksum, toolbox image count or registry publishing flow

## slices

- global_gate: none

### S1 — Use Apache downloads and the immutable Apache archive for Maven
- **Status**: done
- **Files**: `docker/toolbox/Dockerfile`
- **Gate**: e2e
- **Decisions**: Use Apache downloads as primary binary origin and the Apache release archive if primary transport fails. Verify the same pinned SHA-512 before extraction. A successful response with wrong bytes must fail closed.
- acceptance:
  - "`bun run toolbox build` builds the existing cumulative image with the same pinned Maven SHA-512."
  - "`bun run toolbox run --offline mvn --version` reports Maven 3.9.16 from the built image."
  - "`bun run validate` passes."
- ledger: {"activeMs":386726,"agent":"gpt-6.2-sol","at":"2026-12-12T22:15:02.726Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-e5ddae7b-S1/fetch-the-pinned-maven-distribution-from-apache","wallMs":386726}
- shipped-in: `40fa59310abb`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at d865ae2c7cd0, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 3/3: (1) bun run toolbox build completed and built yampdf-toolbox; Maven pin remained 3.9.16. (2) offline mvn --version reported Apache Maven 3.9.16, Java 21.0.13.1. (3) bun run validate reported PASS. — Verified candidate d865ae2c. bun run toolbox build passed, bun run toolbox run --offline mvn --version reported Maven 3.9.16 under JDK21.1, and bun run validate passed.

## acceptance

- `bun run toolbox build` builds the existing cumulative image with the same pinned Maven SHA-512.
- `bun run toolbox run --offline mvn --version` reports Maven 3.9.16 from the built image.
- `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T22:06:58.745Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-e5ddae7b-all/work"}
