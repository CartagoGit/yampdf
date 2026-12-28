---
id: f-c0f749e3
title: "Authorize the exact first RubyGems publication"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T20:04:51.422Z
---

# f-c0f749e3 — Authorize the exact first RubyGems publication

## goal

Publish the certified yampdf 0.1.3 gem through the owner-authorized RubyGems OIDC workflow and verify its ordinary public installation.

## why

The pending trusted publisher is active and the owner explicitly approved the exact first gem. The qualified archive has verified source, isolated consumer proof and a bound inventory, while the certified publisher catalog still disables registry writes.

## non-goals

- Authorizing later Ruby versions, using API keys, changing the gem bytes, or publishing to another registry.

## slices

- global_gate: none

### S1 — Bind owner authorization to the exact protected bootstrap
- **Status**: review
- **Files**: `releases/distribution.json`, `docs/delendai/PROJECT-POLICY.md`, `docs/distribution.md`, `.github/workflows/publish-rubygems.yml`, `tools/scripts/package/ruby-registry-admission.script.ts`, `tools/scripts/package/ruby-registry-admission.spec.ts`, `tools/scripts/package/ruby-registry-candidate.spec.ts`
- **Gate**: type
- **Decisions**: Preserve staged rehearsal metadata. Authorize only the selected Ruby tag, original promotion and worker asset tag in canonical main with bootstrap enabled. Reuse existing candidate admission and protected GitHub Actions identity.
- acceptance:
  - "Run `bun test tools/scripts/package/ruby-registry-admission.spec.ts` and `bun run validate` with enforcement for mismatched tag, promotion, worker and bootstrap mode."
- shipped-in: `446e47cad1ac`
- ledger: {"activeMs":134403,"agent":"gpt-6.2-sol","at":"2026-12-28T20:09:15.403Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-c0f749e3-S1/authorize-the-exact-first-rubygems-publication","wallMs":134403}
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/package/ruby-registry-admission.spec.ts @81b298c

### S2 — Verify public registry installation of the first gem
- **Status**: review
- **Files**: `releases/state.json`, `docs/delendai/evidence/public-distribution-matrix.md`, `tools/scripts/release/engine/record-rubygems.script.ts`, `tools/scripts/release/engine/tests/record-rubygems.spec.ts`
- **Gate**: none
- **Decisions**: Wait for S1 on certified main, dispatch the guarded OIDC workflow once, and verify exact archive provenance and installed PDF behavior with a release-engine recorder that binds the public RubyGems gem, registry-native provenance, GitHub SBOM attestation, and isolated installed-consumer proof before recording the immutable receipt.
- acceptance:
  - "Verify `gem install yampdf --version 0.1.3` in an isolated Ruby container and record the bound public receipt using the existing release tools."
- shipped-in: `ec8cda774626`
- ledger: {"activeMs":1223374,"agent":"gpt-6-luna","at":"2026-12-28T21:00:58.374Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-c0f749e3-S2/authorize-the-exact-first-rubygems-publication","wallMs":1223374}
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- Run `bun test tools/scripts/package/ruby-registry-admission.spec.ts` and `bun run validate` with enforcement for mismatched tag, promotion, worker and bootstrap mode.
- Verify `gem install yampdf --version 0.1.3` in an isolated Ruby container and record the bound public receipt using the existing release tools.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T20:04:55.920Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-c0f749e3-all/ruby-first-gem-oidc"}
