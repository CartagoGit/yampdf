---
id: x-9a9f3d73
title: "Package and install real slim alpha and beta artifacts"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T14:56:32.075Z
shipped-in:
  - "953aae646c483eee16bc63212cae7c6cdfa403ea"
---

# x-9a9f3d73 — Package and install real slim alpha and beta artifacts

## goal

Allow the exact Release Engine alpha and beta identities to pass slim Java/core archive validation and install through the same artifact path as numeric versions.

## why

The audit identifies two numeric-only Java/core guards in tools/scripts/package/build-package.script.ts. The current 0.20.0 pre-alpha numeric archive cannot exercise this. Release Engine opt-in prerelease preparation already exists under f-9781e4af, so preserve that authority and fix the archive path independently.

## non-goals

- Publish any Git tag or registry package while rehearsing
- Replace Java's source SNAPSHOT POM
- Accept arbitrary noncanonical or newline-containing version strings

## slices

- global_gate: none

### S1 — Use the canonical version parser in the archive builder and certify real candidates
- **Status**: done
- **Files**: `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/release-metadata.service.ts`, `tools/scripts/package/release-metadata.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse the Release Engine version parser for exact archive and Java/core version fields while keeping the source POM SNAPSHOT requirement. Prepare alpha against the real current pre-alpha ledger. Prepare beta in a separate disposable fixture with a locally recorded synthetic alpha and no remote; the real pre-alpha lifecycle must refuse a direct beta. Package both with the one toolbox, install their exact artifacts outside the source checkout, and check worker/core, Java and SDK metadata projections and actual PDF smoke. Preserve ordinary numeric pre-alpha and reject malformed or mismatched identities.
- acceptance:
  - "`bun test tools/scripts/package/release-metadata.spec.ts --bail` verifies accepted canonical alpha/beta versions and rejected malformed/mismatched values."
  - "`bun run package` and `bun run smoke` pass for separately prepared alpha and beta candidates in isolated checkouts, preserving numeric package behavior."
  - "`bun run typecheck` and `bun run validate` exit 0."
- ledger: {"activeMs":3559707,"agent":"gpt-6-luna","at":"2026-12-13T18:36:36.707Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-9a9f3d73-all/slim-prerelease-archives","wallMs":13191707}
- shipped-in: `a0bed6013e9b`
- criterion-evidence: 1 pass tools/scripts/package/release-metadata.spec.ts @19b1c0d
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass tools/scripts/package/release-metadata.spec.ts @19b1c0d
- review-log: approved by gpt-5.6-luna — verified at 953aae646c48, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 3/3: (1) Exact command ran in isolated review worktree: 2 tests passed, 0 failed, 16 expectations. The spec accepts stable/alpha/beta and rejects malformed, newline, SN… (2) Retained post-css-release-preparation alpha receipts show 0.21.0-alpha.1 archive identity, Java manifest verification, source POM SNAPSHOT, install + MCP smoke… (3) bun run typecheck exited 0 in the isolated review worktree; bun run validate exited 0 with validate: PASS. — Independent approval staged for delivered merge 953aae646c483eee16bc63212cae7c6cdfa403ea. Exact metadata spec ran 2/2; typecheck and validate passed. Retained receipts cover real alpha 0.21.0-alpha.1 packaging/install/MCP/CSS smoke, separately prepared recorded-alpha beta 0.22.0-beta.1 archive with Java identity and full install/MCP smoke, and the already-built numeric archive path. The current real lifecycle direct-beta rehearsal is explicitly refused before preparation, as required by Release Engine policy. Scope remains canonical parser admission and does not alter source-POM SNAPSHOT policy or publish artifacts.
- review-attribution: gpt-6-luna from commit 953aae646c48 names refs/heads/wip/create/gpt-6-luna/x-9a9f3d73-all/slim-prerelease-archives (953aae646c483eee16bc63212cae7c6cdfa403ea), opened by gpt-5.6-luna

## acceptance

- `bun test tools/scripts/package/release-metadata.spec.ts --bail` verifies accepted canonical alpha/beta versions and rejected malformed/mismatched values.
- `bun run package` and `bun run smoke` pass for separately prepared alpha and beta candidates in isolated checkouts, preserving numeric package behavior.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T14:56:43.520Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-9a9f3d73-all/slim-prerelease-archives"}
