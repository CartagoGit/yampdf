---
id: x-7e5332bc
title: "A render does not reach the network unless the job authorizes it"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-08
delendai-version: 0.4.13
createdAt: 2026-12-08T15:50:15.742Z
last-transition-id: a3eb0147-4857-4c59-9023-a1bd4faff848
last-correlation-id: a3eb0147-4857-4c59-9023-a1bd4faff848
last-transition-from: in-progress
last-transition-at: 2026-12-09T08:57:14.701Z
---

# x-7e5332bc — A render does not reach the network unless the job authorizes it

## goal

Rendering a document never sends a request to the network unless the job says so. The network is disabled by default, exactly as the project's own threat model already requires, and the job can authorize it explicitly.

## why

The project's own threat model (docs/planning/05-runtime-security.md) says, in the contract's own words: 'By default: document JS and network disabled unless authorized; local resources limited to explicit roots; validate URLs/redirects, SSRF, private DNS/IP/cloud metadata and file://; prevent exfiltration via CSS, images and fonts.' It also says 'Even trusted content can reference unexpected URLs.' The JS half of that sentence IS implemented: render_service.rs sends Emulation.setScriptExecutionDisabled when the job does not ask for JS. The NETWORK half is NOT implemented anywhere: there is no Network.enable and no Network.setBlockedURLs in the whole core, and wait_for_network only decides whether the renderer waits for the network to settle before printing the PDF — it never says whether the network may be reached at all. Reproduced from this repository, against a real render: an HTML document carrying an external img src made the engine FETCH that URL. Measured against a local HTTP server that counts requests: a render of img src=http://127.0.0.1:PORT/beacon.png left the server with 1 request (the PDF itself was produced correctly: 6182 bytes, %PDF-). So rendering untrusted HTML makes the user's machine contact an address the document chose: an exfiltration channel and an SSRF primitive. The threat model already forbids it; the code does not do it. The fix mirrors the option that already exists for JavaScript: a 'network' job field, false by default, that authorizes the network. When it is false the renderer blocks the network schemes through the DevTools protocol, so a reference to an external URL fails to load instead of being fetched. The local schemes keep working: the document itself is navigated to as a file, and a data: resource is part of the document rather than of the network.

## non-goals

- No change to what a render produces: the same PDF, byte for byte, for the same input
- No change to the JavaScript option and no change to how the network WAIT works: waitForNetwork keeps meaning wait for the network to settle, and it is now only meaningful when the network is authorized
- No file:// restriction: limiting local resources to explicit roots is a separate hardening, and the threat model asks for it as such
- No OS-level sandbox or process isolation: the threat model says not to rely on CDP interception alone, and that isolation is its own work
- No registry publication (owner-gated)

## slices

- global_gate: none

### S1 — The renderer blocks the network unless the job authorizes it
- **Status**: review
- **Files**: `core/src/contract/job_contract.rs`, `core/src/render/render_service.rs`, `core/contract/job.schema.json`, `new:core/tests/render_network_spec.rs`, `core/tests/render_stage_structural_spec.rs`, `core/tests/render_stage_spec.rs`, `core/tests/render_wait_spec.rs`, `core/tests/engine_orphan_spec.rs`
- **Gate**: type
- **Decisions**: The option mirrors the one that already exists for JavaScript, so the contract reads the same way: a 'network' job field, false by default, that authorizes the network. When it is false the renderer enables the DevTools Network domain and blocks the network schemes — http, https, ws, wss and ftp — so a reference to an external URL fails to LOAD instead of being fetched. The local schemes are deliberately NOT blocked: the document itself is written to disk and navigated to as a file, and a data: resource is part of the document rather than of the network; blocking them would break every render. The blocking is applied to the session BEFORE the navigation, so the very first request cannot escape. The schema declares the field, the job contract validates its type and reads it, and the renderer applies it — one field, one meaning, the same path js already takes.
- acceptance:
  - "`cd core && cargo test --release --test render_network_spec -- --test-threads=1` exits 0 and the spec proves NO request leaves the machine: the test starts a local TCP listener, renders HTML that references it, and the listener accepts NO connection — the negative proof: the blocking is removed, the test fails with the connection counted, and restoring it makes the test pass again"
  - "`cd core && cargo test --release --test render_network_spec -- --test-threads=1` exits 0 and the spec proves a job that AUTHORIZES the network still reaches it, so the option is a real switch and not a blanket refusal"
  - "`cd core && cargo test --release --test render_network_spec -- --test-threads=1` exits 0 and the spec proves the render still PRODUCES a PDF with the network disabled — the blocking must not break the document"
  - "`bun run validate` exits 0"
- ledger: {"activeMs":830771,"agent":"minimax-m3.1-flash","at":"2026-12-08T16:35:20.771Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/minimax-m3.1-flash/x-7e5332bc-S1/renderer-blocks-network","wallMs":1885771}
- shipped-in: `4111b6893010`
- review-state: in_review
- review-implementer: claude-haiku-4.5

### S2 — The contract states that the network is off by default, and the gate proves the schema and the code agree
- **Status**: review
- **Files**: `docs/planning/05-runtime-security.md`, `tools/scripts/validate/validate.script.ts`
- **Gate**: type
- **Decisions**: The threat model already says the network is disabled by default; what was missing was the implementation, so the document is updated to name the option that now carries it — 'network', false by default — and to say plainly that the threat model's promise is met by the renderer rather than only by the process isolation that is still to come. The gate then compares the schema and the code: the 'network' field must be declared in the neutral schema AND read by the job contract AND applied by the renderer. A rule that is only written down decays, and the field is the kind of thing that is added to one layer and forgotten in another.
- acceptance:
  - "`grep -n 'network' docs/planning/05-runtime-security.md` shows the threat model naming the option that disables the network by default and how a job authorizes it"
  - "`bun run validate` exits 0 and the gate reports that the network option is declared in the schema, read by the contract and applied by the renderer"
  - "`bun run validate` exits 1 when the renderer stops applying the option, and the failure names the layer that dropped it (the negative proof: the application is removed, the gate fails naming it, and it is restored and the gate passes again)"
  - "`bun x tsc --noEmit` exits 0 (the whole project typechecks)"
- review-state: in_review
- review-implementer: minimax-m3.1-flash
- shipped-in: `8359817f4d61`

### S3 — Every public TypeScript job shape exposes the network authorization field
- **Status**: review
- **Files**: `bindings/ts/src/index.ts`, `bindings/ts/src/native.client.ts`, `apps/preview/src/client/projection-adapter.ui.ts`, `apps/preview/src/client/sdk-source.registry.ts`, `new:bindings/ts/test/network-contract.spec.ts`
- **Gate**: type
- **Decisions**: The neutral contract field is public in every TypeScript shape that can carry a render job: render/renderBatch/repeat, native transport, preview projection documents and generated Summary jobs. The bindings stay forwarding-only and do not reinterpret the boolean. Python and PHP already accept the neutral object/array and preserve unknown declared fields, so they require conformance proof rather than an invented typed wrapper.
- acceptance:
  - "`bun test bindings/ts/test/network-contract.spec.ts` exits 0 and proves TypeScript accepts and forwards network:false and network:true through render, renderBatch, repeat and the native job shape."
  - "`bun test bindings/ts/test/network-contract.spec.ts` exits 0 and proves the preview projection and generated neutral-job types include the field without adding a default that changes caller intent."
  - "`bun x tsc --noEmit` exits 0 for all public and preview TypeScript consumers."
  - "`bun run validate` exits 0."
- review-state: in_review
- review-implementer: claude-haiku-4.5
- shipped-in: `7c2edf2c364f`

## acceptance

- `cd core && cargo test --release --test render_network_spec -- --test-threads=1` exits 0 and the spec proves NO request leaves the machine: the test starts a local TCP listener, renders HTML that references it, and the listener accepts NO connection — the negative proof: the blocking is removed, the test fails with the connection counted, and restoring it makes the test pass again
- `cd core && cargo test --release --test render_network_spec -- --test-threads=1` exits 0 and the spec proves a job that AUTHORIZES the network still reaches it, so the option is a real switch and not a blanket refusal
- `cd core && cargo test --release --test render_network_spec -- --test-threads=1` exits 0 and the spec proves the render still PRODUCES a PDF with the network disabled — the blocking must not break the document
- `bun run validate` exits 0
- `grep -n 'network' docs/planning/05-runtime-security.md` shows the threat model naming the option that disables the network by default and how a job authorizes it
- `bun run validate` exits 0 and the gate reports that the network option is declared in the schema, read by the contract and applied by the renderer
- `bun run validate` exits 1 when the renderer stops applying the option, and the failure names the layer that dropped it (the negative proof: the application is removed, the gate fails naming it, and it is restored and the gate passes again)
- `bun x tsc --noEmit` exits 0 (the whole project typechecks)
- `bun test bindings/ts/test/network-contract.spec.ts` exits 0 and proves TypeScript accepts and forwards network:false and network:true through render, renderBatch, repeat and the native job shape.
- `bun test bindings/ts/test/network-contract.spec.ts` exits 0 and proves the preview projection and generated neutral-job types include the field without adding a default that changes caller intent.
- `bun x tsc --noEmit` exits 0 for all public and preview TypeScript consumers.
- `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"minimax-m3.1-flash","at":"2026-12-08T15:50:22.349Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"phase":"create","unit":"wip/create/minimax-m3.1-flash/x-7e5332bc-all/render-network-off-by-default"}
