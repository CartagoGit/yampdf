---
id: x-b03cb78b
title: "harden Composer root adapter drift and publication guidance"
kind: fix
status: done
type: proposal
track: pdf
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T19:47:29.589Z
shipped-in:
  - "1c94e667b168"
---

# x-b03cb78b — harden Composer root adapter drift and publication guidance

## goal

Keep the Composer root adapter test synchronized with the internal manifest and make future Packagist registration guidance explicit without claiming publication.

## why

The first root adapter proof used fixed component version/range expectations and displayed a deployed Pages feed example; mechanical PHP releases would make those assertions drift and the feed is only an operator rehearsal.

## non-goals

- No Packagist registration or upload
- No PHP binding source changes
- No registry publication

## slices

- global_gate: none

### S1 — S1
- **Status**: done
- **Files**: `tools/scripts/package/composer-root-compatibility.spec.ts`, `docs/distribution.md`, `README.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` derives version, compatibility, autoload and technical-tag expectations from the actual binding manifest in a network-disabled Docker fixture; `bun run validate` passes and docs link Packagist submission without presenting the static feed as deployed."
- criterion-evidence: 1 pass tools/scripts/package/composer-root-compatibility.spec.ts @3ed5d42
- ledger: {"activeMs":409698,"agent":"gpt-5.6-luna","at":"2026-12-14T19:54:23.698Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-5.6-luna/x-b03cb78b-all/composer-drift","wallMs":409698}
- shipped-in: `1c94e667b168`
- criterion-evidence: 1 pass tools/scripts/package/composer-root-compatibility.spec.ts @3ed5d42
- review-state: delegated
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- follow-up: x-ee6b62da
- criterion-evidence: 1 pass tools/scripts/package/composer-root-compatibility.spec.ts @3ed5d42
- criterion-evidence: 1 pass tools/scripts/package/composer-root-compatibility.spec.ts @3ed5d42
- review-log: requested_changes by mai-code-2-flash — C1 spec green in quiet rerun and docs language verified. Validate is the only unmet gate: apps/external-mcp/package.json missing at candidate and current G67 state.; unmet: `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` derives version, compatibility, autoload and technical-tag expectations from the actual binding manifest in a network-disabled Docker fixture; `bun run validate` passes and docs link Packagist submission without presenting the static feed as deployed. => The Composer root spec passes on rerun (1/1,14 expect, exit0 in4.41s) and the candidate docs distinguish operator-only feed rehearsal and link Packagist submission; the static feed is not presented as deployed. However bun run validate exits1 at candidate1c94e667b168 and at the later checkout because apps/external-mcp is missing package.json, so the declared validate portion is unmet. The candidate diff is docs/distribution.md plus the existing spec behavior; the app-metadata blocker is outside slice Files.

## acceptance

- `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` derives version, compatibility, autoload and technical-tag expectations from the actual binding manifest in a network-disabled Docker fixture; `bun run validate` passes and docs link Packagist submission without presenting the static feed as deployed.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T19:47:34.132Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-b03cb78b-all/composer-drift"}
