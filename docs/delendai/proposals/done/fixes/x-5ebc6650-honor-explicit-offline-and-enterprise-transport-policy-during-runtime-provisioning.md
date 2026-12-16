---
id: x-5ebc6650
title: "Honor explicit offline and enterprise transport policy during runtime provisioning"
kind: fix
status: done
type: proposal
track: security
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T11:09:01.674Z
shipped-in:
  - "9be0723c16a4"
  - "958e69fb6b44"
---

# x-5ebc6650 — Honor explicit offline and enterprise transport policy during runtime provisioning

## goal

Give supported SDKs and native runtime installers the same offline behavior and let verified native downloads use explicitly configured enterprise proxy and trust settings.

## why

The TypeScript worker resolver treats only 1 as offline while the native Sass path also recognizes true and yes. Native engine and Sass downloads share a ureq builder with bundled roots and no configured proxy. The settings permitted in child environments do not by themselves establish network behavior. ureq 2.12.1 documents proxy and trusted-root configuration at https://docs.rs/crate/ureq/2.12.1.

## non-goals

- Change renderer network permission, browser sandbox settings, or default certificate verification.
- Download without a pinned artifact identity or reveal proxy or credential values in diagnostic output.
- Treat a runtime cache hit as evidence of actual proxy or trust participation.

## slices

- global_gate: none

### S1 — Normalize offline mode at every provisioning boundary
- **Status**: done
- **Files**: `product/yampdf/core/src/engine/engine_manager_service.rs`, `product/yampdf/bindings/ts/src/client.service.ts`, `product/yampdf/bindings/ts/src/worker-provision.script.ts`, `product/yampdf/core/src/styles/styles_service.rs`, `product/yampdf/bindings/ts/test/distribution.test.ts`, `product/yampdf/bindings/ts/README.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test product/yampdf/bindings/ts --bail` proves that every documented offline value yields a cache hit or a bounded offline miss before network traffic in synchronous and asynchronous worker provisioners."
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml offline` proves the same cases for native runtime provisioners, with the established default when the setting is absent."
- ledger: {"activeMs":92051,"agent":"gpt-5.6-luna","at":"2026-12-14T11:15:15.051Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-5ebc6650-S1/honor-explicit-offline-and-enterprise-transport","wallMs":92051}
- shipped-in: `958e69fb6b44`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 958e69fb6b44, validate exit 0 and tests 69/69 claimed, no recorded run cited; acceptance 2/2: (1) Ran the exact command in G58:67 pass /0 fail, exit0 (370 expect() calls across10 files) — the TS binding suite including the worker-provision tests for synchro… (2) Ran the exact command: exit0 with2 passed /0 failed (102 filtered out in the lib target, remaining targets zero-match as expected) — the native offline provisi… — Candidate958e69fb6b44 verified ancestor of G58 HEAD. Gate e2e satisfied by69/69 green across the two declared commands. Engine/worker already present in-unit from the previous claim. Stale criterion-evidence none in payload.

### S2 — Apply scoped proxy and additional trust to verified runtime downloads
- **Status**: done
- **Files**: `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/src/io/verified_download_service.rs`, `product/yampdf/core/tests/fixtures/download/ca.pem`, `product/yampdf/core/tests/fixtures/download/wrong-ca.pem`, `product/yampdf/core/tests/fixtures/download/server.pem`, `product/yampdf/core/tests/fixtures/download/server-key.pem`, `docs/planning/05-runtime-security.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml verified_download` uses owned, local TLS and proxy fixtures to prove explicit proxy usage, bypass matching, additional root acceptance, wrong-root rejection and digest mismatch rejection."
  - "`bun run validate` confirms repository contracts, and the fixture demonstrates that unavailable configuration fails with a redacted diagnostic and leaves no unverified artifact active."
- ledger: {"activeMs":140861,"agent":"gpt-6-luna","at":"2026-12-14T12:01:49.861Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-5ebc6650-S2/verified-download-proxy-trust","wallMs":1757861}
- shipped-in: `9be0723c16a4`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 9be0723c16a4, validate exit 0 and tests 12/12 claimed, no recorded run cited; acceptance 2/2: (1) cargo test ... verified_download passed 12 synthetic local TLS/proxy tests, covering explicit proxy, NO_PROXY/bypass and redirect recheck, additional file/dire… (2) bun run validate passed 0; unavailable trust and invalid/unreachable proxy tests passed redacted diagnostics and no destination artifact — Approved mai-code-2-flash S2 evidence only; scoped origin/develop merge 10db2f8003003282538ce6450563cb4940d7ae14 and implementation 9be0723c16a432f3bb94927804f8ef07b9dd0b04; S1 was not adjudicated.

## acceptance

- `bun test product/yampdf/bindings/ts --bail` proves that every documented offline value yields a cache hit or a bounded offline miss before network traffic in synchronous and asynchronous worker provisioners.
- `cargo test --manifest-path product/yampdf/core/Cargo.toml offline` proves the same cases for native runtime provisioners, with the established default when the setting is absent.
- `cargo test --manifest-path product/yampdf/core/Cargo.toml verified_download` uses owned, local TLS and proxy fixtures to prove explicit proxy usage, bypass matching, additional root acceptance, wrong-root rejection and digest mismatch rejection.
- `bun run validate` confirms repository contracts, and the fixture demonstrates that unavailable configuration fails with a redacted diagnostic and leaves no unverified artifact active.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T11:09:08.489Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-5ebc6650-all-G2/work"}
