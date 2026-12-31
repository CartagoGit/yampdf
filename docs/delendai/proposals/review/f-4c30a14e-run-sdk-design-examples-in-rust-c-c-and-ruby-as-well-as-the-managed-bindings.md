---
id: f-4c30a14e
title: "Run SDK design examples in Rust, C, C++ and Ruby as well as the managed bindings"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T04:18:23.389Z
---

# f-4c30a14e — Run SDK design examples in Rust, C, C++ and Ruby as well as the managed bindings

## goal

Expose the four additional native and Ruby consumers with versioned setup, localized help, source and per-language PDF evidence from the shared Preview designs.

## why

The gallery currently has seven runtime choices and omits the native library and Ruby.

## non-goals

- Never use an output from a different SDK or run downloaded user code.

## slices

- global_gate: none

### S1 — Build the exact native libraries and execute offline gallery samples under pinned toolchains
- **Status**: review
- **DependsOn**: [f-e99c9b81, f-d68abe49]
- **Files**: `.github/actions/build-docs/action.yml`, `docker/toolbox/Dockerfile`, `new:apps/docs/src/data/playground-native.service.ts`, `apps/docs/src/i18n/example-guide.constant.ts`, `apps/docs/src/data/playground-output.service.ts`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/server/build.script.ts`, `tools/scripts/docs/playground-output.script.ts`, `tools/scripts/docs/playground-output.spec.ts`, `apps/docs/tests/playground.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the checksum-verified corpus and existing native worker. Verify the SDK source, component version, produced bytes and thumbnail of each record.
- acceptance:
  - "Run `bun test tools/scripts/docs/playground-output.spec.ts` and produce real SDK output in the offline toolbox."
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run `bun test apps/docs/tests/playground.spec.ts` and verify all native examples offline with the same revision, SDK and source."
- shipped-in: `824cf1f9de32`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/docs/playground-output.spec.ts` and produce real SDK output in the offline toolbox.
- Run `bun run typecheck` and `bun run validate`.
- Run `bun test apps/docs/tests/playground.spec.ts` and verify all native examples offline with the same revision, SDK and source.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":616041,"agent":"gpt-6.3-astra","at":"2026-12-31T04:18:30.435Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-4c30a14e-all/gallery-native","wallMs":1580041}
