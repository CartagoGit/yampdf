---
id: x-61aac2c3
title: "Require an unambiguous status on every Java worker response frame"
kind: fix
status: ready
type: proposal
track: bindings
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:06:42.309Z
---

# x-61aac2c3 — Require an unambiguous status on every Java worker response frame

## goal

Report incomplete or ambiguous Java worker headers as transport errors and preserve legitimate diagnostic frames.

## why

Latest audit Y03 was confirmed in the Java source smoke. A frame missing the required boolean status was classified as a valid native diagnostic because the parser defaulted the property to false. The same parser accepts a repeated status property. The neutral frame requires an explicit status; the current Java interface should keep that contract before adding further operations.

## non-goals

- No change to the neutral protocol version, SDK API or native error codes.
- The worker lifecycle and cross-platform ownership policies have their own acceptance and are not changed here.

## slices

- global_gate: none

### S1 — Validate status presence and reject duplicate response header properties
- **Status**: pending
- **Files**: `product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerTransportService.java`, `product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`
- **Gate**: e2e
- **Decisions**: Use one bounded Java header parser with explicit boolean presence and Jackson duplicate detection. Leave payload parsing, accepted diagnostic content and transport size limits unchanged. Integrate after f-50e4d244 if its file-backed merge is in flight because the smoke classes share the same source.
- acceptance:
  - "`bun tools/scripts/package/java-sdk-smoke.script.ts --source` fails before the parser change and passes afterward on synthetic missing and duplicate status headers while retaining valid diagnostic, merge, inspect, limits and timeout checks."
  - "`bun run validate` passes on the exact delivery branch."

## acceptance

- `bun tools/scripts/package/java-sdk-smoke.script.ts --source` fails before the parser change and passes afterward on synthetic missing and duplicate status headers while retaining valid diagnostic, merge, inspect, limits and timeout checks.
- `bun run validate` passes on the exact delivery branch.
