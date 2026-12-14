---
id: f-57275ffc
title: "Provision the verified Chromium renderer on the first managed HTML render"
kind: feat
status: ready
type: proposal
track: core
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T20:04:46.963Z
---

# f-57275ffc — Provision the verified Chromium renderer on the first managed HTML render

## goal

Enable an ordinary installed SDK to render its first HTML document on a supported host with the native managed browser, without framework-specific setup or repository tooling.

## why

The published worker can run PDF-only operations and the separate native engine manager can provision verified Chromium. The worker currently passes a literal pinned policy and refuses a cold cache before these pieces meet. The new Packagist worker resolver solves native executable installation, so rendering still needs this shared core capability. The latest audit requests real installed cold and warm evidence.

## non-goals

- Downloading on package installation, import, startup or PDF-only work.
- Opening unpinned browser URLs, introducing a browser dependency per SDK, passing documents to the network, or changing render sandbox defaults.
- Changing the behavior of explicit pinned and offline jobs or an operator-provided engine path.

## slices

- global_gate: none

### S1 — Connect render policy to verified native browser provisioning
- **Status**: pending
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/src/engine/engine_service.rs`, `product/yampdf/core/src/engine/engine_manager_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/tests/worker_engine_trust_spec.rs`, `docs/planning/05-runtime-security.md`
- **Gate**: e2e
- **Decisions**: Add a managed first-use policy grounded in the existing exact browser pin, verified installer, activation lock and engine trust. Keep explicit pinned/offline policies fail-closed and use one offline parser with the Sass provisioner, with YAMPDF_OFFLINE overriding managed requests. Carry the job policy through the native worker for render and repeated HTML. Use bounded cancellation/deadlines shared with the job. Keep network use inside the existing browser provisioning process; preserve approved engine precedence. Never fetch for PDF-only operations. On unpinned platforms, report an actionable unavailable capability. Certify the public SDK default separately once exact cold-install proofs pass. Resolve a writable user cache for installed consumers and retain the established checkout and packaged-cache lookup paths. Use the same resolver for manager and render; do not stage managed downloads under a Composer vendor directory or the caller project by default.
- acceptance:
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test worker_engine_trust_spec -- --test-threads=1` verifies only managed HTML work can provision, exact verification, offline and explicit-pinned cold refusal, warm offline render, bounded failure, and preservation of PDF-only operations."
  - "`bun run validate` verifies the neutral schema and generated projections agree with the new policy."

### S2 — Certify managed HTML render from the normal installed PHP SDK
- **Depends on**: S1
- **Status**: pending
- **Files**: `product/yampdf/bindings/php/src/functions.php`, `new:tools/scripts/package/composer-first-render.spec.ts`, `docs/distribution.md`
- **Gate**: e2e
- **Decisions**: After S1 and the exact native worker release are certified, let the installed high-level PHP operation request managed provisioning when no engine policy was specified. Preserve caller choices, plain Composer autoload, and the same neutral contract. Run the default repository consumer shape using the tagged full archive with an isolated local catalog when actual Packagist remains unpublished. Exercise the verified browser through the native worker and record real cold/warm timing separately. Keep this proof distinct from SDK autoload and PDF-only inspect.
- acceptance:
  - "`bun test tools/scripts/package/composer-first-render.spec.ts` installs from an empty consumer using the ordinary Composer command and verifies the first rendered PDF, warm offline repeat, and no work during package install."
  - "`bun run validate` retains one Packagist package identity and documents the tested browser platform scope."

## acceptance

- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test worker_engine_trust_spec -- --test-threads=1` verifies only managed HTML work can provision, exact verification, offline and explicit-pinned cold refusal, warm offline render, bounded failure, and preservation of PDF-only operations.
- `bun run validate` verifies the neutral schema and generated projections agree with the new policy.
- `bun test tools/scripts/package/composer-first-render.spec.ts` installs from an empty consumer using the ordinary Composer command and verifies the first rendered PDF, warm offline repeat, and no work during package install.
- `bun run validate` retains one Packagist package identity and documents the tested browser platform scope.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T20:04:52.158Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/f-57275ffc-all/managed-chromium-first-use"}
