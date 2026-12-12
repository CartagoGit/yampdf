---
id: x-e3576ac5
title: "Fetch the pinned Jackson JAR from the Maven Central mirror"
kind: fix
status: done
type: proposal
track: ci
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T20:17:59.555Z
shipped-in:
  - "d20499b96148dd2de575c3584d2af001c7319904"
---

# x-e3576ac5 — Fetch the pinned Jackson JAR from the Maven Central mirror

## goal

Allow the single project toolbox to build when a hosted runner's shared egress hits Maven Central consumption limits.

## why

In GitHub run 48866161973 both Core and Preview stopped at the same Jackson download after five HTTP 429 responses. All three native PDF-only jobs succeeded. Google's published Maven Central mirror returned the exact pinned Jackson Core 3.1.9 SHA-256. See https://docs.cloud.google.com/docs/buildpacks/java and https://central.sonatype.org/faq/429-error/.

## non-goals

- Keep the Jackson version, expected SHA-256, license extraction and the single project toolbox unchanged. No registry publication or uploaded release assets.

## slices

- global_gate: none

### S1 — Download one pinned JAR from the published mirror
- **Status**: done
- **Files**: `docker/toolbox/Dockerfile`
- **Gate**: e2e
- **Decisions**: Use Google's documented Maven Central mirror for the canonical pinned Maven coordinate. Keep a single source, one toolbox and the existing checksum as the integrity decision. Avoid repeated downloads from the rate-limited direct shared endpoint.
- acceptance:
  - "`bun run toolbox build` builds the existing single project Dockerfile using the published mirror."
  - "The toolbox `sha256sum /opt/yampdf/java/jackson-core.jar` matches the existing pin; license and notice files are present. `bun test libs/native/java-toolchain.helper.spec.ts --bail` and `bun tools/scripts/package/java-sdk-smoke.script.ts --source` pass."
  - "`bun run validate` passes and the exact hosted Core and Preview suites pass the previously failing toolbox build step."
- criterion-evidence: 2 fail libs/native/java-toolchain.helper.spec.ts @eba827f
- ledger: {"activeMs":58225,"agent":"gpt-6.2-sol","at":"2026-12-11T20:21:21.225Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-e3576ac5-S1/build-toolbox-from-pinned-jackson-mirror","wallMs":58225}
- shipped-in: `de0425d92384`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 2 fail libs/native/java-toolchain.helper.spec.ts @eba827f
- review-log: approved by gpt-6-luna — verified at d20499b96148, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 3/3: (1) exact build log for d20499b96148dd2de575c3584d2af001c7319904 shows successful image build and Google mirror download. (2) exact build log reports `/opt/yampdf/java/jackson-core.jar: OK` and extracts LICENSE and NOTICE; helper tests are 1/1, Java source smoke reports ALL PASS (netw… (3) exact merge gate log declares and passes validation; exact hosted certification for d20499b96148dd2de575c3584d2af001c7319904 is success, including core-suite a… — Independent review passed at exact delivering merge d20499b96148dd2de575c3584d2af001c7319904 (stale proposal shipped-in marker de0425d92384 corrected by Delendai delivery history). Exact build, checksum/license, helper, Java source smoke, validate, and hosted Core/Preview evidence are recorded in .cache/yampdf/checkpoints/audit-2026-12-12/review-swarm/release/x-e3576ac5.json. No finish/publish.
- review-attribution: gpt-6.2-sol from commit d20499b96148 names refs/heads/wip/implement/gpt-6.2-sol/x-e3576ac5-S1/build-toolbox-from-pinned-jackson-mirror (d20499b96148dd2de575c3584d2af001c7319904), opened by gpt-6-luna

## acceptance

- `bun run toolbox build` builds the existing single project Dockerfile using the published mirror.
- The toolbox `sha256sum /opt/yampdf/java/jackson-core.jar` matches the existing pin; license and notice files are present. `bun test libs/native/java-toolchain.helper.spec.ts --bail` and `bun tools/scripts/package/java-sdk-smoke.script.ts --source` pass.
- `bun run validate` passes and the exact hosted Core and Preview suites pass the previously failing toolbox build step.
