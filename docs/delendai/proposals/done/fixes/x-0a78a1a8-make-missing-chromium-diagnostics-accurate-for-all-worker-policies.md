---
id: x-0a78a1a8
title: "Make missing Chromium diagnostics accurate for all worker policies"
kind: fix
status: done
type: proposal
track: core
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T04:54:11.544Z
shipped-in:
  - "07f4fef0f4d612d3f6de6dbc6957799d8f67a39f"
---

# x-0a78a1a8 — Make missing Chromium diagnostics accurate for all worker policies

## goal

Keep Chromium setup failures actionable for offline and pinned requests without labeling them with an unrelated policy.

## why

The audited v0.33.0 worker reproduces the same policy=pinned result for both enginePolicy=offline and enginePolicy=pinned. The resolver only uses its string parameter in two messages even when a batch can contain different valid per-document policies.

## non-goals

- Change browser resolution order, approval requirements, provisioning, or offline behavior.
- Remove or change the signature of the existing Rust ensure_engine helper.

## slices

- global_gate: none

### S1 — Use actionable diagnostics describing the failed lookup, with verified-context preserved
- **Status**: done
- **Files**: `product/yampdf/core/src/engine/engine_service.rs`, `product/yampdf/core/tests/worker_engine_trust_spec.rs`
- **Gate**: type
- **Decisions**: Remove the policy label from the missing or unverified Chromium message because no policy is used in the lookup. Preserve the stable code, exact explicit override guidance, managed verification failure and documentation link. Keep the existing API parameter for compatibility. Use scratch cache and a copied worker fixture so the test cannot find the user's managed installation or unpackaged local assets.
- acceptance:
  - "Run `cargo test --manifest-path product/yampdf/core/Cargo.toml --test worker_engine_trust_spec`. Require ENGINE_UNAVAILABLE for pinned and offline in an isolated missing-engine environment, the same actionable guidance and no misleading policy label. Existing invalid override, managed trust and merge-without-engine behavior stays covered."
  - "Run `bun run validate` and confirm no engine installation or network permission changes in the patch."
- ledger: {"activeMs":76313,"agent":"gpt-6.2-sol","at":"2026-12-16T04:59:45.313Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-0a78a1a8-S1/make-missing-chromium-diagnostics-accurate-for","wallMs":76313}
- shipped-in: `8632ac438bae`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 07f4fef0f4d6, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 2/2: (1) Independent offline locked run passed all 8 worker_engine_trust_spec tests; missing-Chromium diagnostic, trust, override, bounded verifier, descendant and merg… (2) validate PASS; patch is limited to engine diagnostic/test files and makes no installation or network-permission changes. — Genuine independent Luna review of exact canonical delivery 07f4fef0f4d612d3f6de6dbc6957799d8f67a39f. Offline locked Rust suite 8/8 and validate PASS; no production or registry action.

## acceptance

- Run `cargo test --manifest-path product/yampdf/core/Cargo.toml --test worker_engine_trust_spec`. Require ENGINE_UNAVAILABLE for pinned and offline in an isolated missing-engine environment, the same actionable guidance and no misleading policy label. Existing invalid override, managed trust and merge-without-engine behavior stays covered.
- Run `bun run validate` and confirm no engine installation or network permission changes in the patch.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T04:54:18.755Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-0a78a1a8-all/work"}
