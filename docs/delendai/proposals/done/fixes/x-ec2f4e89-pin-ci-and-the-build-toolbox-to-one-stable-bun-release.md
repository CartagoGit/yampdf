---
id: x-ec2f4e89
title: "Pin CI and the build toolbox to one stable Bun release"
kind: fix
status: done
type: proposal
track: release
date: 2027-01-01
delendai-version: 0.6.3
createdAt: 2027-01-01T23:20:33.525Z
shipped-in:
  - "7aa9093d8740d6f32971c7a590b0f2bb2df9438a"
---

# x-ec2f4e89 — Pin CI and the build toolbox to one stable Bun release

## goal

Use the same tested Bun release across all CI jobs, the documentation composite and the Docker toolbox.

## why

The host already uses the stable Bun 1.5.0. CI uses both 1.4.3 and 1.4.5, leading to inconsistent tests and generated fixtures.

## non-goals

- Keep historical measurements intact. Do not change minimum consumer runtime versions.

## slices

- global_gate: none

### S1 — Share the pinned runtime and exercise the Linux archive
- **Status**: done
- **Files**: `.github/actions/build-docs/action.yml`, `.github/workflows/benchmarks.yml`, `.github/workflows/docs.yml`, `.github/workflows/github-packages.yml`, `.github/workflows/native-capacity.yml`, `.github/workflows/native-consumer.yml`, `.github/workflows/nightly.yml`, `.github/workflows/package-downloads.yml`, `.github/workflows/pages-release.yml`, `.github/workflows/pages.yml`, `.github/workflows/php-runtime-matrix.yml`, `.github/workflows/pr.yml`, `.github/workflows/preview-sdk-proof.yml`, `.github/workflows/public-npm-consumer.yml`, `.github/workflows/publish-crates.yml`, `.github/workflows/publish-maven.yml`, `.github/workflows/publish-native-sdk.yml`, `.github/workflows/publish-npm.yml`, `.github/workflows/publish-nuget.yml`, `.github/workflows/publish-project-workers.yml`, `.github/workflows/publish-pypi.yml`, `.github/workflows/publish-rubygems.yml`, `.github/workflows/registry-candidate.yml`, `.github/workflows/registry-publication-common.yml`, `.github/workflows/release.yml`, `.github/workflows/ubuntu-system-sandbox-proof.yml`, `.github/workflows/worker-artifacts.yml`, `docker/toolbox/Dockerfile`, `docker/toolbox/README.md`, `new:docker/toolbox/.bun-version`, `tools/scripts/toolbox/toolbox-build.spec.ts`
- **Gate**: type
- **Decisions**: Use setup-bun version file support after checkout and the same file within the existing Docker context. Verify the official digest before extraction and fail on inconsistent workflow inputs.
- acceptance:
  - "Run `bun test tools/scripts/toolbox/toolbox-build.spec.ts tools/scripts/ci/` and check setup steps across the workflow catalog, including sparse checkouts."
  - "Check the official archive checksum and installed version, run `bun install --frozen-lockfile`, `bun run typecheck` and `bun run validate`."
- shipped-in: `80a75d4b8117`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 7aa9093d8740, validate exit 0 and tests 199/199 claimed, no recorded run cited; acceptance 2/2: (1) bun pin tests passed 199/199 with 54 setup-Bun workflow steps checked, including sparse checkouts and no old bun-version inputs; installed 1.5.0, archive sha25… (2) Official Bun 1.5.0 Linux archive sha256sum passed; installed and bind-mounted executable versions both reported 1.5.0, and bun install/typecheck/validate passe… — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: bun-pin-tests.log and gate, bun15-verify.log archive, bun15-signing.log toolbox runtime

## acceptance

- Run `bun test tools/scripts/toolbox/toolbox-build.spec.ts tools/scripts/ci/` and check setup steps across the workflow catalog, including sparse checkouts.
- Check the official archive checksum and installed version, run `bun install --frozen-lockfile`, `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":658546,"agent":"gpt-6.3-astra","at":"2027-01-01T23:20:45.019Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-ec2f4e89-all/bun-pin","wallMs":658546}
