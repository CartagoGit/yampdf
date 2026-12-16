---
id: x-c5250b36
title: "Preserve offline policy and template geometry in image-backed render batches"
kind: fix
status: done
type: proposal
track: core
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T23:40:44.133Z
shipped-in:
  - "df7371ef2315"
  - "06d6b9759cb8"
---

# x-c5250b36 — Preserve offline policy and template geometry in image-backed render batches

## goal

Respect a batch-wide offline request in every render and preserve declared CSS page margins when callers only set paper size.

## why

The exact alpha worker in a container without networking avoided Sass provisioning for an individual or explicitly offline child, but entered the downloader for the same document under an offline batch root. Separately, a physical PDF probe measured 11.906 mm for a template with 12 mm authored CSS, 0 mm when the API supplied only A4, and 5.027 mm for an explicit 5 mm API override. Both break functional guarantees used by real render consumers.

## non-goals

- Add a new engine, network mode, unit or CSS feature.
- Refactor the entire neutral JSON schema or authorize publication.

## slices

- global_gate: none

### S1 — Apply the offline batch restriction to each validated child
- **Status**: done
- **Files**: `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/tests/job_contract_spec.rs`
- **Gate**: none
- **Decisions**: Validate supplied root options as the schema describes. An offline root applies offline to each valid child, including a child with explicit pinned policy. A pinned or omitted root preserves a valid child policy. Keep invalid child policies rejected; validate positive root recycleEvery while preserving default behavior and root scheduling semantics.
- acceptance:
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test job_contract_spec`. Cover root offline with omitted, offline, pinned and invalid child policy, pinned default behavior, and root recycleEvery 0, text, 1 and 250."
  - "Render an SCSS batch with the verified browser, empty Sass cache and no network. Require the exact offline refusal, matching a single offline job, before any downloader can run. Run `bun run validate`."
- ledger: {"activeMs":191995,"agent":"gpt-6.2-sol","at":"2026-12-15T23:47:29.995Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c5250b36-S1/preserve-offline-policy-and-template-geometry-in","wallMs":191995}
- shipped-in: `df7371ef2315`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at df7371ef2315, validate exit 0 and tests 13/13 claimed, no recorded run cited; acceptance 2/2: (1) Exact job_contract_spec passed 13/13, covering offline inheritance, pinned/omitted child behavior, invalid policies, and recycleEvery validation. (2) Retained isolated batch evidence shows four distinct offline cases uniformly refuse with offline Sass/compiler diagnostics, matching single-job refusal; valida… — Independent Luna review of canonical S1 df7371ef2315.

### S2 — Preserve the authored margin for an explicit size without a margin override
- **Status**: done
- **Files**: `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/tests/render_margin_spec.rs`
- **Gate**: none
- **Decisions**: A size-only API option emits only a size declaration. Honor existing CSS margins and explicit zero or nonzero API margins. Check both the no-CSS default and physical measurement behavior across pages and batch jobs.
- acceptance:
  - "Run `cargo test --release --locked --manifest-path product/yampdf/core/Cargo.toml --test render_margin_spec -- --test-threads=1` with the pinned browser. Measure the 12 mm CSS template with omitted, explicit 0 mm and explicit 5 mm API margins within 0.3 mm."
  - "Verify repeat page geometry and batch behavior where this size rule is shared, and run `bun run validate`."
- ledger: {"activeMs":184689,"agent":"gpt-6.2-sol","at":"2026-12-15T23:52:10.689Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c5250b36-S2/preserve-template-page-margin","wallMs":184689}
- shipped-in: `06d6b9759cb8`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 06d6b9759cb8, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 2/2: (1) Exact release render_margin_spec passed 10/10 in optimized locked mode; 12 mm authored size measured with omitted, zero and 5 mm margins across pages within th… (2) Tests passed for repeat geometry, batch margins, CSS-derived size and no-CSS zero-margin behavior; validate passed. — Independent Luna review of canonical S2 06d6b9759cb8; physical PDF assertions and batch/repeat coverage verified.

## acceptance

- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test job_contract_spec`. Cover root offline with omitted, offline, pinned and invalid child policy, pinned default behavior, and root recycleEvery 0, text, 1 and 250.
- Render an SCSS batch with the verified browser, empty Sass cache and no network. Require the exact offline refusal, matching a single offline job, before any downloader can run. Run `bun run validate`.
- Run `cargo test --release --locked --manifest-path product/yampdf/core/Cargo.toml --test render_margin_spec -- --test-threads=1` with the pinned browser. Measure the 12 mm CSS template with omitted, explicit 0 mm and explicit 5 mm API margins within 0.3 mm.
- Verify repeat page geometry and batch behavior where this size rule is shared, and run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T23:40:49.841Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-c5250b36-all/work"}
