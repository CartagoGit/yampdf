---
id: x-1db2bfb6
title: "Generate and verify locked native dependency source notices in binary archives"
kind: fix
status: review
type: proposal
track: product
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T11:49:27.096Z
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
- **Status**: review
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
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 fail tools/scripts/package/native-notices.spec.ts @5e87d1c

## acceptance

- `bun test tools/scripts/package/native-notices.spec.ts tools/scripts/package/registry-candidate.spec.ts` proves deterministic exact identity, dev-only exclusion, generated offline sources, rejection of altered or extra native notice members, and byte equality of the archived project LICENSE using an isolated package fixture.
- `bun run package` exercises the default slim TAR producer and verifies generated inventory, root LICENSE and locked source bytes after packing. Apply the same check in the signing variant when its existing toolchain is available.
- `bun tools/scripts/package/npm-native-smoke.script.ts --retain-archives` proves the installed worker still runs and that the native npm tarball carries the exact generated members. On the host supported by the offline release toolbox, `bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` verifies a prepared registry candidate including the independently checked native archive source inventory.
- `bun run typecheck` and `bun run validate` exit 0. Keep native-worker artifact workflows-local, with no production publication.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T11:49:32.494Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-1db2bfb6-all/work"}
