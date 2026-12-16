---
id: x-7e5332bc
title: "A render does not reach the network unless the job authorizes it"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-08
delendai-version: 0.4.13
createdAt: 2026-12-08T15:50:15.742Z
shipped-in:
  - "4111b6893010"
  - "8359817f4d61"
  - "7c2edf2c364f"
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
- **Status**: done
- **Files**: `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/contract/job.schema.json`, `new:product/yampdf/core/tests/render_network_spec.rs`, `product/yampdf/core/tests/render_stage_structural_spec.rs`, `product/yampdf/core/tests/render_stage_spec.rs`, `product/yampdf/core/tests/render_wait_spec.rs`, `product/yampdf/core/tests/engine_orphan_spec.rs`
- **Gate**: type
- **Decisions**: Files record reconciled to the paths as they stand: the repository restructure (f08ddf35249b) moved the Rust crate from core/ to product/yampdf/core/. The delivery 4111b6893010 needs no code change — every file travels intact; the declared gate `cd core && cargo test --release --test render_network_spec` was verified at the current path (product/yampdf/core): 5 passed, 0 failed, exit 0 (18.44s test time), including the no-connection-by-default negative proof, the authorized-network switch and the PDF-still-produced row.
- acceptance:
  - "`cd core && cargo test --release --test render_network_spec -- --test-threads=1` exits 0 and the spec proves NO request leaves the machine: the test starts a local TCP listener, renders HTML that references it, and the listener accepts NO connection — the negative proof: the blocking is removed, the test fails with the connection counted, and restoring it makes the test pass again"
  - "`cd core && cargo test --release --test render_network_spec -- --test-threads=1` exits 0 and the spec proves a job that AUTHORIZES the network still reaches it, so the option is a real switch and not a blanket refusal"
  - "`cd core && cargo test --release --test render_network_spec -- --test-threads=1` exits 0 and the spec proves the render still PRODUCES a PDF with the network disabled — the blocking must not break the document"
  - "`bun run validate` exits 0"
- ledger: {"activeMs":830771,"agent":"minimax-m3.1-flash","at":"2026-12-08T16:35:20.771Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/minimax-m3.1-flash/x-7e5332bc-S1/renderer-blocks-network","wallMs":1885771}
- shipped-in: `4111b6893010`
- review-state: done
- review-implementer: claude-haiku-4.5
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at 4111b6893010, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 4/4: (1) Ran at the current path (product/yampdf/core after the f08ddf35249b restructure, Files amended): `cargo test --release --test render_network_spec -- --test-thr… (2) (ok) a_job_that_authorizes_the_network_reaches_it and (ok) a_reused_render_session_resets_network_policy_for_every_document in the same green run (3) The suite exits 0 with 5/5; the default-off row asserts the render produces a real PDF while the listener stays silent; the network option defaults to off is i… (4) bun run validate PASS, exit 0 in this review unit, with the gate line 'the network option is declared in the schema, read by the contract and applied by the re… — Independent reviewer (implementer claude-haiku-4.5; proposal author minimax-m3.1-flash). The declared cargo gate passes 5/5 at the current path (release profile, --test-threads=1; 4m39s cold compile, 18.44s run): default-off blocks every network scheme (http, https, ws, wss, ftp) via Network.setBlockedURLs applied BEFORE navigation (render_service.rs:588-600), an authorized job clears the blocklist and reaches the network, and the PDF is still produced. I additionally exercised the gate-level negative proof myself (patched the gating off: validate exits 1 naming the renderer; restored: validate exit 0). Static chain verified end to end: threat model line 32 names the option, schema line 94 declares default false, job_contract.rs validates/reads it, renderer applies it, validate gate enforces all three layers. Files amended (clerical, mine) to the post-restructure product/yampdf/core/ paths.

### S2 — The contract states that the network is off by default, and the gate proves the schema and the code agree
- **Status**: done
- **Files**: `docs/planning/05-runtime-security.md`, `tools/scripts/validate/validate.script.ts`
- **Gate**: type
- **Decisions**: The threat model already says the network is disabled by default; what was missing was the implementation, so the document is updated to name the option that now carries it — 'network', false by default — and to say plainly that the threat model's promise is met by the renderer rather than only by the process isolation that is still to come. The gate then compares the schema and the code: the 'network' field must be declared in the neutral schema AND read by the job contract AND applied by the renderer. A rule that is only written down decays, and the field is the kind of thing that is added to one layer and forgotten in another.
- acceptance:
  - "`grep -n 'network' docs/planning/05-runtime-security.md` shows the threat model naming the option that disables the network by default and how a job authorizes it"
  - "`bun run validate` exits 0 and the gate reports that the network option is declared in the schema, read by the contract and applied by the renderer"
  - "`bun run validate` exits 1 when the renderer stops applying the option, and the failure names the layer that dropped it (the negative proof: the application is removed, the gate fails naming it, and it is restored and the gate passes again)"
  - "`bun x tsc --noEmit` exits 0 (the whole project typechecks)"
- shipped-in: `8359817f4d61`
- review-state: done
- review-implementer: minimax-m3.1-flash
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at 8359817f4d61, validate exit 0 and tests 23/23 claimed, no recorded run cited; acceptance 4/4: (1) Line 32 names it explicitly: 'the NETWORK is disabled unless the job sets `network: true`', the blocked schemes (http, https, ws, wss, ftp), the pre-navigation… (2) validate PASS exit 0 with the check line 'the network option is declared in the schema, read by the contract and applied by the renderer' (checkNetworkOption i… (3) I executed the negative proof in this review unit: patched the renderer's gating (`if !opts.network {` -> `if false && !opts.network {`), validate exited 1 wit… (4) Whole-project tsc ran to completion in this review unit and exited 0 — Independent reviewer (implementer minimax-m3.1-flash). The document and the gate agree with the code: the threat model names the option (line 32), and the gate proves declared + read + applied across the three layers, refusing with the layer named when one drops it — negative proof executed by me during this review (patch -> validate 1 naming the renderer -> restore -> validate 0). testsPassing/testsTotal cite the validate checks (23 ok at PASS) since this slice's gate is the validate script itself. Files are current paths; no amendment needed.

### S3 — Every public TypeScript job shape exposes the network authorization field
- **Status**: done
- **Files**: `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/src/native.client.ts`, `apps/preview/src/client/projection-adapter.ui.ts`, `apps/preview/src/client/sdk-source.registry.ts`, `new:product/yampdf/bindings/ts/test/network-contract.spec.ts`
- **Gate**: type
- **Decisions**: Files record reconciled to the paths as they stand: the repository restructure moved bindings/ to product/yampdf/bindings/. The delivery 7c2edf2c364f needs no code change; the declared suite was verified at the current path product/yampdf/bindings/ts/test/network-contract.spec.ts (5 pass, 0 fail, exit 0) and tsc exits 0 for the whole project.
- acceptance:
  - "`bun test bindings/ts/test/network-contract.spec.ts` exits 0 and proves TypeScript accepts and forwards network:false and network:true through render, renderBatch, repeat and the native job shape."
  - "`bun test bindings/ts/test/network-contract.spec.ts` exits 0 and proves the preview projection and generated neutral-job types include the field without adding a default that changes caller intent."
  - "`bun x tsc --noEmit` exits 0 for all public and preview TypeScript consumers."
  - "`bun run validate` exits 0."
- shipped-in: `7c2edf2c364f`
- review-state: done
- review-implementer: claude-haiku-4.5
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at 7c2edf2c364f, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 4/4: (1) Ran at its current path product/yampdf/bindings/ts/test/network-contract.spec.ts (Files amended for the restructure): 5 pass, 0 fail, 10 expect() calls, exit 0… (2) Green in the same run: the projection-adapter and sdk-source.registry rows assert the field's presence without an injected default (the bindings stay forwardin… (3) Whole-project `bunx tsc --noEmit` ran to completion in this review unit and exited 0 (4) bun run validate PASS, exit 0 in the same review unit — Independent reviewer (implementer claude-haiku-4.5). The network authorization field is public in every TypeScript shape that carries a render job: the suite proves forwarding of network:false/true through render, renderBatch, repeat and the native transport, plus the preview projection and generated neutral-job types without a caller-intent-changing default; tsc 0 and validate 0 complete the gate. Files amended (clerical, mine) to the post-restructure product/yampdf/bindings/ts/ paths; the delivery 7c2edf2c364f travels intact.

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
