---
id: x-62eec4a3
title: "Keep supervised synchronous PDF calls working on three-stream Deno Linux processes"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T18:05:07.772Z
---

# x-62eec4a3 — Keep supervised synchronous PDF calls working on three-stream Deno Linux processes

## goal

Preserve a separate authenticated-by-ownership supervisor status channel when the JS runtime returns only the standard streams. Keep deadlines, process group cleanup, neutral frames and existing Node behavior.

## why

A public npm 0.19.0 consumer on Linux x64 glibc with Deno 2.9.10 provisioned the certified worker but synchronous render failed with invalid native supervisor status. The same worker and request returned an output[3] status under Node 22.24.0 and three entries under Deno. This is a prerequisite for f-536afda6 S3.

## non-goals

- No Deno support claim or distribution change, new public SDK operation, change to Node's fd 3 protocol, broader permission grant, shell wrapper, direct worker fallback after an ambiguous failure, manual bump or publication.

## slices

- global_gate: none

### S1 — Separate supervisor status from native worker data and verify the three-stream SDK transport
- **Status**: review
- **Files**: `product/yampdf/core/src/io/worker_supervisor_service.rs`, `product/yampdf/core/tests/worker_contract_spec.rs`, `product/yampdf/bindings/ts/src/client.service.ts`, `new:product/yampdf/bindings/ts/test/deno-supervisor.spec.ts`
- **Gate**: type
- **Decisions**: Keep one native owner with a dedicated explicit mode for Deno. Reuse status mapping and process deadline enforcement, isolate the child's stderr from control data and keep arbitrary stdout frames byte-exact. Require a compatible protocol for managed workers, preserve the pre-existing custom-worker contract, and never retry a started job. Check the real public package baseline and compare with a locally staged candidate via the shared toolbox without credentials. Let the Release Engine decide subsequent versions.
- acceptance:
  - "Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec supervisor` and exercise isolated status, timeout and normal Node behavior."
  - "Run `bun test product/yampdf/bindings/ts/test/deno-supervisor.spec.ts product/yampdf/bindings/ts/test/errors.spec.ts --bail` and run the opt-in proof in the one toolbox on Linux x64. Exercise actual Deno and Node calls including a failed worker, no fabricated success or repeat, and real PDF merge/inspection. Run `bun run typecheck` and `bun run validate`."
- shipped-in: `cdf0057f3f62`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec supervisor` and exercise isolated status, timeout and normal Node behavior.
- Run `bun test product/yampdf/bindings/ts/test/deno-supervisor.spec.ts product/yampdf/bindings/ts/test/errors.spec.ts --bail` and run the opt-in proof in the one toolbox on Linux x64. Exercise actual Deno and Node calls including a failed worker, no fabricated success or repeat, and real PDF merge/inspection. Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":467525,"agent":"gpt-6.3-astra","at":"2026-12-29T18:05:16.775Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-62eec4a3-all/deno-supervisor","wallMs":15589225}
