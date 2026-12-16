---
id: x-7adf5478
title: "Make browser setup actionable for installed SDKs"
kind: fix
status: done
type: proposal
track: core
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T21:38:31.570Z
shipped-in:
  - "802e6e840530"
---

# x-7adf5478 — Make browser setup actionable for installed SDKs

## goal

Give an installed SDK consumer a working browser setup path when the worker is present but HTML rendering lacks an engine. Keep the error code, trust decision and explicit provisioning behavior consistent across bindings.

## why

On Alpine 3.25.0 with Node 24.24.0, a clean npm install of yampdf 0.13.1 (scripts disabled) fetched only the official linux-x64-musl worker, verified as 6,403,632 bytes and SHA-256 19e72c6a1157fb4f2a2e83f7395a25e7beaf9ba0ad687d4e8f465735835c7726. The installed binding merged and inspected two pages offline. HTML rendering reported ENGINE_UNAVAILABLE and instructed the user to run tools/scripts/engine/fetch-engine.script.ts, a path absent from the npm package. With an explicit YAMPDF_CHROME path to Alpine Chromium 159.0.8154.58, the same SDK generated a real single-page 99.822 by 59.944 mm PDF. The engine-management guide also describes pinned provisioning as part of normal rendering, while the actual renderer resolves an installed engine without calling the provisioning function.

## non-goals

- Downloading a browser during installation or rendering.
- Certifying Alpine Chromium as a YamPdf-managed browser pin, changing trust or accepting browser paths from job data.
- New CLI distribution, registry publication or deployment.

## slices

- global_gate: none

### S1 — Align missing-engine diagnostics and setup documentation with released SDK behavior
- **Status**: done
- **Files**: `product/yampdf/core/src/engine/engine_service.rs`, `product/yampdf/core/tests/worker_engine_trust_spec.rs`, `product/yampdf/bindings/ts/README.md`, `docs/engine-management.md`
- **Gate**: e2e
- **Decisions**: Use the common native render error for installed and source consumers and point it to the supported operator override and the canonical engine guide. Preserve the existing managed-cache verification and current override precedence. Explain pinned provisioning separately from normal rendering and distinguish native worker cache from browser setup.
Add one installed-package setup path in the canonical guide and link it from the npm README with an npm-readable URL. Show explicit engine environment configuration for POSIX and PowerShell and the verified source-checkout provisioning command where it applies. Update the published npm README wording to reflect the platform manifest and single downloaded worker. Record the observed Linux musl result as external-browser evidence.
- acceptance:
  - "Scenario installed consumer missing browser: a real render worker child in an isolated empty cache with no engine override returns ENGINE_UNAVAILABLE with the original operation and actionable installed-SDK guidance. The test verifies that the hint can be followed outside a source checkout and that the same runtime still completes an engine-free PDF inspection."
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test worker_engine_trust_spec -- --test-threads=1` and `bun run validate`. Existing managed-engine refusal and explicit override tests pass. Verify the packed npm README contains the engine guide link and the current worker provisioning behavior."
- shipped-in: `802e6e840530`
- ledger: {"activeMs":352000,"agent":"gpt-6.2-sol","at":"2026-12-15T21:45:30.838Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-7adf5478-S1/make-browser-setup-actionable-for-installed-sdks","wallMs":352000}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 802e6e840530, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 2/2: (1) Exact worker_engine_trust_spec test an_installed_worker_explains_missing_chromium_and_still_inspects_pdfs passed; isolated missing-engine guidance and engine-f… (2) cargo worker_engine_trust_spec passed 8/8; bun run validate passed; README links docs/engine-management.md and documents YAMPDF_ENGINE/YAMPDF_CHROME. Alpine ev… — Independent Luna review against merge d90c76c87e9e941b2cd7def3388b61e6622062d4. Exact cargo gate: 8 passed, 0 failed. validate PASS. Reviewed engine override precedence, managed-cache trust/refusal, worker process containment, installed guidance, README link, and Alpine attribution.

## acceptance

- Scenario installed consumer missing browser: a real render worker child in an isolated empty cache with no engine override returns ENGINE_UNAVAILABLE with the original operation and actionable installed-SDK guidance. The test verifies that the hint can be followed outside a source checkout and that the same runtime still completes an engine-free PDF inspection.
- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test worker_engine_trust_spec -- --test-threads=1` and `bun run validate`. Existing managed-engine refusal and explicit override tests pass. Verify the packed npm README contains the engine guide link and the current worker provisioning behavior.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T21:38:35.550Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-7adf5478-all/work"}
