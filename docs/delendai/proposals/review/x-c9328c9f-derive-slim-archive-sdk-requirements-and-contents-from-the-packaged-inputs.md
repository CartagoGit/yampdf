---
id: x-c9328c9f
title: "Derive slim archive SDK requirements and contents from the packaged inputs"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T08:28:43.814Z
---

# x-c9328c9f — Derive slim archive SDK requirements and contents from the packaged inputs

## goal

Generate accurate setup information from the staged SDK manifests and actual archive contents, so supported runtime constraints and provisioned files stay synchronized across releases.

## why

The aggregate slim README repeats Node, Python and PHP constraints from package manifests, originally reported PHP 8.0 and now carries a separate handwritten 7.4 minimum. The layout also calls staged Go, .NET and Java bindings Git-only despite their included source and the Java JAR. This drifts from independent package versions and the release catalog.

## non-goals

- Changing runtime support, package contents, SDK versions, registry permissions or public registry claims.
- Changing the separate C/C++ SDK README.

## slices

- global_gate: none

### S1 — Project supported runtime ranges and actual staged bindings into the slim README
- **Status**: review
- **Files**: `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/release-metadata.service.ts`, `tools/scripts/package/release-metadata.spec.ts`
- **Gate**: type
- **Decisions**: Read exact Node, Python and PHP runtime constraints from the copies inside the aggregate stage. Retain the package manifest range rather than translating or widening it. List optional Go, .NET, and Java entries only when staged, and require the Java JAR before claiming it is bundled. Preserve exact ledger-derived Java archive version and the existing managed-browser explanation; avoid registry availability claims in a portable archive.
- acceptance:
  - "Run `bun test tools/scripts/package/release-metadata.spec.ts --bail` for current and synthetic changed ranges, optional SDK absence or presence, and fail-closed invalid or missing constraints."
  - "Run `bun run package` in the existing toolbox flow and inspect the generated README against its staged manifests and archive members. Run `bun run typecheck` and `bun run validate`."
- shipped-in: `f470ec35a242`
- ledger: {"activeMs":166612,"agent":"gpt-6.2-sol","at":"2026-12-28T08:34:59.612Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c9328c9f-S1/derive-slim-archive-sdk-requirements-and","wallMs":166612}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/package/release-metadata.spec.ts --bail` for current and synthetic changed ranges, optional SDK absence or presence, and fail-closed invalid or missing constraints.
- Run `bun run package` in the existing toolbox flow and inspect the generated README against its staged manifests and archive members. Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T08:28:51.091Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-c9328c9f-all/work"}
