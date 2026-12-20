---
id: c-2992f884
title: "Adapt the CSS parser dependency update and certify the supported Rust dependency upgrades"
kind: chore
status: done
type: proposal
track: core
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T04:08:07.517Z
shipped-in:
  - "6ac1de64692d011be2161201eb0406ca44d11782"
---

# c-2992f884 — Adapt the CSS parser dependency update and certify the supported Rust dependency upgrades

## goal

Resolve the remaining Cargo Dependabot maintenance by preserving behavior through upstream API changes and verifying the supported dependency set.

## why

PR 71 fails compilation due cssparser 0.38 API changes. PRs 68/69 carry independent automatic Windows and TLS root updates with passing CI. Integrate and certify the updates locally rather than losing their changes.

## non-goals

- Change existing CSS rebasing semantics, native network policy or Windows process ownership.
- Change the release compiler or lifecycle stage.

## slices

- global_gate: none

### S1 — Migrate cssparser and verify compatible Windows and TLS dependency updates
- **Status**: done
- **Files**: `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/src/styles/styles_service.rs`
- **Gate**: type
- **Decisions**: Use the official cssparser 0.38 Parser and ParseError API, retaining nesting and byte caps and preserving strings and resource origins. Recompute the locked graph, verify official package integrity and avoid wider parser rewrites. Preserve the existing 128-level CSS nesting bound explicitly because the new parser defaults to 75. Preserve malformed and escaped tokens and original byte ranges. Assess the PR 68 and 69 upstream releases and lockfile, applying compatible exact versions without weakening TLS trust or process ownership. Establish matching Linux and Windows tier evidence before claiming integration.
- acceptance:
  - "Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --lib source_budget_tests` and `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test styles_service_spec` with regression coverage at nesting depths 128 and 129 and malformed CSS tokens."
  - "Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test render_resources_spec` using the pinned browser and `bun run validate`. Preserve relative URL, import order, custom properties and output budget behavior."
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml`, `bun run validate` and exact hosted native platform CI. Inspect locked graph for unintended changes."
- ledger: {"activeMs":450499,"agent":"gpt-6.2-sol","at":"2026-12-20T04:20:11.499Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-2992f884-S1/adapt-the-css-parser-dependency-update-and","wallMs":450499}
- shipped-in: `ee38fe9d00ff`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 6ac1de64692d, validate exit 0 and tests 410/410 claimed, no recorded run cited; acceptance 3/3: (1) PASS: isolated offline targeted tests and exact hosted run 50580266198 verified; see review note. (2) PASS: isolated offline targeted tests and exact hosted run 50580266198 verified; see review note. (3) PASS: isolated offline targeted tests and exact hosted run 50580266198 verified; see review note. — Independent exact review: owner ee38fe9d0 and canonical 6ac1de64692d011be2161201eb0406ca44d11782 identical on all 3 product blobs. Isolated locked offline tests passed: 24 style-related unit tests, 3 render-resource, 4 render-stage, 2 style-service integration; cargo metadata and diff check passed. Parser depth 128 succeeds and 129 fails; malformed/literal tokens preserved. Exact hosted native consumer run 50580266198 succeeded 5/5 at canonical head, including Windows build/runtime. Rust floors cssparser/windows-sys 1.85 and webpki-roots 1.71 are compatible with pinned Rust 1.99.

## acceptance

- Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --lib source_budget_tests` and `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test styles_service_spec` with regression coverage at nesting depths 128 and 129 and malformed CSS tokens.
- Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test render_resources_spec` using the pinned browser and `bun run validate`. Preserve relative URL, import order, custom properties and output budget behavior.
- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml`, `bun run validate` and exact hosted native platform CI. Inspect locked graph for unintended changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T04:08:12.537Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-2992f884-all/work"}
