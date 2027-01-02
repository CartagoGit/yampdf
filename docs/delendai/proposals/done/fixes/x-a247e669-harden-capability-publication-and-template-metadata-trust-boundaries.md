---
id: x-a247e669
title: "Harden capability, publication, and template metadata trust boundaries"
kind: fix
status: done
type: proposal
track: metadata
date: 2026-12-10
delendai-version: 0.4.19
createdAt: 2026-12-10T20:56:10.189Z
shipped-in:
  - "38fcea128f9f315560a43240232b2eea38774a71"
  - "2e625c358c91"
  - "39cc2a956721"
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
- **Status**: done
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
- shipped-in: `2e625c358c91`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: deepseek-v4.1-flash
- criterion-evidence: 1 fail tools/scripts/capabilities/capabilities.spec.ts @9d76d5a
- criterion-evidence: 2 fail tools/scripts/capabilities/capabilities.spec.ts @9d76d5a
- review-log: approved by deepseek-v4.1-flash — verified at 2e625c358c91, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 4/4: (1) Ran once; 8 passed, 0 failed, 38 assertions, including duplicate binding and language IDs fail closed. (2) Same single run; 8/8 passed including malformed versions, enums, arrays and export metadata. (3) Ran once; capabilities OK with 12 operations and 10 languages; the spec covers synthetic descriptor auto-discovery. (4) bun x tsc --noEmit exited 0. — Approved x-a247e669 S1: capabilities spec 8/8, compiler check OK and typecheck clean.
- review-attribution: mai-code-2 from commit 2e625c358c91 names refs/heads/wip/implement/mai-code-2/x-a247e669-S1/capability-trust-validation (2e625c358c91778e297530d385a4e351b410ad0f), opened by deepseek-v4.1-flash

### S2 — Make publication fingerprint caches safe for mutable inputs
- **Status**: done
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
- shipped-in: `39cc2a956721`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: deepseek-v4.1-flash
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @23cdf44
- criterion-evidence: 2 fail apps/preview/tests/document-state.spec.ts @23cdf44
- criterion-evidence: 3 fail apps/preview/tests/document-state.spec.ts @23cdf44
- review-log: approved by deepseek-v4.1-flash — verified at 39cc2a956721, validate exit 0 and tests 25/25 claimed, no recorded run cited; acceptance 3/3: (1) Ran once; 25 passed, 0 failed, 157 assertions, including invalidates cached fingerprints when owned bytes or source objects mutate. (2) Same single run; 25/25 passed including fingerprints the same PDF and source identities only once. (3) Same single run; 25/25 passed including normalized source keys and immutable snapshot behavior. — Approved x-a247e669 S2: document-state spec 25/25 covers mutable-input invalidation, fingerprint reuse and canonical serialization.
- review-attribution: mai-code-2 from commit 39cc2a956721 names refs/heads/wip/implement/mai-code-2/x-a247e669-S2/immutable-fingerprint-inputs (39cc2a956721efd02f2e005a10b2ed7b39e1c258), opened by deepseek-v4.1-flash

### S3 — Make template archive identity, overwrite and aliases exact
- **Status**: done
- **Files**: `apps/preview/src/client/examples.ui.ts`, `apps/preview/src/client/template-gallery.registry.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/sdk-media.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "The editor suite verifies changed same-identity import requires explicit overwrite and preserves the target record ID, while unchanged and bilingual name conflicts leave storage byte-identical."
  - "The editor suite accepts unversioned legacy records and explicit v2/v3 archives, rejects unsupported format and version, and keeps all 18 built-in portable archives."
  - "The SDK/media suite verifies canonical versioned aliases, reserved names and media reference ownership."
- ledger: {"activeMs":18393,"agent":"gpt-6.2-sol","at":"2026-12-11T14:50:56.393Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-a247e669-S3/preserve-exact-template-import-identity","wallMs":18393}
- shipped-in: `0c9a26ccf5ca`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 38fcea128f9f, validate exit 0 and tests 52/52 claimed, no recorded run cited; acceptance 3/3: (1) Editor/spec suite passed 52/52 across editor and sdk-media; archive overwrite, target record ID, unchanged/bilingual name conflict and storage roundtrip tests … (2) The editor suite passed legacy archive normalization, explicit v2/v3 format, unsupported format/version rejection and 18 canonical archive checks. (3) sdk-media canonical alias, reserved name and media ownership tests passed in the same 52/52 run. — Verified exact archive identity, overwrite and alias behavior plus media ownership. The editor/media suites passed 52/52 and validate/typecheck passed.
- review-attribution: gpt-6.2-sol from commit 38fcea128f9f names refs/heads/wip/implement/gpt-6.2-sol/x-a247e669-S3/preserve-exact-template-import-identity (38fcea128f9f315560a43240232b2eea38774a71), opened by mai-code-2

### S4 — Preserve explicit version-one template archive compatibility
- **Status**: done
- **DependsOn**: [S3]
- **Files**: `apps/preview/src/client/template-gallery.registry.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: type
- **Decisions**: Accept explicit v1 as a legacy source envelope already covered by the real studio import scenario. Keep exports at the current version and preserve structural validation, unknown-header rejection and exact overwrite semantics.
- acceptance:
  - "The editor archive tests reject invalid headers and accept explicit v1, and `bun test apps/preview/tests/design.spec.ts --test-name-pattern "template/data studio" --timeout 60000` imports and deletes a real legacy archive at all three supported viewports."
- review-state: delegated
- follow-up: x-1e673817

## acceptance

- `bun test tools/scripts/capabilities/capabilities.spec.ts --bail` exits 0 and duplicate binding IDs or duplicate language IDs are rejected with the exact descriptor field.
- `bun test tools/scripts/capabilities/capabilities.spec.ts --bail` exits 0 and invalid catalogVersion, contractVersion, transport, resultKind, MIME/text mode, array shape and export metadata fail before repository scanning completes.
- `bun tools/scripts/capabilities/compile-capabilities.script.ts --check` exits 0 on every checked-in descriptor and a synthetic descriptor remains fully auto-discovered.
- `bunx tsc --noEmit` exits 0.
- `bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and mutating the same Uint8Array or source object after hashing cannot reuse a stale PDF/source fingerprint.
- `bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and identical immutable publication snapshots still reuse the supplied fingerprint without a second digest.
- `bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and canonical source serialization is locale-independent and rejects unsupported values rather than silently changing JSON meaning.
- The editor suite verifies changed same-identity import requires explicit overwrite and preserves the target record ID, while unchanged and bilingual name conflicts leave storage byte-identical.
- The editor suite accepts unversioned legacy records and explicit v2/v3 archives, rejects unsupported format and version, and keeps all 18 built-in portable archives.
- The SDK/media suite verifies canonical versioned aliases, reserved names and media reference ownership.
- The editor archive tests reject invalid headers and accept explicit v1, and `bun test apps/preview/tests/design.spec.ts --test-name-pattern "template/data studio" --timeout 60000` imports and deletes a real legacy archive at all three supported viewports.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-10T20:56:13.425Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/x-a247e669-all/external-audit-trust-boundaries"}
