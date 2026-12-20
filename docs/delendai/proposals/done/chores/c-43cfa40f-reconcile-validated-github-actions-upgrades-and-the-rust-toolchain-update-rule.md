---
id: c-43cfa40f
title: "Reconcile validated GitHub Actions upgrades and the Rust toolchain update rule"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T03:26:28.305Z
shipped-in:
  - "bd414d0d82da"
---

# c-43cfa40f — Reconcile validated GitHub Actions upgrades and the Rust toolchain update rule

## goal

Bring supported Actions upgrades into the existing certified integration flow and prevent unattended release compiler changes.

## why

Dependabot PRs 65, 67, 70 and 72 have passing checks and published upstream action majors. PR 64 changes the compiler channel to 1.120.0, which is not an announced stable Rust release, and omits the toolbox pin. The toolchain is a product reproducibility input.

## non-goals

- Deploy Pages, publish npm or change the certified toolchain in this maintenance slice.
- Change artifact integrity, provenance, coverage or protected-release gates.

## slices

- global_gate: none

### S1 — Integrate compatible action upgrades and keep compiler changes coordinated
- **Status**: done
- **Files**: `.github/dependabot.yml`, `.github/workflows/preview-sdk-proof.yml`, `.github/workflows/publish-npm.yml`, `.github/workflows/worker-artifacts.yml`, `.github/workflows/native-consumer.yml`, `.github/workflows/pages.yml`
- **Gate**: type
- **Decisions**: Apply exact compatible action-major changes from PRs 65, 67, 70 and 72 only, retaining the existing inputs, artifact names, compression, permissions and triggers. Declare the compiler-specific dtolnay/rust-toolchain ref managed deliberately rather than automatic dependency bumps, so the toolbox and release jobs can move together after an official compiler release and reproducibility tests. Keep Pages dispatch-only.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate` with expected v8 artifact download, v5 Pages actions, v7 setup-go and unchanged release gates."
  - "Inspect the exact changes with `git diff` and verify current official upstream release notes, retained build and deploy guards, unchanged Rust 1.99.0 release and toolbox pin, and supported Dependabot ignore configuration."
  - "Run `bun test tools/scripts/release/engine/tests tools/scripts/package/registry-candidate.spec.ts --bail` and wait for exact non-publishing hosted certification before marking the compatible bot changes integrated."
- ledger: {"activeMs":283044,"agent":"gpt-6.2-sol","at":"2026-12-20T03:34:26.044Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-43cfa40f-S1/reconcile-validated-github-actions-upgrades-and","wallMs":283044}
- shipped-in: `bd414d0d82da`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at bd414d0d82da, validate exit 0 and tests 227/228 claimed, no recorded run cited; acceptance 3/3: (1) workflows audit PASS and bun run validate PASS; expected actions/download-artifact v8, Pages v5 and setup-go v7 are present with release gates retained (2) exact six-file diff inspected; merged 7ca4a2f blobs match bd414d0d owner stamp byte-for-byte; Rust 1.99.0 pins and Dependabot ignore are retained; native-consu… (3) exact non-publishing hosted run 50576337121 at head 7ca4a2f is success across all 5 jobs (Linux/macOS x64+arm64 and Windows x64); local release/registry suite … — Independent Luna review: ran workflows audit, validate, and the requested release/registry tests (227 pass, 1 skip, 0 fail, 1288 assertions). Verified all six owner-stamped workflow/dependabot blobs are identical in merged delivery 7ca4a2f. Verified hosted native-consumer run 50576337121 exact head, success 5/5, including Go/.NET/Java/Windows and native Preview; workflow only has contents:read and evidence artifact upload, with no registry or Pages deployment. Approve S1.

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate` with expected v8 artifact download, v5 Pages actions, v7 setup-go and unchanged release gates.
- Inspect the exact changes with `git diff` and verify current official upstream release notes, retained build and deploy guards, unchanged Rust 1.99.0 release and toolbox pin, and supported Dependabot ignore configuration.
- Run `bun test tools/scripts/release/engine/tests tools/scripts/package/registry-candidate.spec.ts --bail` and wait for exact non-publishing hosted certification before marking the compatible bot changes integrated.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T03:26:33.107Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-43cfa40f-all/work"}
