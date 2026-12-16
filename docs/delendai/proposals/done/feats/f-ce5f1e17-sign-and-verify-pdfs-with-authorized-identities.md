---
id: f-ce5f1e17
title: "Sign and verify PDFs with authorized identities"
kind: feat
status: done
type: proposal
track: core
date: 2026-12-10
delendai-version: 0.4.19
createdAt: 2026-12-10T23:50:32.776Z
shipped-in:
  - "74558e6b02c3c203851717fae86a130dc90c21f5"
  - "c4c4be3e25882823d03c340b2afd9be0c4b52e97"
  - "d8d5becbeb0cfee8e89a8f9a270578c5243fe987"
  - "66827c01a1d9e3761b3c6cafb2f03cefdba7c3bb"
---

# f-ce5f1e17 — Sign and verify PDFs with authorized identities

## goal

Expose incremental, interoperable PDF signatures across all bindings through one Rust signing and verification contract.

## why

Every successful merge produces a new byte sequence. Existing input signatures are bound to their original documents. The combined document needs an explicit new certification or approval and independently verifiable signer identity. PAdES supports incremental revisions and signer implementations backed by PKCS#11 or approved external services.

## non-goals

- No bundled production signing key, implicit certificate trust, or registry publication.
- No legal assurance or timestamp/revocation claim until the appropriate validation profiles are implemented and tested.

## slices

- global_gate: none

### S1 — Define a signed PDF contract and verify exact signed byte ranges
- **Status**: done
- **Files**: `new:product/yampdf/core/src/pdf/signature_service.rs`, `new:product/yampdf/core/tests/pdf_signature_spec.rs`, `docs/planning/03-api-contract.md`, `product/yampdf/core/src/pdf/mod.rs`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `new:product/yampdf/core/src/pdf/signature_cms_service.rs`, `new:product/yampdf/core/tests/fixtures/signatures/README.md`, `new:product/yampdf/core/tests/fixtures/signatures/certification.pdf`, `new:product/yampdf/core/tests/fixtures/signatures/dual-signed.pdf`, `new:product/yampdf/core/tests/fixtures/signatures/operator-root.pem`, `new:product/yampdf/core/tests/fixtures/signatures/product-root.pem`, `new:product/yampdf/core/tests/fixtures/signatures/attached-cms.der`, `new:product/yampdf/core/tests/fixtures/signatures/.gitattributes`
- **Gate**: e2e
- **Decisions**: Support documented PDF ByteRange and CMS detached signatures with explicit trust anchors. Distinguish cryptographic validity, chain trust, subject identity, document changes and DocMDP permissions. Test fixture certificates only; never use their identities outside tests. Verify independent pyHanko artifacts inside the existing toolbox for product parity.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test pdf_signature_spec` verifies the bounded signature envelope with default features."
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test pdf_signature_spec` independently verifies certification and approval fixtures, explicit trust, tamper rejection and exact revisions."
- ledger: {"activeMs":1871257,"agent":"gpt-6.2-sol","at":"2026-12-11T04:15:08.257Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-ce5f1e17-S1/verify-pdf-signatures","wallMs":4914257}
- shipped-in: `00359abb6574`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 74558e6b02c3, validate exit 0 and tests 9/11 claimed, no recorded run cited; acceptance 2/2: (1) 3 passed, 0 failed, 1 independently generated pyHanko fixture ignored (2) 6 passed, 0 failed, 1 independently generated pyHanko fixture ignored — S1 independently reviewed in G13: default signature envelope and feature-gated signed-PDF fixture/trust/revision checks both passed.
- review-attribution: gpt-6.2-sol from commit 74558e6b02c3 names refs/heads/wip/implement/gpt-6.2-sol/f-ce5f1e17-S5/sign-through-authorized-worker-aliases (74558e6b02c3c203851717fae86a130dc90c21f5), opened by mai-code-2-flash

### S2 — Append authorized certification and approval signatures to complete PDFs
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `new:product/yampdf/core/src/pdf/pdf_signer.rs`, `new:product/yampdf/core/tests/pdf_signing_spec.rs`, `product/yampdf/core/src/pdf/mod.rs`, `product/yampdf/core/src/lib.rs`, `product/yampdf/core/src/io/save_service.rs`, `product/yampdf/core/src/pdf/signature_cms_service.rs`, `product/yampdf/core/README.md`
- **Gate**: e2e
- **Decisions**: Expose an explicit operator-provided signer boundary for key custody and approved selectors. Sign finalized bytes through an incremental PDF revision and a bounded reserved CMS field. Support one certification signature with explicit permitted changes and subsequent permitted approval signatures. A configured YamPdf identity is a separate authorized signer; missing credentials produce an explicit diagnostic. Preserve old signed revisions and atomically publish after verification.
- acceptance:
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --release --locked --features pdf-signatures --test pdf_signing_spec` signs and independently checked synthetic operator and product identities, appends permitted approval, refuses unauthorized and mismatched predecessors, and preserves exact earlier signed bytes and atomic save semantics."
- shipped-in: `7f80fe16c122`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 74558e6b02c3, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 1/1: (1) pdf_signing_spec with pdf-signatures passed 4/4 tests, covering synthetic identities, approval append, unauthorized/mismatch refusal and byte/atomic semantics. — Verified native PDF signing append behavior with synthetic identities and exact signed bytes.
- review-attribution: gpt-6.2-sol from commit 74558e6b02c3 names refs/heads/wip/implement/gpt-6.2-sol/f-ce5f1e17-S5/sign-through-authorized-worker-aliases (74558e6b02c3c203851717fae86a130dc90c21f5), opened by mai-code-2

### S3 — Verify each signature and its exact revision in a finalized PDF
- **Status**: done
- **DependsOn**: [S2, S1]
- **Files**: `product/yampdf/core/src/pdf/signature_cms_service.rs`, `product/yampdf/core/tests/pdf_signature_spec.rs`
- **Gate**: e2e
- **Decisions**: Use the existing bounded ByteRange and CMS trust verification path for every signature present. Report cryptographic validity, chain trust, distinct signer identity and exact coverage separately, ordered by revision. Require caller-provided roots for trust. Keep native verification separately testable before worker and SDK exposure.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test pdf_signature_spec` exits 0 and preserves portable bounds and unsigned or malformed document classification."
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test pdf_signature_spec` exits 0 and reports exact current and earlier revision coverage, explicit caller trust and ordered signers for certificate and approval fixtures."
- shipped-in: `a50c479882ca`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at c4c4be3e2588, validate exit 0 and tests 9/10 claimed, no recorded run cited; acceptance 2/2: (1) Default pdf_signature_spec passed 3/3 executed tests; 1 independently generated pyHanko fixture remained ignored. (2) Feature-enabled pdf_signature_spec passed 6/6 executed tests; 1 independent pyHanko fixture remained ignored. — Verified default and feature-enabled PDF signature classification/revision coverage.
- review-attribution: gpt-6.2-sol from commit c4c4be3e2588 names refs/heads/wip/implement/gpt-6.2-sol/f-ce5f1e17-S4/verify-signatures-in-worker-and-sdks (c4c4be3e25882823d03c340b2afd9be0c4b52e97), opened by mai-code-2

### S4 — Expose optional signature verification through the worker and typed SDKs
- **Status**: done
- **DependsOn**: [S3, S1, S2]
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/capability-catalog.model.ts`, `apps/preview/tests/capabilities.spec.ts`, `apps/preview/tests/devtools-browser.helper.ts`, `apps/yampdf-mcp/src/catalog.service.ts`, `apps/yampdf-mcp/tests/mcp.spec.ts`, `libs/capabilities/capability-compiler.service.ts`, `libs/capabilities/capability.model.ts`, `new:product/yampdf/bindings/php/tests/signature-verification.php`, `new:product/yampdf/bindings/python/tests/test_signature_verification.py`, `new:product/yampdf/bindings/ts/test/signature-verification.test.ts`, `new:product/yampdf/core/tests/worker_signature_spec.rs`, `product/yampdf/bindings/README.md`, `product/yampdf/bindings/php/capability.json`, `product/yampdf/bindings/php/src/InlinePdfLimitsConstant.php`, `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/python/capability.json`, `product/yampdf/bindings/python/src/yampdf/__init__.py`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/src/yampdf/inline_pdf_limits_constant.py`, `product/yampdf/bindings/ts/capability.json`, `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/distribution.test.ts`, `product/yampdf/core/contract/capability.registry.json`, `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/contract/capability_registry.rs`, `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/src/pdf/signature_cms_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/tests/worker_capabilities_spec.rs`, `tools/scripts/bindings/inline-pdf-limits.script.ts`, `tools/scripts/capabilities/capabilities.spec.ts`, `tools/scripts/validate/validate.script.ts`
- **Gate**: e2e
- **Decisions**: Use the portable worker framing and advertise actual runtime feature availability. Accept bounded local path or inline bytes and only explicit caller trust roots. Reuse the native verification reports and stable errors without introducing key handling. Keep unsupported default worker behavior visible to callers and capability consumers.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_signature_spec` proves the default worker advertises the unavailable optional feature and returns a stable error."
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test worker_signature_spec` proves verification parity for file and bytes, exact signed coverage, explicit caller trust and finite request fields."
  - "`bun run test:worker` verifies shared reporting and existing worker operations through TypeScript, Python and PHP."
- ledger: {"activeMs":1784175,"agent":"gpt-6.2-sol","at":"2026-12-11T12:09:17.175Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-ce5f1e17-S4/verify-signatures-in-worker-and-sdks","wallMs":10125175}
- shipped-in: `c4c4be3e2588`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at d8d5becbeb0c, validate exit 0 and tests 92/92 claimed, no recorded run cited; acceptance 3/3: (1) Default worker_signature_spec passed 1/1 test. (2) Feature worker_signature_spec passed 4/4 tests. (3) worker parity passed: TS 57, Python 30, PHP all checks, no orphan engines. — Verified default/feature worker signature behavior and shared TS/Python/PHP reporting parity.
- review-attribution: gpt-6.2-sol from commit d8d5becbeb0c names refs/heads/wip/implement/gpt-6.2-sol/f-ce5f1e17-S6/expose-typed-pdf-signing (d8d5becbeb0cfee8e89a8f9a270578c5243fe987), opened by mai-code-2

### S5 — Route native certification and approval through configured aliases
- **Status**: done
- **DependsOn**: [S4]
- **Files**: `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/contract/capability.registry.json`, `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/bin/yampdf_worker/main.rs`, `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/src/lib.rs`, `product/yampdf/core/src/pdf/pdf_signer.rs`, `product/yampdf/core/src/pdf/signature_cms_service.rs`, `product/yampdf/core/src/transport/mod.rs`, `new:product/yampdf/core/src/transport/signer_config_service.rs`, `new:product/yampdf/core/src/transport/signer_registry_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/tests/worker_capabilities_spec.rs`, `new:product/yampdf/core/tests/worker_signing_spec.rs`
- **Gate**: e2e
- **Decisions**: Use one operator-owned configuration at feature-worker startup. Requests carry authorized aliases and PDFs. Validate approval against the exact earlier certified revision and a distinct certificate identity. Keep arbitrary commands, configuration paths and private material outside the request and all diagnostics. Expose runtime availability only when the worker is intentionally configured.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test worker_signing_spec` proves synthetic certification plus distinct approval, coverage of exact revisions, atomic output, configured authority and stable refusal without an authorized alias."
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_capabilities_spec` proves the default worker advertises feature unavailability."
- ledger: {"activeMs":38475,"agent":"gpt-6.2-sol","at":"2026-12-11T12:13:40.475Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-ce5f1e17-S5/sign-through-authorized-worker-aliases","wallMs":38475}
- shipped-in: `74558e6b02c3`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 66827c01a1d9, validate exit 0 and tests 8/9 claimed, no recorded run cited; acceptance 2/2: (1) Worker signing spec passed 5 executed tests; 1 opt-in 160k-file test was ignored in normal execution. (2) Default worker capabilities spec passed 3/3 tests. — Verified alias-based native certification/approval signing and default feature-unavailable capability advertisement.
- review-attribution: gpt-6.2-sol from commit 66827c01a1d9 names refs/heads/wip/implement/gpt-6.2-sol/f-ce5f1e17-S7/package-optional-signed-pdf-worker (66827c01a1d9e3761b3c6cafb2f03cefdba7c3bb), opened by mai-code-2

### S6 — Expose alias-based signing through the typed worker SDKs
- **Status**: done
- **DependsOn**: [S5, S4]
- **Files**: `product/yampdf/bindings/README.md`, `product/yampdf/bindings/php/capability.json`, `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/php/tests/contract.php`, `new:product/yampdf/bindings/php/tests/signature-signing.php`, `product/yampdf/bindings/python/capability.json`, `product/yampdf/bindings/python/src/yampdf/__init__.py`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/tests/test_contract.py`, `new:product/yampdf/bindings/python/tests/test_signature_signing.py`, `product/yampdf/bindings/ts/capability.json`, `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/distribution.test.ts`, `new:product/yampdf/bindings/ts/test/signature-signing.test.ts`, `tools/scripts/capabilities/capabilities.spec.ts`
- **Gate**: e2e
- **Decisions**: Use existing worker framing and stable result/diagnostic contracts in TypeScript, Python and PHP. Expose source, alias, signature kind, authorized certifier alias for approval and optional atomic destination. Keep all private material under native creator configuration. Document runtime feature availability separately from package support.
- acceptance:
  - "`bun test product/yampdf/bindings/ts/test/signature-signing.test.ts product/yampdf/bindings/ts/test/distribution.test.ts` proves typed alias-only path and bytes requests, exports and package loading."
  - "`python3 product/yampdf/bindings/python/tests/test_signature_signing.py` and `php product/yampdf/bindings/php/tests/signature-signing.php` prove invocation and diagnostic parity with synthetic fake workers."
  - "`bun test tools/scripts/capabilities/capabilities.spec.ts` proves the bindings advertise the typed export while configured availability comes from the actual core worker."
  - "`bun run typecheck` and `bun run validate` pass and existing unsigned SDK APIs behave identically."
- criterion-evidence: 3 fail tools/scripts/capabilities/capabilities.spec.ts @e16ce50
- ledger: {"activeMs":43708,"agent":"gpt-6.2-sol","at":"2026-12-11T12:15:49.708Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-ce5f1e17-S6/expose-typed-pdf-signing","wallMs":43708}
- shipped-in: `d8d5becbeb0c`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 3 fail tools/scripts/capabilities/capabilities.spec.ts @e16ce50
- review-log: approved by mai-code-2 — verified at d8d5becbeb0c, validate exit 0 and tests 16/16 claimed, no recorded run cited; acceptance 4/4: (1) TS signing/distribution suites passed 5/5 tests. (2) Python 2/2 unittest tests passed and PHP signature signing contract passed inside the toolbox. (3) Capability suite passed 8/8 tests. (4) bun run typecheck passed and bun run validate passed; existing unsigned TS contract suites and worker parity remained green. — Verified alias-only signing exports and invocation/diagnostic parity across TS, Python, PHP and capability catalog.
- review-attribution: gpt-6.2-sol from commit d8d5becbeb0c names refs/heads/wip/implement/gpt-6.2-sol/f-ce5f1e17-S6/expose-typed-pdf-signing (d8d5becbeb0cfee8e89a8f9a270578c5243fe987), opened by mai-code-2

### S7 — Build and validate a separate opt-in signing archive
- **Status**: done
- **DependsOn**: [S5, S6]
- **Files**: `docs/packaging.md`, `package.json`, `product/yampdf/core/tests/bulk_merge_benchmark_spec.rs`, `new:product/yampdf/core/tests/support/bulk_pdf_fixture_helper.rs`, `product/yampdf/core/tests/worker_signing_spec.rs`, `tools/scripts/package/build-package.script.ts`, `new:tools/scripts/package/smoke-signing.script.ts`
- **Gate**: e2e
- **Decisions**: Keep the default slim bundle signerless. Assemble the existing checked slim staging tree with a separately built feature-enabled worker into a distinctly named signing archive and regenerate its checksum manifest. Include no key or certificate configuration. Runtime capability reports actual configured availability. Document local startup configuration and scope the test to synthetic authority and offline operation.
- acceptance:
  - "`bun run package:signing` builds standard and separate feature-enabled slim archives with verified isolated checksums."
  - "`bun run smoke:signing` uses installed archives outside the checkout and proves no config is embedded, the ordinary package remains signerless, and the optional package can verify certification and approval only after loading a synthetic local configuration."
  - "With YAMPDF_SIGNING_TEST_WORKER pointing to the extracted optional worker, `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test worker_signing_spec extracted_signing_archive_worker_handles_160000_regular_pdfs -- --ignored --exact --nocapture` runs the explicit large-file proof of ordered page boxes, exact signed byte prefixes, two distinct trusted synthetic signatures and independent qpdf validity and count. Normal tests leave this profile ignored."
- ledger: {"activeMs":62019,"agent":"gpt-6.2-sol","at":"2026-12-11T12:20:17.019Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-ce5f1e17-S7/package-optional-signed-pdf-worker","wallMs":62019}
- shipped-in: `54e0f9eee14a`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 66827c01a1d9, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) package:signing built standard slim and slim-signing tar.gz archives; signing archive checksum and package build completed. (2) smoke:signing passed and printed Optional signing archive smoke passed with synthetic authorities. (3) The ignored exact test passed 1/1 in 378.73s with 160000 inputs, 69058059 merged bytes, 69091577 certified bytes, 69124708 approved bytes, qpdf/count checks an… — Verified standard/signing archive builds, external signing smoke and the opt-in 160k-PDF worker proof.
- review-attribution: gpt-6.2-sol from commit 66827c01a1d9 names refs/heads/wip/implement/gpt-6.2-sol/f-ce5f1e17-S7/package-optional-signed-pdf-worker (66827c01a1d9e3761b3c6cafb2f03cefdba7c3bb), opened by mai-code-2

### S8 — Release provisional PDF objects before validating a signed revision
- **Status**: done
- **DependsOn**: [S2, S5]
- **Files**: `product/yampdf/core/src/pdf/pdf_signer.rs`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: Retain only the vetted signature object offset from the provisional document. Preserve final decoding, byte ranges, explicit trust anchors, signer fingerprints and predecessor bytes. Compare cumulative process high-water marks using the existing identical 160000-file signing fixture and two distinct synthetic authorities.
- acceptance:
  - "The focused optional signing and worker tests pass for certification, distinct approval and trusted verification."
  - "The exact 160000-file profile preserves all page geometry, signature trust, byte prefixes and independent qpdf validity and records the worker memory high-water mark with the same input/output sizes."
- review-state: delegated
- follow-up: f-c965bed3

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test pdf_signature_spec` verifies the bounded signature envelope with default features.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test pdf_signature_spec` independently verifies certification and approval fixtures, explicit trust, tamper rejection and exact revisions.
- `cargo test --manifest-path product/yampdf/core/Cargo.toml --release --locked --features pdf-signatures --test pdf_signing_spec` signs and independently checked synthetic operator and product identities, appends permitted approval, refuses unauthorized and mismatched predecessors, and preserves exact earlier signed bytes and atomic save semantics.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test pdf_signature_spec` exits 0 and preserves portable bounds and unsigned or malformed document classification.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test pdf_signature_spec` exits 0 and reports exact current and earlier revision coverage, explicit caller trust and ordered signers for certificate and approval fixtures.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_signature_spec` proves the default worker advertises the unavailable optional feature and returns a stable error.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test worker_signature_spec` proves verification parity for file and bytes, exact signed coverage, explicit caller trust and finite request fields.
- `bun run test:worker` verifies shared reporting and existing worker operations through TypeScript, Python and PHP.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test worker_signing_spec` proves synthetic certification plus distinct approval, coverage of exact revisions, atomic output, configured authority and stable refusal without an authorized alias.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_capabilities_spec` proves the default worker advertises feature unavailability.
- `bun test product/yampdf/bindings/ts/test/signature-signing.test.ts product/yampdf/bindings/ts/test/distribution.test.ts` proves typed alias-only path and bytes requests, exports and package loading.
- `python3 product/yampdf/bindings/python/tests/test_signature_signing.py` and `php product/yampdf/bindings/php/tests/signature-signing.php` prove invocation and diagnostic parity with synthetic fake workers.
- `bun test tools/scripts/capabilities/capabilities.spec.ts` proves the bindings advertise the typed export while configured availability comes from the actual core worker.
- `bun run typecheck` and `bun run validate` pass and existing unsigned SDK APIs behave identically.
- `bun run package:signing` builds standard and separate feature-enabled slim archives with verified isolated checksums.
- `bun run smoke:signing` uses installed archives outside the checkout and proves no config is embedded, the ordinary package remains signerless, and the optional package can verify certification and approval only after loading a synthetic local configuration.
- With YAMPDF_SIGNING_TEST_WORKER pointing to the extracted optional worker, `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test worker_signing_spec extracted_signing_archive_worker_handles_160000_regular_pdfs -- --ignored --exact --nocapture` runs the explicit large-file proof of ordered page boxes, exact signed byte prefixes, two distinct trusted synthetic signatures and independent qpdf validity and count. Normal tests leave this profile ignored.
- The focused optional signing and worker tests pass for certification, distinct approval and trusted verification.
- The exact 160000-file profile preserves all page geometry, signature trust, byte prefixes and independent qpdf validity and records the worker memory high-water mark with the same input/output sizes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-10T23:50:36.256Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-ce5f1e17-all/pdf-signing-identities"}
