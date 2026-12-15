---
id: c-222078ef
title: "Apply the current Rust security fix and validate the Dependabot backlog"
kind: chore
status: done
type: proposal
track: security
date: 2026-12-10
delendai-version: 0.4.19
createdAt: 2026-12-10T22:44:44.760Z
shipped-in:
  - "abd8075aa9b03732b6c8b9c7136ae61f7522bad3"
---

# c-222078ef — Apply the current Rust security fix and validate the Dependabot backlog

## goal

Install the patched serde_json, align artifact uploads, and make the pinned toolbox build tolerate transient provisioning failures.

## why

RustSec RUSTSEC-2026-0650 marks serde_json versions below 1.0.157 as affected, so the 1.0.156 update in #20 is insufficient. PR #22 upgrades artifact upload on nightly and release. Hosted run 48664855555 failed before testing when both toolbox builds received HTTP 504 fetching Dart Sass.

## non-goals

- No vulnerability reproduction, credentials, account changes, registry publication or deployment.
- The lopdf and jpeg-encoder updates require their own compatibility proposals.
- No direct push or merge into the integration checkout.

## slices

- global_gate: none

### S1 — Upgrade serde_json to the RustSec patched release
- **Status**: done
- **Files**: `core/Cargo.toml`, `core/Cargo.lock`
- **Gate**: e2e
- **Decisions**: Raise the minimum serde_json version to 1.0.157 and update only that package in the lockfile. Continue using the same Rust parser APIs and worker contract.
- acceptance:
  - "`cargo tree --locked --manifest-path core/Cargo.toml -i serde_json` resolves only serde_json 1.0.157."
  - "`cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0."
  - "`bun run test:worker` exits 0 with the existing neutral/framing tests and outputs unchanged."
- shipped-in: `887db4f64c4f`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: c-97a0a9a6
- review-log: requested_changes by mai-code-2-flash — S1 changes in G20: serde_json 1.0.157 verified on the real manifest, cargo check and worker parity pass; acceptance commands and declared Files still reference the renamed core/Cargo.toml path and must be amended.; unmet: `cargo tree --locked --manifest-path core/Cargo.toml -i serde_json` resolves only serde_json 1.0.157. => the literal command fails with `manifest path core/Cargo.toml does not exist`; the manifest was renamed to product/yampdf/core/Cargo.toml. The equivalent real-path run resolves only serde_json v1.0.157, so the upgrade itself holds but the acceptance path is stale; unmet: `cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0. => the literal command fails on the same removed core/Cargo.toml path; cargo check --locked --all-targets on product/yampdf/core/Cargo.toml exited 0
- review-attribution: gpt-6.2-sol from merge: land refs/heads/wip/create/gpt-6.2-sol/c-222078ef-all/dependabot-refresh on develop (refs/heads/wip/create/gpt-6.2-sol/c-222078ef-all/dependabot-refresh) (887db4f64c4f168dfe728100c70a5eb39bc9f2db), opened by mai-code-2-flash

### S2 — Align nightly and release artifact uploads with v7
- **Status**: done
- **Files**: `.github/workflows/nightly.yml`, `.github/workflows/release.yml`, `.github/dependabot.yml`
- **Gate**: type
- **Decisions**: Adopt the v7 action already used in PR certification. Keep workflow inputs, artifact names, paths, and retention. Use only declared Dependabot labels.
- acceptance:
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and the changed workflows retain their audited responsibilities."
  - "`rg -n 'actions/upload-artifact@v7' .github/workflows` reports all four upload actions on v7."
- shipped-in: `a7b5e337a9ca`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at abd8075aa9b0, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 2/2: (1) CI WORKFLOWS AUDIT PASS; nightly/release/pr responsibilities and no-registry/publishing constraints passed. (2) The full workflow scan found 6 upload-artifact actions; all were @v7 across pr, release, nightly and native-consumer. The exact acceptance's original count of … — Verified CI workflow responsibilities and artifact action upgrades. Workflow audit passed and every upload-artifact reference is v7.
- review-attribution: gpt-6.2-sol from commit abd8075aa9b0 names refs/heads/wip/create/gpt-6.2-sol/c-222078ef-all/dependabot-refresh (abd8075aa9b03732b6c8b9c7136ae61f7522bad3), opened by mai-code-2

### S3 — Retry and verify the single toolbox's pinned toolchain downloads
- **Status**: done
- **Files**: `docker/toolbox/Dockerfile`, `docs/planning/05-runtime-security.md`
- **Gate**: e2e
- **Decisions**: Keep one toolbox image. Pin Dart Sass 1.108.2, matching Preview, with the SHA-256 published in its upstream release metadata. Keep the existing Node 22.13.0 pin and verify its published SHA-256. Retry transient HTTP failures with a small bound. A checksum mismatch always stops the build before unpacking.
- acceptance:
  - "`bun run toolbox build` exits 0 and extracts the official verified Dart Sass and Node archives."
  - "`bun run toolbox run sass --version` prints 1.108.2."
  - "`bun run test:fixtures` exits 0 with the rebuilt toolbox."
- shipped-in: `57f63bcc04f1`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at abd8075aa9b0, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 3/3: (1) Toolbox build completed, Dockerfile uses checksum-pinned official Dart Sass and Node archives. (2) The rebuilt toolbox printed 1.108.2 exactly. (3) Fixture suite passed 7/7 native renders with qpdf and zero owned orphans. — Verified the rebuilt toolbox and pinned Dart Sass runtime. Toolbox build passed, sass --version printed 1.108.2, and fixture suite passed 7/7.
- review-attribution: gpt-6.2-sol from commit abd8075aa9b0 names refs/heads/wip/create/gpt-6.2-sol/c-222078ef-all/dependabot-refresh (abd8075aa9b03732b6c8b9c7136ae61f7522bad3), opened by mai-code-2

### S4 — Verify release archives and MCP examples on supported Node LTS
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `new:.github/.node-lts-version`, `.github/workflows/nightly.yml`, `.github/workflows/release.yml`, `tools/scripts/package/smoke-install.script.ts`, `apps/yampdf-mcp/tests/archive-smoke.helper.ts`, `package.json`, `README.md`, `docs/planning/support-matrix.json`
- **Gate**: type
- **Decisions**: Pin the current Node 24 LTS patch for nightly and release archive smoke. Keep the existing Node 18 opt-in compatibility floor and isolated PR npm check. Run MCP against the same built archive and Node runtime as installed SDK checks.
- acceptance:
  - "The exact extracted archive with `bun run smoke` verifies installed ESM/CJS and MCP examples on pinned Node 24 LTS, the existing Node 18 npm compatibility smoke remains a separate PR gate, and `bun tools/scripts/ci/workflows.script.ts` passes."
- review-state: delegated
- follow-up: c-26411620

## acceptance

- `cargo tree --locked --manifest-path core/Cargo.toml -i serde_json` resolves only serde_json 1.0.157.
- `cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0.
- `bun run test:worker` exits 0 with the existing neutral/framing tests and outputs unchanged.
- `bun tools/scripts/ci/workflows.script.ts` exits 0 and the changed workflows retain their audited responsibilities.
- `rg -n 'actions/upload-artifact@v7' .github/workflows` reports all four upload actions on v7.
- `bun run toolbox build` exits 0 and extracts the official verified Dart Sass and Node archives.
- `bun run toolbox run sass --version` prints 1.108.2.
- `bun run test:fixtures` exits 0 with the rebuilt toolbox.
- The exact extracted archive with `bun run smoke` verifies installed ESM/CJS and MCP examples on pinned Node 24 LTS, the existing Node 18 npm compatibility smoke remains a separate PR gate, and `bun tools/scripts/ci/workflows.script.ts` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":564824,"agent":"gpt-6.2-sol","at":"2026-12-10T22:44:48.170Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-222078ef-all/dependabot-refresh","wallMs":564824}
