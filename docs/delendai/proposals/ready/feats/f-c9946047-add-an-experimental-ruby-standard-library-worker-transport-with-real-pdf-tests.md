---
id: f-c9946047
title: "Add an experimental Ruby standard-library worker transport with real PDF tests"
kind: feat
status: ready
type: proposal
track: bindings
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T12:50:55.461Z
---

# f-c9946047 — Add an experimental Ruby standard-library worker transport with real PDF tests

## goal

Provide a dependency-free Ruby worker consumer proven against the actual native worker, without publication or Preview registration.

## why

The owner requested additional SDK languages. Ruby source does not exist; its stdlib can consume the neutral framed protocol without a new service or transport.

## non-goals

- No registry publication, gem packaging, release component identity or Preview registration.
- No automatic download or unverified worker discovery; first milestone requires an explicit absolute native worker override.
- Only Linux Ruby runtime actually tested is claimed.

## slices

- global_gate: none

### S1 — Implement generated contracts and a bounded Ruby worker client
- **Status**: pending
- **Files**: `new:product/yampdf/bindings/ruby/lib/yampdf.rb`, `new:product/yampdf/bindings/ruby/lib/yampdf/client.service.rb`, `new:product/yampdf/bindings/ruby/lib/yampdf/inline-pdf-limits.constant.rb`, `new:product/yampdf/bindings/ruby/lib/yampdf/worker-environment.constant.rb`, `new:product/yampdf/bindings/ruby/tests/contract.spec.rb`, `new:product/yampdf/bindings/ruby/README.md`, `tools/scripts/bindings/inline-pdf-limits.script.ts`, `tools/scripts/bindings/worker-environment.script.ts`, `docker/toolbox/Dockerfile`
- **Gate**: e2e
- **Decisions**: Ruby stdlib binary IO with explicit executable argv and generated schema limits/environment allowlist. Linux process-group ownership, nonblocking request/output multiplexing, bounded stderr and response, monotonic deadlines and cancellation. Typed errors. Experimental render/renderBatch/repeat by count, merge bytes/files, inspect and save proven by actual worker; no implicit worker acquisition. Add pinned Debian Ruby only to the same cumulative toolbox; no host install or second image. Test artifacts and receipts remain ignored.
- acceptance:
  - "Run `bun tools/scripts/bindings/inline-pdf-limits.script.ts --check` and `bun tools/scripts/bindings/worker-environment.script.ts --check` to prove generated Ruby contracts match their neutral sources."
  - "Run `ruby product/yampdf/bindings/ruby/tests/contract.spec.rb` inside the single toolbox with an explicit actual native worker and verified pinned browser; require real render, merge, inspect, save, independent qpdf checks, cancellation/deadline and malformed frame tests with no owned child remaining."
  - "Run `bun run typecheck` and `bun run validate`; keep Ruby experimental and unpublished."

## acceptance

- Run `bun tools/scripts/bindings/inline-pdf-limits.script.ts --check` and `bun tools/scripts/bindings/worker-environment.script.ts --check` to prove generated Ruby contracts match their neutral sources.
- Run `ruby product/yampdf/bindings/ruby/tests/contract.spec.rb` inside the single toolbox with an explicit actual native worker and verified pinned browser; require real render, merge, inspect, save, independent qpdf checks, cancellation/deadline and malformed frame tests with no owned child remaining.
- Run `bun run typecheck` and `bun run validate`; keep Ruby experimental and unpublished.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.1-sol","at":"2026-12-20T12:51:09.192Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.1-sol/f-c9946047-all/ruby-stdlib-worker"}
