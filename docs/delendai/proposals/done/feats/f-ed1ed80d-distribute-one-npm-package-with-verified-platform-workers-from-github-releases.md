---
id: f-ed1ed80d
title: "Distribute one npm package with verified platform workers from GitHub Releases"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.22
createdAt: 2026-12-13T20:00:18.670Z
shipped-in:
  - "6555bfde0f0e0b4abbe726f557b7d6048f7b0347"
  - "a8d3be9e3edf212ae07a9814096203154c9fdb42"
  - "5107eb033421cfb7ef00122041be1a8a232f0e5e"
---

# f-ed1ed80d — Distribute one npm package with verified platform workers from GitHub Releases

## goal

Install only the yampdf npm package and provision the exact worker for the consumer's OS, CPU and libc on first use, with a reproducible offline path.

## why

The owner chose one npm package. The v0.20.1 SDK uses eight platform npm names. A versioned platform worker artifact can be shared across language consumers while keeping npm account setup and publication limited to yampdf.

## non-goals

- Publish any package or upload actual assets without owner authorization
- Add installation scripts, network activity on import, a mandatory globally installed CLI or an always-running service
- Change public synchronous APIs or silently claim untested platform support

## slices

- global_gate: none

### S1 — Define the pinned worker asset manifest and deterministic offline preparation
- **Status**: done
- **Files**: `new:libs/native/worker-assets.service.ts`, `new:libs/native/worker-assets.spec.ts`, `new:tools/scripts/package/worker-assets.script.ts`
- **Gate**: type
- **Decisions**: Use one manifest schema keyed by existing nativePlatformTargets, carrying exact annotated project tag, certified commit, core version, and per-target byte length and SHA-256. Derive canonical asset filenames and GitHub URLs from those identities instead of taking free-form URLs from a manifest. Use raw executables with platform-specific safe names and produce a deterministic offline staging folder from an explicit map of target archives already verified by release tooling. Reject unknown, duplicate, incomplete, nonmatching and malformed target descriptors and case-insensitive collisions. Runtime tests may parse a partial fixture only when the production generator remains strict about coverage. Asset and package publishing are separate operator actions.
- acceptance:
  - "`bun test libs/native/worker-assets.spec.ts --bail` proves deterministic output, exact target coverage, platform names, digest and size validation, candidate identity and one canonical URL per target."
  - "`bun tools/scripts/package/worker-assets.script.ts --help`, `bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 pass libs/native/worker-assets.spec.ts @26ecb86
- ledger: {"activeMs":64285,"agent":"gpt-6-luna","at":"2026-12-13T20:05:57.285Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-ed1ed80d-S1/pin-native-worker-assets","wallMs":64285}
- shipped-in: `6555bfde0f0e`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- criterion-evidence: 1 pass libs/native/worker-assets.spec.ts @26ecb86
- review-log: approved by deepseek-v4.1-flash — verified at 6555bfde0f0e, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) Ran once; exit 0, 3 passed, 0 failed, 17 assertions. (2) help exit 0 printing usage; typecheck exit 0; validate: PASS. — Approved f-ed1ed80d S1 at 6555bfde0f0e: worker-assets spec 3/3, CLI help, typecheck and validate all pass.
- review-attribution: gpt-6-luna from commit 6555bfde0f0e names refs/heads/wip/implement/gpt-6-luna/f-ed1ed80d-S1/pin-native-worker-assets (6555bfde0f0e0b4abbe726f557b7d6048f7b0347), opened by deepseek-v4.1-flash

### S2 — Provision the matching worker on first operation with offline and explicit paths
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `product/yampdf/bindings/ts/src/client.service.ts`, `new:product/yampdf/bindings/ts/src/worker-download.service.ts`, `new:product/yampdf/bindings/ts/src/worker-provision.script.ts`, `new:product/yampdf/bindings/ts/test/worker-provision.spec.ts`, `product/yampdf/bindings/ts/package.json`, `tools/scripts/package/build-ts-binding.script.ts`
- **Gate**: type
- **Decisions**: Retain explicit YAMPDF_WORKER, supported workspace/slim and legacy installed-worker paths. Read an embedded version-locked manifest only when resolving a worker. For a cold packaged path use a bounded installer, with a single implementation invoked asynchronously or in a bounded child for synchronous APIs. Verify SHA-256 and length before atomic cache publication, verify cached bytes before use, admit only GitHub's documented release download destinations, ignore network when offline and keep local cache paths independent of credentials and npm installation directories. Export the same installer via a package bin for explicit provisioning. No worker discovery fetches on import.
- acceptance:
  - "`bun test product/yampdf/bindings/ts/test/worker-provision.spec.ts --bail` proves correct platform and current version, digest/length failure, redirects, offline and explicit overrides, cache reuse, timeout, concurrent installs, and preservation of synchronous calls."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 pass product/yampdf/bindings/ts/test/worker-provision.spec.ts @75d61ab
- ledger: {"activeMs":43530,"agent":"gpt-6-luna","at":"2026-12-13T20:16:41.530Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-ed1ed80d-S2/provision-matching-worker-on-first-use","wallMs":43530}
- shipped-in: `20ea9c470daf`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- criterion-evidence: 1 pass product/yampdf/bindings/ts/test/worker-provision.spec.ts @75d61ab
- review-log: approved by deepseek-v4.1-flash — verified at a8d3be9e3edf, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 2/2: (1) Ran once at the current delivery; exit 0, 8 passed, 0 failed, including timeout/cancellation with no partial cache file. (2) typecheck exit 0; validate: PASS. — Approved f-ed1ed80d S2 at the current delivery a8d3be9e3edf (which includes the earlier 20ea9c470daf): worker-provision 8/8, typecheck and validate pass.
- review-attribution: gpt-6-luna from commit a8d3be9e3edf names refs/heads/wip/implement/gpt-6-luna/f-ed1ed80d-S3/stage-one-certified-npm-package (a8d3be9e3edf212ae07a9814096203154c9fdb42), opened by deepseek-v4.1-flash

### S3 — Stage only the npm SDK and verify clean installs across supported targets
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `tools/scripts/package/npm-native-pack.script.ts`, `tools/scripts/package/npm-native-smoke.script.ts`, `tools/scripts/package/npm-native-registry-smoke.script.ts`, `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/release/engine/native_dependencies.service.ts`, `tools/scripts/release/engine/project-changelog.service.ts`, `tools/scripts/release/engine/prepare.script.ts`, `product/yampdf/bindings/ts/test/distribution.test.ts`, `.github/workflows/native-consumer.yml`, `docs/distribution.md`, `bun.lock`, `tools/scripts/release/engine/compatibility.script.ts`, `tools/scripts/release/engine/tests/compatibility.spec.ts`, `tools/scripts/package/consumer-runtime-profiles.script.ts`, `tools/scripts/package/consumer-runtime-smoke.script.ts`, `tools/scripts/package/managed-renderer-smoke.script.ts`, `product/yampdf/bindings/ts/package.json`, `.github/workflows/registry-candidate.yml`, `new:tools/scripts/package/npm-worker-input.service.ts`, `package.json`, `product/yampdf/bindings/ts/README.md`
- **Gate**: type
- **Decisions**: Replace the old registry-facing package inventory with one SDK archive containing the certified asset manifest. Preserve historical release plan and changelog comparisons for the old layout while ensuring future version preparation does not restore worker optional dependencies. Stage and verify per-host workers independently of npm, validate actual Node npm and Bun installs with scripts disabled, renderer provisioned separately and at least one real PDF operation. Authenticate public GitHub assets before allowing the first npm live version, through a separately owner-authorized workflow. Document operator staging and distinguish native generation from installation-only evidence.
- acceptance:
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` verifies the installed SDK has a single registry identity, uses one correct asset, remains operable offline after provisioning and generates a valid PDF with the matching worker."
  - "`bun run typecheck` and `bun run validate` exit 0, and the native consumer workflow exercises the declared representative platform matrix."
- ledger: {"activeMs":622323,"agent":"gpt-6-luna","at":"2026-12-13T20:28:57.323Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-ed1ed80d-S3/stage-one-certified-npm-package","wallMs":622323}
- shipped-in: `a8d3be9e3edf`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — verified at 5107eb033421, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Ran once at this delivery; exit 0, result passed: coreVersion 0.10.2, four consumer formats including ESM warm offline, onePageCount 1 and mergedPages 2 in eac… (2) typecheck exit 0 and validate: PASS. native-consumer.yml declares linux-x64, linux-arm64, macos-arm64, macos-x64 npm/managed-renderer jobs plus windows-rendere… — Approved f-ed1ed80d S3 at the current delivery 5107eb033421: npm native smoke passed with offline reuse and no residual worker; typecheck/validate pass and the native consumer matrix is exercised hosted. The musl proof failure in worker-artifacts is S4's, not this slice's.
- review-attribution: gpt-6-luna from commit 5107eb033421 names refs/heads/wip/implement/gpt-6-luna/f-ed1ed80d-S4/certify-native-worker-matrix (5107eb033421cfb7ef00122041be1a8a232f0e5e), opened by deepseek-v4.1-flash

### S4 — Certify the eight release workers from their native build targets
- **Status**: done
- **DependsOn**: [S3]
- **Files**: `new:.github/workflows/worker-artifacts.yml`, `new:tools/scripts/package/worker-artifacts.script.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Produce only expiring Actions artifacts. Verify the exact annotated project tag and certified TypeScript promotion first. Build on native CPU runners for Linux x64 and arm64 with glibc and musl, macOS x64 and arm64, and Windows x64 and arm64. Execute each built worker on matching OS and CPU and measure real PDF inspect output. Establish the Linux musl static-link and documented glibc ABI baseline explicitly. Assemble only complete, consistent receipts and use the existing immutable worker asset manifest staging. Keep licensed third-party notices and exact hashes with the certified artifacts. Asset attachment and npm stage approval are separate owner actions.
- acceptance:
  - "`bun tools/scripts/package/worker-artifacts.script.ts --help` and `bun run typecheck` exit 0."
  - "The worker-artifacts workflow certifies the promoted source, runs native PDF inspection for exactly eight platform targets, and uploads a complete Actions bundle containing the canonical manifest, binary hashes and build receipts."
- ledger: {"activeMs":62771,"agent":"gpt-6-luna","at":"2026-12-13T20:34:45.771Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-ed1ed80d-S4/certify-native-worker-matrix","wallMs":62771}
- shipped-in: `5dea0f4794ad`
- review-state: delegated
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- follow-up: f-6cd1c701
- review-log: requested_changes by deepseek-v4.1-flash — S4 does not satisfy its hosted certification criterion: the eight-target matrix ran but the linux-x64-musl proof failed, so no bundle was assembled or uploaded.; unmet: The worker-artifacts workflow certifies the promoted source, runs native PDF inspection for exactly eight platform targets, and uploads a complete Actions bundle containing the canonical manifest, binary hashes and build receipts. => Hosted run 49160853245 at 5107eb033421 concluded failure. certify-source succeeded and 7 of 8 build-worker jobs succeeded, but build-worker (linux-x64-musl, x86_64-unknown-linux-musl) failed at the step Record native worker proof, so assemble-artifacts was skipped and no complete Actions bundle with the canonical manifest, binary hashes and build receipts was produced. A later run at 8782bcee succeeded, but it is not this slice's delivered commit.
- review-attribution: gpt-6-luna from commit 5107eb033421 names refs/heads/wip/implement/gpt-6-luna/f-ed1ed80d-S4/certify-native-worker-matrix (5107eb033421cfb7ef00122041be1a8a232f0e5e), opened by deepseek-v4.1-flash

## acceptance

- `bun test libs/native/worker-assets.spec.ts --bail` proves deterministic output, exact target coverage, platform names, digest and size validation, candidate identity and one canonical URL per target.
- `bun tools/scripts/package/worker-assets.script.ts --help`, `bun run typecheck` and `bun run validate` exit 0.
- `bun test product/yampdf/bindings/ts/test/worker-provision.spec.ts --bail` proves correct platform and current version, digest/length failure, redirects, offline and explicit overrides, cache reuse, timeout, concurrent installs, and preservation of synchronous calls.
- `bun run typecheck` and `bun run validate` exit 0.
- `bun tools/scripts/package/npm-native-smoke.script.ts` verifies the installed SDK has a single registry identity, uses one correct asset, remains operable offline after provisioning and generates a valid PDF with the matching worker.
- `bun run typecheck` and `bun run validate` exit 0, and the native consumer workflow exercises the declared representative platform matrix.
- `bun tools/scripts/package/worker-artifacts.script.ts --help` and `bun run typecheck` exit 0.
- The worker-artifacts workflow certifies the promoted source, runs native PDF inspection for exactly eight platform targets, and uploads a complete Actions bundle containing the canonical manifest, binary hashes and build receipts.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T20:00:23.209Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-ed1ed80d-all/work"}
