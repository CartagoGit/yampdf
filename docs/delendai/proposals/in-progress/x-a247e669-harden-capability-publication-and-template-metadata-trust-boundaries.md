---
id: x-a247e669
title: "Harden capability, publication, and template metadata trust boundaries"
kind: fix
status: in-progress
type: proposal
track: metadata
date: 2026-12-10
delendai-version: 0.4.19
createdAt: 2026-12-10T20:56:10.189Z
---

# x-a247e669 — Harden capability, publication, and template metadata trust boundaries

## goal

Duplicate descriptors, mutable fingerprint inputs, and ambiguous template archives fail closed with exact diagnostics.
Trusted identities describe real owned data instead of process-local object identity or inherited JavaScript properties.

## why

The capability compiler currently treats Set.add() as a duplicate probe and accepts incomplete manually parsed metadata.
Document fingerprints are cached by WeakMap identity even when Uint8Array/source objects can mutate.
Template overwrite is checked after identity skipping, legacy aliases use inherited object properties, and archive trust is format/version-sensitive.

## non-goals

- Reworking the public YamPdf operation catalog or adding new PDF operations.
- Replacing the canonical S1 document fingerprint service with a new transport protocol.

## slices

- global_gate: e2e

### S1 — Validate capability descriptor identity and schema strictly
- **Status**: pending
- **Files**: `libs/capabilities/capability-compiler.service.ts`, `libs/capabilities/capability.model.ts`, `product/yampdf/bindings/capability.schema.json`, `tools/scripts/capabilities/capabilities.spec.ts`
- **Gate**: e2e
- **Decisions**: Use explicit Set.has()/Map ownership checks and schema-first validation; do not infer a capability from text in a comment or inherited object property.
- acceptance:
  - "`bun test tools/scripts/capabilities/capabilities.spec.ts --bail` exits 0 and duplicate binding IDs or duplicate language IDs are rejected with the exact descriptor field."
  - "`bun test tools/scripts/capabilities/capabilities.spec.ts --bail` exits 0 and invalid catalogVersion, contractVersion, transport, resultKind, MIME/text mode, array shape and export metadata fail before repository scanning completes."
  - "`bun tools/scripts/capabilities/compile-capabilities.script.ts --check` exits 0 on every checked-in descriptor and a synthetic descriptor remains fully auto-discovered."
  - "`bunx tsc --noEmit` exits 0."
- criterion-evidence: 1 fail tools/scripts/capabilities/capabilities.spec.ts @9d76d5a
- criterion-evidence: 2 fail tools/scripts/capabilities/capabilities.spec.ts @9d76d5a
- ledger: {"activeMs":49271,"agent":"mai-code-2","at":"2026-12-10T21:12:12.271Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/mai-code-2/x-a247e669-S1/capability-trust-validation","wallMs":49271}

### S2 — Make publication fingerprint caches safe for mutable inputs
- **Status**: pending
- **Files**: `apps/preview/src/domain/document-fingerprint.service.ts`, `apps/preview/tests/document-state.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and mutating the same Uint8Array or source object after hashing cannot reuse a stale PDF/source fingerprint."
  - "`bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and identical immutable publication snapshots still reuse the supplied fingerprint without a second digest."
  - "`bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and canonical source serialization is locale-independent and rejects unsupported values rather than silently changing JSON meaning."
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @23cdf44
- criterion-evidence: 2 fail apps/preview/tests/document-state.spec.ts @23cdf44
- criterion-evidence: 3 fail apps/preview/tests/document-state.spec.ts @23cdf44
- ledger: {"activeMs":42372,"agent":"mai-code-2","at":"2026-12-10T21:15:57.372Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/mai-code-2/x-a247e669-S2/immutable-fingerprint-inputs","wallMs":42372}

### S3 — Make template archive identity, overwrite and aliases exact
- **Status**: pending
- **Files**: `apps/preview/src/client/examples.ui.ts`, `apps/preview/src/client/template-gallery.registry.ts`, `apps/preview/tests/editor.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 for unchanged import skip, changed same-identity update with overwrite, and conflict/skip without overwrite."
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and reserved or inherited aliases such as constructor and __proto__ return null through own-property or Map lookup."
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and unknown future formats/versions are rejected while explicitly supported legacy versions migrate."
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and canonical resources retain ownership evidence without requiring every unused fixture asset to be referenced."

## acceptance

- `bun test tools/scripts/capabilities/capabilities.spec.ts --bail` exits 0 and duplicate binding IDs or duplicate language IDs are rejected with the exact descriptor field.
- `bun test tools/scripts/capabilities/capabilities.spec.ts --bail` exits 0 and invalid catalogVersion, contractVersion, transport, resultKind, MIME/text mode, array shape and export metadata fail before repository scanning completes.
- `bun tools/scripts/capabilities/compile-capabilities.script.ts --check` exits 0 on every checked-in descriptor and a synthetic descriptor remains fully auto-discovered.
- `bunx tsc --noEmit` exits 0.
- `bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and mutating the same Uint8Array or source object after hashing cannot reuse a stale PDF/source fingerprint.
- `bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and identical immutable publication snapshots still reuse the supplied fingerprint without a second digest.
- `bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and canonical source serialization is locale-independent and rejects unsupported values rather than silently changing JSON meaning.
- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 for unchanged import skip, changed same-identity update with overwrite, and conflict/skip without overwrite.
- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and reserved or inherited aliases such as constructor and __proto__ return null through own-property or Map lookup.
- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and unknown future formats/versions are rejected while explicitly supported legacy versions migrate.
- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and canonical resources retain ownership evidence without requiring every unused fixture asset to be referenced.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-10T20:56:13.425Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/x-a247e669-all/external-audit-trust-boundaries"}
