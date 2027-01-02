# Roadmap — sprints, dependencies and exit gates

Planning estimates for one full-time person with AI assistance, not measurements or promises. Each sprint 1–2 weeks unless stated otherwise. Timing is reviewed after S0; tasks may be grouped or split. Do not run all sprints at once. Acceptance and tests first.

| Sprint | Work | Verifiable exit gate |
|---|---|---|
| S0 (1–2 wk) | Chromium/CDP spike, qpdf/alternative, Sass, worker vs FFI, licenses, security, benchmarks, test packages | Real Grid/SCSS PDF of 100×50 mm, batch and merge; test import from TS/PHP/Python with no service; measured dimensions; timings and RSS; cleanup; go/no-go ADR |
| S1 (2 wk) | Minimal core and planner, contract and errors, size and CSS render, isolated resources | Reproducible render, invalid inputs, modern CSS, fonts and cleanup; versioned neutral API (v0) |
| S2 (2 wk) | Sass, multiple styles, imports, fonts/assets, units/pagination | Fixtures pass, correct source paths and diagnostics; no manual CSS interpretation |
| S3 (2 wk) | PDF backend, merge/split/inspect, repeat and batch | Mixed pages, correct order, 100/1000 labels measured, pure PDF operations without starting a browser |
| S4 (2 wk) | Compose/imposition, geometry, no scaling, resources/optimization | Size and position within tolerance; explicit overflow; vectors/text preserved in fixtures |
| S5 (2 wk) | Functional TS/JS, PHP, Python bindings; ABI/worker; minimal optional classes if needed | Tests from real local packages and common fixtures; host callbacks; no manual CLI |
| S6 (2 wk) | Packaging Linux x64, macOS ARM64, Windows x64 as available; SDK TAR, slim/full | Clean installation and offline readiness; compatibility on native runners; license and inventory; honest failures |
| S7 (2 wk) | Secure runtime updater, cache, pinned/offline/auto policies, negative tests | Corrupt download, invalid signature, locks, revocation, interruption and activation verified |
| S8 (2 wk) | Hardening and CI/release, visual regression, benchmarks, docs and release candidate | Final packages installed from staging, surface audit, published results; publication only with permission |
| S9+ | Preview inspector LANDED (localhost app, real PDF + qpdf measurements + explicit save, en/es + light/dark brand themes — `apps/preview/`); editor/WYSIWYG stays out of scope v1; optional script runner and new languages by demand | Real PDF, measurements, explicit file saving; each new SDK passes contract, installation and maintenance |
| S10 (2–3 wk) | **Rust core vertical slice — the production architecture (ADR-004/005).** One Rust core compiled once per platform: contract v0 validation, planner, engine session (CDP to the pinned headless-shell), repeat/batch, save; C ABI shared library + header; `{name}_{type}.rs` naming per policy §3.1 | Real PDF from the core via C ABI (FFI from TS/Bun and C smoke); shared neutral fixtures pass, judged by the independent qpdf oracle; cold/warm benchmarks recorded; invalid inputs → stable error codes; no orphan processes |
| S11 (2 wk) | **Full core in Rust + adapters consume it.** PDF ops (lopdf), imposition, styles, worker transport and engine manager in the crate; TS/PHP/Python adapters spawn ONLY the native worker (or the C ABI); per-platform artifacts reused, never recompiled per language; crate API published-ready (publication itself stays owner-gated) | Binding contract tests green against the native core; install→import→render smoke per Tier-1 language on Linux x64; parity gates vs recorded qpdf-measured baselines; zero orphan engines |
| S12 (2 wk) | **Tiered CI + publication readiness.** Four validation levels (PR / main / nightly / release) driven by one declarative support matrix; changed-surface job selection (docs≠adapter≠core); native runners + small Linux containers only; Tier 1 = TS/JS, PHP, Python, Rust (+C ABI header/TAR); Tier 2 progressive (C/C++, Go, Java, .NET); Tier 3 community via public contract + neutral fixtures | PR workflows select jobs by changed surface with an always-on aggregator; nightly matrix covers declared Tier-1 combinations only; release dry-run produces signed artifacts + SBOM; authorized registry publication starts from each exact certified component release ([release policy](../delendai/PROJECT-POLICY.md)) |

S0 is not a cosmetic demo: compare direct Chromium, candidate engine and PDF backend. If startup cost prevents the goal, evaluate batch, resource optimization and alternatives before settling on Rust/FFI as a speed justification. If it cannot be distributed safely, limit platforms/content or change engine. If PHP FFI is not viable, bundled private worker; if both blocked, document incompatibility.

## Indicative cumulative milestones
- 1–2 weeks: initial evidence or decision to stop/reframe.
- 4–8 weeks: alpha of engine and basic operations on one platform, depending on results.
- 3–5 months: beta across three ecosystems with batches and limited packaging.
- 4–6 months: first scoped stable version if security/QA/release pass; may extend if gates fail.
- 6–12 months or more: inspector/playground and platform/adapter expansion; 20+ maintained ecosystems is a continuous program, not a finite one-sprint task.

PDF/A/X/UA certification, hostile HTML support and mobile have not been budgeted. Do not use earlier latency/timeline estimates as measurements. Prioritize real label, invoice and packing-slip cases over SDK count.

## Pre-alpha results

- **PDF generation and editing.** The Rust core renders HTML with CSS or SCSS, inspects pages and supports splitting, merging, repeating, composition and signature verification. File-backed jobs keep large merges and repeats out of the editor's memory.
- **Preview.** The editor combines templates, data, code export and PDF inspection. The [viewer tests](../delendai/evidence/preview-integration-059.md) covered continuous scrolling, CSS and SCSS pagination, and opening and downloading the same 400,000-page result.
- **Installation.** The [public consumer matrix](../delendai/evidence/public-distribution-matrix.md) verified Rust, JavaScript and TypeScript, Python, PHP, Go, .NET, Java, Ruby, C and C++. The native C and C++ archive covers Linux x64 with glibc.
- **Distribution.** The release engine versions each component independently. Registry receipts tie installed packages to their source and archive. The dashboard links to installation guides, the local Preview workflow, download statistics and reproducible comparisons.

## Alpha to beta

- Document and stabilize the public API and the neutral contract. Run shared fixtures against every supported SDK, CLI and Preview runtime, including cancellation, timeouts, provisioning, and resource cleanup.
- Qualify ordinary installs from each registry on the declared runtime, operating system, and architecture matrix. Verify artifact provenance, offline reuse, and the published installation guides.
- Set and measure budgets for cold and warm PDF generation, memory, large jobs, and Preview responsiveness. Check the representative PDF corpus for output fidelity, searchable text and accessibility, and publish reproducible benchmarks.
- Resolve release-blocking defects and independently review the evidence for the beta candidate.

## Beta to production

- Close critical correctness and security issues. Verify resource limits, interrupted operations, long-running workloads, and cross-platform regressions on the certified release.
- Independently review package provenance, binary integrity, dependencies, licenses, and the release process. Rehearse staged rollout and recovery with the actual distribution channels.
- Document the stable compatibility contract, migrations, platform support, and security verification. Certify the release artifacts, installed consumers, documentation, and apps before publishing 1.0.0.

## Start of each sprint
Read ADR and constraints, list changes/criteria, implement a minimal vertical slice, run tests and record results with commands and environment, risks, scope changes and next gate. Do not mark completed based on generated code or mock tests without a corresponding real test.
