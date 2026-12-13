---
id: c-257c5d4a
title: "Refresh and maintain the pinned toolbox dependencies"
kind: chore
status: done
type: proposal
track: security
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T18:08:39.383Z
shipped-in:
  - "5656acfbcd3a4c4f9cd5826c3a118066700c1093"
---

# c-257c5d4a — Refresh and maintain the pinned toolbox dependencies

## goal

Keep the single YamPdf toolbox tied to reviewable, current dependency releases and add its Debian image to regular Dependabot maintenance.

## why

Dependabot currently ignores the only Dockerfile and the Debian base reference is mutable. Node.js 22.13.0 and pypdf 5.1.0 predate upstream defensive updates for their supported lines.

## non-goals

- Keep the Debian bookworm compatibility target, one Dockerfile and one build path. Preserve the supported minimum versions for SDK consumers. No registry or deployment changes.

## slices

- global_gate: none

### S1 — Build the toolbox with pinned base and security-maintained runtimes
- **Status**: done
- **Files**: `.github/dependabot.yml`, `docker/toolbox/Dockerfile`, `docker/toolbox/README.md`, `tools/scripts/toolbox/toolbox.script.ts`
- **Gate**: e2e
- **Decisions**: Pin the locally verified official Debian image index used by the current toolbox and keep one weekly Docker updater for /docker/toolbox. Manage the root bun.lock through the native Bun ecosystem and retain npm updates for the standalone TS package. Update Node 22.24.0 and pypdf 7.3.1 with upstream integrity pins, preserving consumer version floors. Use YAMPDF_TOOLBOX_IMAGE consistently for the same build and runner so a candidate can be tested locally without pushing or changing the default image tag.
- acceptance:
  - "`docker manifest inspect --verbose` verifies the declared Debian digest has the expected Linux amd64 platform, and `docker image inspect` resolves the same local platform image ID before and after the pin."
  - "`bun run validate` passes and the Dependabot YAML parses with exactly one Docker ecosystem entry scoped to `/docker/toolbox`."
  - "`bun run toolbox build` verifies both artifact checksums and a local instance reports the pinned Node and pypdf versions."
  - "`bun run test:fixtures` and `bun run validate` pass and a representative worker-backed archive or runtime smoke works through the updated toolbox."
  - "`YAMPDF_TOOLBOX_IMAGE=yampdf-toolbox:security-verify-c257c5d4a bun run toolbox build` uses the ordinary build path and exact pinned Sass/Jackson metadata. The combined build image ID must match the one used for the offline compose, Java and projection checks without changing the existing local default toolbox tag."
- ledger: {"activeMs":72304,"agent":"gpt-6.2-sol","at":"2026-12-11T19:15:34.304Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-257c5d4a-S1/refresh-pinned-toolbox","wallMs":72304}
- shipped-in: `4ad79d7a6eec`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 5656acfbcd3a, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 5/5: (1) The pinned Debian manifest contains linux/amd64; default and security candidate both inspect to sha256:f77b99c542923baa5f381ae67211cd238134b89048fc17ff0c2eabe0… (2) bun run validate passed and a Bun parse/assert found exactly 1 Docker entry at /docker/toolbox. (3) The default build completed; the image reports Node v22.24.0 and pypdf 7.3.1. (4) The rerun passed 7/7 fixtures with 0 owned orphans; validate passed; Node in the candidate toolbox rendered 1 page and merged 2 pages through the packaged work… (5) Candidate build passed and shared the default ID f77b99c; Sass 1.108.2, Jackson 3.1.9/SHA-256 dc6e0d..., pypdf compose+qpdf, Node worker, and Sass/Java runtime… — Verified the delivering merge in the review worktree. Docker manifest amd64, default/candidate image identity, pinned runtime versions, one Dependabot Docker entry, validate, 7/7 fixtures, candidate Node worker render/merge, pypdf compose/qpdf, Sass and Jackson loading all passed.
- review-attribution: gpt-6.2-sol from commit 5656acfbcd3a names refs/heads/wip/implement/gpt-6.2-sol/c-257c5d4a-S1/refresh-pinned-toolbox (5656acfbcd3a4c4f9cd5826c3a118066700c1093), opened by mai-code-2

## acceptance

- `docker manifest inspect --verbose` verifies the declared Debian digest has the expected Linux amd64 platform, and `docker image inspect` resolves the same local platform image ID before and after the pin.
- `bun run validate` passes and the Dependabot YAML parses with exactly one Docker ecosystem entry scoped to `/docker/toolbox`.
- `bun run toolbox build` verifies both artifact checksums and a local instance reports the pinned Node and pypdf versions.
- `bun run test:fixtures` and `bun run validate` pass and a representative worker-backed archive or runtime smoke works through the updated toolbox.
- `YAMPDF_TOOLBOX_IMAGE=yampdf-toolbox:security-verify-c257c5d4a bun run toolbox build` uses the ordinary build path and exact pinned Sass/Jackson metadata. The combined build image ID must match the one used for the offline compose, Java and projection checks without changing the existing local default toolbox tag.
