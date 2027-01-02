---
id: x-b80a4dd1
title: "Decode requested PDF and JSON evidence together in Ruby"
kind: fix
status: review
type: proposal
track: bindings
date: 2027-01-02
delendai-version: 0.6.3
createdAt: 2027-01-02T04:00:00.838Z
---

# x-b80a4dd1 — Decode requested PDF and JSON evidence together in Ruby

## goal

Let Ruby neutral jobs request a PDF plus inspection or image evidence without accepting unsolicited trailing frames.

## why

A clean installation of the public Ruby gem with the release-profile worker returned IO_ERROR for valid merge inputsBase64 with includeInspection and render with includeImageEvidence. The Rust worker emits a PDF and a JSON frame in these cases.

## non-goals

- Preserve normal single-result types, wire protocol and release state.

## slices

- global_gate: none

### S1 — Match mixed frame sequences to explicit evidence requests
- **Status**: review
- **DependsOn**: [x-baf45912]
- **Files**: `product/yampdf/bindings/ruby/lib/yampdf/worker_service.rb`, `product/yampdf/bindings/ruby/test/worker_frames_spec.rb`, `product/yampdf/bindings/ruby/lib/yampdf/client_service.rb`, `product/yampdf/bindings/ruby/test/client_spec.rb`
- **Gate**: type
- **Decisions**: Reuse the split decoder. Accept PDF then JSON only on requested evidence routes, retain single-frame responses elsewhere and propagate native diagnostics. The generic execute API returns an ordered pair. PDF-only helpers reject the opt-in before launching the worker, consistent with PHP, Python, TypeScript and .NET.
- acceptance:
  - "Run `ruby -I product/yampdf/bindings/ruby/lib product/yampdf/bindings/ruby/test/worker_frames_spec.rb` in the offline toolbox. Exercise mixed replies, wrong ordering, missing or surplus frames, and typed errors."
  - "Run `bun run validate` and verify real merge inspection and image evidence with the explicit release worker and pinned browser in the offline toolbox."
- shipped-in: `59b22f2be300`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `ruby -I product/yampdf/bindings/ruby/lib product/yampdf/bindings/ruby/test/worker_frames_spec.rb` in the offline toolbox. Exercise mixed replies, wrong ordering, missing or surplus frames, and typed errors.
- Run `bun run validate` and verify real merge inspection and image evidence with the explicit release worker and pinned browser in the offline toolbox.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":840000,"agent":"gpt-6.3-astra","at":"2027-01-02T04:00:05.799Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-b80a4dd1-all/ruby-mixed","wallMs":840000}
