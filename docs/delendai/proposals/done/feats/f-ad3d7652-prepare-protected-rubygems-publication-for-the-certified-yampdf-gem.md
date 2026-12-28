---
id: f-ad3d7652
title: "Prepare protected RubyGems publication for the certified YamPdf gem"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.50
createdAt: 2026-12-28T06:47:26.509Z
shipped-in:
  - "cf503b83e252f86e36315c91a897f9da9e5f6231"
---

# f-ad3d7652 — Prepare protected RubyGems publication for the certified YamPdf gem

## goal

Make the exact rehearsal-qualified gem eligible for owner-authorized first and subsequent RubyGems releases through the existing canonical workflow.

## why

Ruby 0.1.2 passed exact hosted admission on promotion 92, but its workflow ends at a read-only candidate rehearsal and RubyGems has no public package. The owner previously configured the pending publisher for publish-rubygems.yml and environment publish-rubygems.

## non-goals

- Do not push the gem, create or renew an account policy, alter owner permissions, or enable automatic registry writes under the current publication scope.

## slices

- global_gate: none

### S1 — Prepare the owner-gated OIDC publisher around exact staged bytes
- **Status**: done
- **Files**: `.github/workflows/publish-rubygems.yml`, `tools/scripts/package/ruby-registry-admission.script.ts`, `tools/scripts/package/ruby-registry-admission.spec.ts`, `docs/distribution.md`
- **Gate**: none
- **Decisions**: Keep rehearsal usable read-only. Reuse its exact archive, source, digest and SBOM admission. Prepare a distinct default-disabled protected main job with environment publish-rubygems using a reviewed pinned OIDC credentials action. On first push require the owner-confirmed immutable RubyGems ID as the owner input. Publish only verified .gem bytes. Use https://guides.rubygems.org/trusted-publishing/ as provider documentation.
- acceptance:
  - "Run `bun test tools/scripts/package/ruby-registry-admission.spec.ts` with producer identity, archive substitution, and publication-scope denial cases."
  - "Run `bun run validate` and show a read-only rehearsal and a denied publishing route without write authorization."
- shipped-in: `2ff02a403833`
- ledger: {"activeMs":271646,"agent":"gpt-6.2-sol","at":"2026-12-28T06:55:21.646Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-ad3d7652-S1/prepare-protected-rubygems-publication-for-the","wallMs":271646}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/package/ruby-registry-admission.spec.ts @2ff02a4
- review-log: approved by gpt-6-luna — verified at cf503b83e252, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 2/2: (1) In the owned review worktree, all 5/5 named specs passed (16 assertions): exact provenance/archive/SBOM/proof identity, altered gem and inventory rejection, wr… (2) bun run validate passed. Rehearsal of ruby/v0.1.3 from PR 97 returned verified-private-ruby-candidate with gem SHA 420d03ec…, SBOM SHA 6ae30067…, registryWrite… — Independent bounded review of the delivering merge cf503b83. The protected publish path stays opt-in, requires canonical main dispatch and certified owner authority, attests and rechecks the exact staged gem, and the local rehearsal and denial are read-only; no workflow was dispatched and no registry write was made.

## acceptance

- Run `bun test tools/scripts/package/ruby-registry-admission.spec.ts` with producer identity, archive substitution, and publication-scope denial cases.
- Run `bun run validate` and show a read-only rehearsal and a denied publishing route without write authorization.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T06:47:33.244Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-ad3d7652-all/protected-rubygems-publisher"}
