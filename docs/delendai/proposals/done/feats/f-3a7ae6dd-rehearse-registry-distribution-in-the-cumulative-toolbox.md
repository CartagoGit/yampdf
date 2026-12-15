---
id: f-3a7ae6dd
title: "Rehearse registry distribution in the cumulative toolbox"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T13:08:38.976Z
shipped-in:
  - "7168153d71b4b815804624bace2b1d9b36885ae7"
  - "a19e30ae418d5af39e0909708e1543b04edc56e5"
---

# f-3a7ae6dd — Rehearse registry distribution in the cumulative toolbox

## goal

Produce registry-ready archives and clean-consumer receipts from one Docker toolbox and the canonical release identity.

## why

The Git release flow intentionally stops at Git metadata and the cumulative toolbox currently lacks several packagers. Each registry requires a format-specific package, ownership and authentication instructions, and an independently reviewable exact archive before owner authorization.

## non-goals

- Do not upload packages, release assets or binaries, configure real credentials, create registry accounts, or deploy production.
- Do not invoke registry publication from the Release Engine or introduce a second toolbox image.
- Do not claim platform support from Linux packaging alone or assume an archive qualifies without a clean consumer.

## slices

- global_gate: none

### S1 — Pin registry packaging executables in the existing toolbox
- **Status**: done
- **Files**: `docker/toolbox/Dockerfile`, `docker/toolbox/README.md`
- **Gate**: e2e
- **Decisions**: Extend the cumulative image with verified, fixed versions of the packaging tools used by the follow-up slices, including a supported npm CLI and the Python, Composer, Rust, Maven and Bun toolchain pieces that are absent today. Preserve the existing runtimes and pin downloads and integrity checks at their install boundary. Describe direct Docker invocation and separate native-platform certification.
- acceptance:
  - "`bun run toolbox build` builds the image and `bun run toolbox run npm --version` reports a version compatible with trusted publishing."
  - "`bun run toolbox run composer --version`, `bun run toolbox run mvn --version`, `bun run toolbox run cargo --version` and `bun run toolbox run python3 -m twine --version` report the documented pins."
  - "`bun run validate` passes."
- ledger: {"activeMs":604000,"agent":"gpt-6.2-sol","at":"2026-12-12T13:25:14.946Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"},{"model":"gpt-5.6-luna","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-3a7ae6dd-S1/rehearse-registry-distribution-in-the-cumulative","wallMs":604000}
- shipped-in: `9369ba6aeed7`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 7168153d71b4, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 3/3: (1) Toolbox build passed; npm printed 12.2.3. (2) Composer 2.11.4, Maven 3.9.16, cargo 1.99.0 and twine 4.0.2 reported in the toolbox. (3) bun run validate passed. — Verified pinned registry publishing executables in the toolbox and repository validation.

### S2 — Produce a non-publishing candidate and receipt per ecosystem
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `new:tools/scripts/package/registry-candidate.script.ts`, `new:tools/scripts/package/registry-candidate.spec.ts`, `new:releases/distribution.json`, `tools/scripts/package/npm-native-pack.script.ts`, `tools/scripts/package/npm-native-smoke.script.ts`, `docker/toolbox/Dockerfile`, `product/yampdf/bindings/python/pyproject.toml`
- **Gate**: e2e
- **Decisions**: Read the canonical candidate version and existing native/package identities. Reuse the repository npm packed manifest, consumer commands and native artifacts. Prepare each eligible format and associate identity, source SHA, license, checksum and per-platform consumer proof. Use local disposable services or isolated feeds, explicit unsupported statuses, and fixture failures for missing or changed hashes. Exercise prerelease mapping after f-9781e4af provides a canonical candidate. Registry network writes remain prohibited.
- acceptance:
  - "`bun test tools/scripts/package/registry-candidate.spec.ts --bail` proves version identity, missing receipts, wrong hashes, and bounded ecosystem handling."
  - "`bun run toolbox run bun tools/scripts/package/registry-candidate.script.ts --rehearse` produces exact candidate receipts or an explicit failed missing-target result without registry credentials."
  - "`bun run validate` passes."
- criterion-evidence: 1 fail tools/scripts/package/registry-candidate.spec.ts @bfef534
- ledger: {"activeMs":4019078,"agent":"gpt-6.2-sol","at":"2026-12-12T16:30:30.078Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-3a7ae6dd-S2/rehearse-registry-distribution-in-the-cumulative","wallMs":9725078}
- shipped-in: `7168153d71b4`
- criterion-evidence: 1 fail tools/scripts/package/registry-candidate.spec.ts @bfef534
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 1 fail tools/scripts/package/registry-candidate.spec.ts @bfef534
- criterion-evidence: 1 fail tools/scripts/package/registry-candidate.spec.ts @bfef534
- review-log: approved by mai-code-2 — verified at a19e30ae418d, validate exit 0 and tests 17/17 claimed, no recorded run cited; acceptance 3/3: (1) Registry candidate spec passed 17 tests, 31 assertions, 1 intentional skip; no failures. (2) Normal shared-checkout rehearsal returned explicit blocked results for core, ts, python, php, go, dotnet and java because candidate archive/consumer receipts w… (3) bun run validate passed. — Verified local registry candidate receipt handling and credential-free rehearsal.

### S3 — Document the owner procedure and stage immutable candidate receipts
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `new:docs/distribution.md`, `docs/packaging.md`, `new:.github/workflows/registry-candidate.yml`, `new:tools/scripts/package/registry-candidate-provenance.script.ts`, `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/package/registry-candidate.spec.ts`
- **Gate**: e2e
- **Decisions**: Add a read-only candidate workflow that accepts a component tag, verifies its certified main commit, publishes candidate evidence as expiring workflow artifacts, and avoids registry credentials. Document first and subsequent registry releases, OIDC eligibility, environment-specific secrets, explicit authorization, consumer receipts and adding a language. Any future upload workflow remains an independent owner-approved change.
- acceptance:
  - "`bun run validate` passes and the workflow accepts only certified component identities, reports archive checksums and needs no write permissions to registry or Git."
  - "`bun run toolbox run bun tools/scripts/package/registry-candidate.script.ts --rehearse` follows the documented dry-run path and records receipts that the owner can inspect."
- ledger: {"activeMs":974188,"agent":"gpt-6.2-sol","at":"2026-12-12T16:57:10.188Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-3a7ae6dd-S3/rehearse-registry-distribution-in-the-cumulative","wallMs":974188}
- shipped-in: `7ebad8129b84`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at a19e30ae418d, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) bun run validate passed; registry-candidate.yml uses contents/actions/checks/pull-requests read permissions and no registry/Git write permission. (2) Normal shared rehearsal followed the dry-run path and returned inspectable blocked receipts for all seven components with missing archive/consumer receipt reas… — Verified owner-gated registry candidate workflow and credential-free rehearsal receipts.

## acceptance

- `bun run toolbox build` builds the image and `bun run toolbox run npm --version` reports a version compatible with trusted publishing.
- `bun run toolbox run composer --version`, `bun run toolbox run mvn --version`, `bun run toolbox run cargo --version` and `bun run toolbox run python3 -m twine --version` report the documented pins.
- `bun run validate` passes.
- `bun test tools/scripts/package/registry-candidate.spec.ts --bail` proves version identity, missing receipts, wrong hashes, and bounded ecosystem handling.
- `bun run toolbox run bun tools/scripts/package/registry-candidate.script.ts --rehearse` produces exact candidate receipts or an explicit failed missing-target result without registry credentials.
- `bun run validate` passes.
- `bun run validate` passes and the workflow accepts only certified component identities, reports archive checksums and needs no write permissions to registry or Git.
- `bun run toolbox run bun tools/scripts/package/registry-candidate.script.ts --rehearse` follows the documented dry-run path and records receipts that the owner can inspect.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T13:08:54.487Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-3a7ae6dd-all/work"}
