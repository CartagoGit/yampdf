---
id: f-7cf24abb
title: "f-e70bcb91 S1 follow-up: Install a locally packed npm SDK with its matching native worker"
kind: feat
status: review
type: proposal
track: distribution
date: 2026-12-13
follows: f-e70bcb91 S1
---

# f-7cf24abb — f-e70bcb91 S1 follow-up: Install a locally packed npm SDK with its matching native worker

## goal

Meet the criteria mai-code-2-flash found unmet in f-e70bcb91 S1:

- `bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts --profiles=profiles.json` proves the same two local tarballs against explicit Node and TypeScript runtime profiles, including historical compiler floors.: Ran once from G12; it exited before smoke setup with ENOENT open profiles.json. The worktree search found no profiles.json, and tools/scripts/package/consumer-runtime-smoke.script.ts only reads the named file and defines no fallback or generator.

## why

The review of f-e70bcb91 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-e70bcb91: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Generate versioned, reproducible TypeScript consumer profiles
- **Status**: review
- **Files**: `new:tools/scripts/package/consumer-runtime-profiles.script.ts`, `new:tools/scripts/package/consumer-runtime-pins.json`, `tools/scripts/package/consumer-runtime-smoke.script.ts`, `tools/scripts/package/consumer-runtime-smoke.spec.ts`, `tools/scripts/package/language-runtime-provision.service.ts`
- **Gate**: e2e
- **Decisions**: Provide an explicit preparation command using checksum-pinned Linux x64 Node distributions and compiler tarballs, verified SDK and worker packs, and the managed browser pin. Persist generated paths only in the caller's ignored workspace output. Keep ordinary consumer execution offline and never provision implicitly. Use the existing toolbox or verified curl/tar host tools.
- acceptance:
  - "`bun tools/scripts/package/consumer-runtime-profiles.script.ts --packs=<verified-pack-receipt.json> --browser=<managed-browser> --output=<generated-profiles.json>` creates the exact pinned local profile, and `bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts --profiles=<generated-profiles.json>` verifies identical npm packs across Node 18/22/24/26 and TypeScript 3.8–7."
  - "`bun test tools/scripts/package/consumer-runtime-smoke.spec.ts --bail` proves pin coverage, actionable missing profile handling and offline checksum refusal. `bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 2 pass tools/scripts/package/consumer-runtime-smoke.spec.ts @95c5849
- ledger: {"activeMs":520442,"agent":"gpt-6-luna","at":"2026-12-13T17:39:15.442Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-7cf24abb-S1/f-e70bcb91-s1-follow-up-install-a-locally-packed","wallMs":520442}
- shipped-in: `b08e4de608dd`
- review-implementer: gpt-6-luna
- criterion-evidence: 2 pass tools/scripts/package/consumer-runtime-smoke.spec.ts @95c5849
- review-state: done
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at integrated commit d398fa9761e6b0efd210c14b5ded0d77ac34424a and implementation b08e4de608dd1bac8ae4a7dec10f2fcffa5130d9. Retained pinned profiles and real matrix evidence cover Node 18/22/24/26 and TypeScript 3.8–7; focused smoke is 3 pass / 0 fail / 17 assertions. Repeated isolated smoke, typecheck, and validate all passed. No scope defect found.

## acceptance

- `bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts --profiles=profiles.json` proves the same two local tarballs against explicit Node and TypeScript runtime profiles, including historical compiler floors.
- `bun tools/scripts/package/consumer-runtime-profiles.script.ts --packs=<verified-pack-receipt.json> --browser=<managed-browser> --output=<generated-profiles.json>` creates the exact pinned local profile, and `bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts --profiles=<generated-profiles.json>` verifies identical npm packs across Node 18/22/24/26 and TypeScript 3.8–7.
- `bun test tools/scripts/package/consumer-runtime-smoke.spec.ts --bail` proves pin coverage, actionable missing profile handling and offline checksum refusal. `bun run typecheck` and `bun run validate` pass.
