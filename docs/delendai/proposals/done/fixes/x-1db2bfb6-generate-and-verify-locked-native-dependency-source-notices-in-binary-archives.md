---
id: x-1db2bfb6
title: "Generate and verify locked native dependency source notices in binary archives"
kind: fix
status: done
type: proposal
track: product
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T11:49:27.096Z
shipped-in:
  - "eec335d65aa7dfecfa0b1ec979bd0094a2202a96"
---

# x-1db2bfb6 — Generate and verify locked native dependency source notices in binary archives

## goal

Let recipients identify and obtain the exact locked dependency sources selected by the native source-notice policy from slim TAR and npm worker archives. Use the same inventory when preparing and verifying offline npm registry candidates.

## why

The slim package writes a general third-party table and the npm worker carries the project license. H01 adds an external CSS tokenizer and introduces locked MPL-2.0 build dependencies cssparser, cssparser-macros and dtoa-short. The package should carry their exact verified source archives and preserve the original project LICENSE. Mozilla MPL 2.0 section 3.2 and FAQ Q8 describe source availability for executable distributions. https://www.mozilla.org/en-US/MPL/2.0/ and https://www.mozilla.org/en-US/MPL/2.0/FAQ/

## non-goals

- Change the project's BSD-3-Clause license or decide distribution compliance
- Publish any package, binary archive or release
- Change dependency versions, the CSS implementation, SDK source archives, or optional native selection behavior
- Claim an exhaustive SBOM or inventory of licenses outside this source-notice policy

## slices

- global_gate: none

### S1 — Build one notice and verified source inventory for native binary packages
- **Status**: done
- **Files**: `new:tools/scripts/package/native-notices.service.ts`, `new:tools/scripts/package/native-notices.spec.ts`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/npm-native-pack.script.ts`, `tools/scripts/package/registry-candidate.script.ts`, `libs/native/platform-package.service.ts`, `product/yampdf/bindings/ts/test/distribution.test.ts`
- **Gate**: e2e
- **Decisions**: Derive dependency identities from the host-target locked Cargo build graph, following normal and build edges and excluding dev-only edges. Select SPDX expressions containing MPL-2.0 in this slice. Resolve each exact registry name, version and source identity against Cargo.lock. Reuse Cargo's offline registry archive only after checksum verification and include the exact unmodified .crate source, matching LICENSE and generated human and machine inventories with stable relative paths. Reuse one generator for the default and signing slim TAR, the npm native-worker allowlist, and npm registry-candidate prepare, reuse and verification. Validate archive member bytes against the generated inventory before accepting them. Keep the project's LICENSE and SPDX metadata unchanged. Source references https://www.mozilla.org/en-US/MPL/2.0/#distribution-of-executable-form https://www.mozilla.org/en-US/MPL/2.0/FAQ/ and https://docs.rs/crate/cssparser/0.36.0/source/Cargo.toml.orig .
- acceptance:
  - "`bun test tools/scripts/package/native-notices.spec.ts tools/scripts/package/registry-candidate.spec.ts` proves deterministic exact identity, dev-only exclusion, generated offline sources, rejection of altered or extra native notice members, and byte equality of the archived project LICENSE using an isolated package fixture."
  - "`bun run package` exercises the default slim TAR producer and verifies generated inventory, root LICENSE and locked source bytes after packing. Apply the same check in the signing variant when its existing toolchain is available."
  - "`bun tools/scripts/package/npm-native-smoke.script.ts --retain-archives` proves the installed worker still runs and that the native npm tarball carries the exact generated members. On the host supported by the offline release toolbox, `bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` verifies a prepared registry candidate including the independently checked native archive source inventory."
  - "`bun run typecheck` and `bun run validate` exit 0. Keep native-worker artifact workflows-local, with no production publication."
- criterion-evidence: 1 fail tools/scripts/package/native-notices.spec.ts @5e87d1c
- ledger: {"activeMs":299638,"agent":"gpt-6.2-sol","at":"2026-12-13T11:56:19.638Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-1db2bfb6-S1/generate-and-verify-locked-native-dependency","wallMs":299638}
- shipped-in: `bc7b992245cb`
- criterion-evidence: 1 fail tools/scripts/package/native-notices.spec.ts @5e87d1c
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 fail tools/scripts/package/native-notices.spec.ts @5e87d1c
- criterion-evidence: 1 fail tools/scripts/package/native-notices.spec.ts @5e87d1c
- review-log: approved by gpt-6-luna — verified at eec335d65aa7, validate exit 0 and tests 24/25 claimed, no recorded run cited; acceptance 4/4: (1) Saved h01-native-notices-canonical-tests.log reports 24 pass, 1 skip, 0 fail (the unrelated Maven signing rehearsal is the only skip). Final native-notices.spe… (2) Saved local package proof under h01-packaging-0.10.0.f8d218f5.jAvEPVBZ records slim TAR yampdf-linux-x64-0.19.0-slim.tar.gz SHA-256 4e12d1a73db71ad0a17c19da7d0… (3) Saved verified-summary.json records retained Linux x64 glibc worker tarball SHA-256 669487f56e58778853f1f64e2abf24c56aa96fd7c2a1838b146f58daef73648c and same r… (4) Saved h01-native-notices-canonical-types.log and h01-native-notices-canonical-validate.log pass. All packaging/registry artifacts were local ignored-cache outp… — Approved for exact delivering merge eec335d65aa7dfecfa0b1ec979bd0094a2202a96. I reviewed the final source and saved exact-artifact receipts. Focused test report: 24 pass, 1 unrelated optional Maven rehearsal skip, 0 fail. Package artifacts/readbacks are local Linux x64 glibc evidence; the optional signing smoke uses synthetic authorities only. No package was published.

## acceptance

- `bun test tools/scripts/package/native-notices.spec.ts tools/scripts/package/registry-candidate.spec.ts` proves deterministic exact identity, dev-only exclusion, generated offline sources, rejection of altered or extra native notice members, and byte equality of the archived project LICENSE using an isolated package fixture.
- `bun run package` exercises the default slim TAR producer and verifies generated inventory, root LICENSE and locked source bytes after packing. Apply the same check in the signing variant when its existing toolchain is available.
- `bun tools/scripts/package/npm-native-smoke.script.ts --retain-archives` proves the installed worker still runs and that the native npm tarball carries the exact generated members. On the host supported by the offline release toolbox, `bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` verifies a prepared registry candidate including the independently checked native archive source inventory.
- `bun run typecheck` and `bun run validate` exit 0. Keep native-worker artifact workflows-local, with no production publication.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T11:49:32.494Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-1db2bfb6-all/work"}
