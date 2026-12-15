---
id: x-ee6b62da
title: "x-b03cb78b S1 follow-up: S1"
kind: fix
status: review
type: proposal
track: pdf
date: 2026-12-14
follows: x-b03cb78b S1
---

# x-ee6b62da — x-b03cb78b S1 follow-up: S1

## goal

Meet the criteria mai-code-2-flash found unmet in x-b03cb78b S1:

- `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` derives version, compatibility, autoload and technical-tag expectations from the actual binding manifest in a network-disabled Docker fixture; `bun run validate` passes and docs link Packagist submission without presenting the static feed as deployed.: The Composer root spec passes on rerun (1/1,14 expect, exit0 in4.41s) and the candidate docs distinguish operator-only feed rehearsal and link Packagist submission; the static feed is not presented as deployed. However bun run validate exits1 at candidate1c94e667b168 and at the later checkout because apps/external-mcp is missing package.json, so the declared validate portion is unmet. The candidate diff is docs/distribution.md plus the existing spec behavior; the app-metadata blocker is outside slice Files.

## why

The review of x-b03cb78b S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-b03cb78b: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — S1
- **Status**: review
- **Files**: `tools/scripts/package/composer-root-compatibility.spec.ts`, `docs/distribution.md`, `README.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` derives version, compatibility, autoload and technical-tag expectations from the actual binding manifest in a network-disabled Docker fixture; `bun run validate` passes and docs link Packagist submission without presenting the static feed as deployed. — proven by tools/scripts/package/composer-root-compatibility.spec.ts"
- shipped-in: `cd3f692c6e95`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` derives version, compatibility, autoload and technical-tag expectations from the actual binding manifest in a network-disabled Docker fixture; `bun run validate` passes and docs link Packagist submission without presenting the static feed as deployed.
