---
id: f-55def1c4
title: "Reduce peak memory in the file-backed signing pipeline"
kind: feat
status: review
type: proposal
track: pdf
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T18:04:32.219Z
---

# f-55def1c4 — Reduce peak memory in the file-backed signing pipeline

## goal

Reduce the per-process memory required to certify, approve, and verify the largest supported editable file merge while keeping the signing and verification contracts intact.

## why

The controlled 200,000-page editable merge produced a 207,023,425-byte source. The optional worker used about 5.2 GiB peak RSS for approval and 4.5 GiB for verification, even though its separate file merge used 96,052 KiB. Preview and SDK consumers can supply larger PDFs than many small containers can sign or verify. The existing worker profiling test measures these stages separately so this can be investigated against a real fixture.

## non-goals

- Changing signing limits, permitted fields, trust policy, authorized identities, ByteRange validation, or outputs on rejected requests.
- Publishing the optional worker or obtaining production signer credentials.

## slices

- global_gate: none

### S1 — Locate and reduce redundant allocations in large signing and verification
- **Status**: review
- **DependsOn**: [f-37811ddc S1]
- **Files**: `product/yampdf/core/src/pdf/pdf_signer.rs`, `product/yampdf/core/src/pdf/signature_service.rs`, `product/yampdf/core/src/pdf/signature_cms_service.rs`, `product/yampdf/core/tests/worker_signing_spec.rs`, `docs/quality.md`
- **Gate**: none
- **Decisions**: Reuse profile_signing_retained_editable_merge. Keep public byte and file entrypoints and the external signer callback contract. Attribute the largest live allocations before changing a path. Run matching baseline and candidate measurements in fresh isolated Linux processes against the same SHA-256 verified file. Change only a path with a measured memory cost. The first candidate is to retain only validated byte-range offsets and bounded CMS envelopes, then drop the parsed document before detached CMS verification allocates its input. Keep the existing public borrowed signature representation and structural validation. Measure before broadening the change.
- acceptance:
  - "Run `cargo test --release --locked --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test worker_signing_spec profile_signing_retained_editable_merge -- --exact --ignored --nocapture` for baseline and candidate. Compare per-phase peak RSS and time on the same verified 200,000-page source, retaining both raw profiles and worker digests."
  - "The candidate reduces peak memory in at least one affected phase without regressions in the other phases, and preserves both predecessor byte prefixes, page count, editable fields, links, appearances, trust and ByteRange outcomes. Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test worker_signing_spec`."
  - "Document the reproducible before-and-after evidence and run `bun run validate`."
- ledger: {"activeMs":131934,"agent":"gpt-6-luna","at":"2026-12-15T18:23:49.934Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-55def1c4-S1/release-pdf-before-cms-verification","wallMs":131934}
- shipped-in: `a0d06cda5723`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- Run `cargo test --release --locked --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test worker_signing_spec profile_signing_retained_editable_merge -- --exact --ignored --nocapture` for baseline and candidate. Compare per-phase peak RSS and time on the same verified 200,000-page source, retaining both raw profiles and worker digests.
- The candidate reduces peak memory in at least one affected phase without regressions in the other phases, and preserves both predecessor byte prefixes, page count, editable fields, links, appearances, trust and ByteRange outcomes. Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test worker_signing_spec`.
- Document the reproducible before-and-after evidence and run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T18:04:40.289Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-55def1c4-all-G2/work"}
