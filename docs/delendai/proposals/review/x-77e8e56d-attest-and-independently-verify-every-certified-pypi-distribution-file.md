---
id: x-77e8e56d
title: "Attest and independently verify every certified PyPI distribution file"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T14:37:14.132Z
---

# x-77e8e56d — Attest and independently verify every certified PyPI distribution file

## goal

Publish each newly qualified wheel and sdist with a PyPI Publish Attestation and capture cryptographically verified anonymous evidence for each exact file.

## why

Anonymous Integrity API observations for both yampdf 0.15.0 files returned HTTP 404 in the release-0.43.0 public archive audit. The current qualified OIDC path uses Twine without attaching attestations. PyPI accepts file attestations at upload time, so add the evidence before the next PyPI candidate is uploaded.

## non-goals

- No historical reupload, replacement, yank, or fabricated attestations.
- No new registry credentials, alternate repositories, or production publishing as part of implementation testing.
- No custom signing or verification algorithm; use a pinned established implementation in the existing toolbox.

## slices

- global_gate: none

### S1 — Attach attestation to qualified archive upload
- **Status**: review
- **Files**: `docker/toolbox/publisher-requirements.txt`, `.github/workflows/publish-pypi.yml`, `tools/scripts/package/pypi-publication.script.ts`, `tools/scripts/package/pypi-publication.spec.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`
- **Gate**: none
- **Decisions**: Keep the existing isolated OIDC kernel, candidate and promotion admission, and exactly missing file selection. Hash-lock the maintained PyPI attestation tool. Use its ambient-identity signer only inside the protected main workflow after verifying exact archive digests and all existing proof gates. Stage sidecars only for that allowlisted upload subset and supply them with Twine attestations. Stop before any upload if any sidecar is missing or signing fails. Preserve cleanup and offline/no-credentials plan behavior. Do not retry uploads of already present files.
- acceptance:
  - "Run `bun test tools/scripts/package/pypi-publication.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts` with missing/partial/existing files, stale proof, invalid workflow and signer failure, and verify no upload on guard failure."
  - "Run `bun run toolbox build` and inspect the pinned tools with no OIDC available; run `bun run validate`."
- shipped-in: `dcbdf3fa93e1`
- ledger: {"activeMs":60319,"agent":"gpt-6.2-sol","at":"2026-12-27T14:46:20.319Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-77e8e56d-S1/attest-qualified-python-archives","wallMs":60319}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/pypi-publication.spec.ts,tools/scripts/package/registry-publication-workflows.spec.ts @8b332bd

### S2 — Verify and record anonymous per-file PyPI provenance
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `tools/scripts/release/engine/pypi-metadata.service.ts`, `tools/scripts/release/engine/record-pypi.script.ts`, `tools/scripts/release/engine/tests/pypi-metadata.spec.ts`, `tools/scripts/release/engine/tests/record-pypi.spec.ts`
- **Gate**: none
- **Decisions**: Use the bounded official Integrity API for exact published filenames. Independently validate published signed subjects and Sigstore trust, the GitHub Actions OIDC issuer, the exact GitHub repository and workflow, and the certified workflow revision/ref identity using the supporting maintained verifier. Restrict results to the project’s approved GitHub publisher; no assertion based solely on public JSON shape. Persist verifiable per-file evidence and retain historical receipts without raising their assurance level. Incomplete/mismatched new provenance prevents recording that release as provenance-verified.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/pypi-metadata.spec.ts tools/scripts/release/engine/tests/record-pypi.spec.ts` with missing, malformed, oversized, mismatched digest/subject, wrong publisher/ref, invalid signing-time or transparency-log evidence, complete and historical receipt cases. Use a known public attested fixture to verify the real tool without registry writes."
  - "Run `bun run validate` and verify new recording remains fail-closed and idempotent."
- shipped-in: `b66d7322687f`
- ledger: {"activeMs":32056,"agent":"gpt-6.2-sol","at":"2026-12-27T14:52:03.056Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-77e8e56d-S2/verify-public-pypi-provenance","wallMs":32056}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/pypi-metadata.spec.ts,tools/scripts/release/engine/tests/record-pypi.spec.ts @b66d732

## acceptance

- Run `bun test tools/scripts/package/pypi-publication.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts` with missing/partial/existing files, stale proof, invalid workflow and signer failure, and verify no upload on guard failure.
- Run `bun run toolbox build` and inspect the pinned tools with no OIDC available; run `bun run validate`.
- Run `bun test tools/scripts/release/engine/tests/pypi-metadata.spec.ts tools/scripts/release/engine/tests/record-pypi.spec.ts` with missing, malformed, oversized, mismatched digest/subject, wrong publisher/ref, invalid signing-time or transparency-log evidence, complete and historical receipt cases. Use a known public attested fixture to verify the real tool without registry writes.
- Run `bun run validate` and verify new recording remains fail-closed and idempotent.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T14:37:22.413Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-77e8e56d-all/pypi-signed-provenance"}
