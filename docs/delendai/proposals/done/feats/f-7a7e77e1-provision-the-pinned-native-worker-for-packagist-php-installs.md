---
id: f-7a7e77e1
title: "Provision the pinned native worker for Packagist PHP installs"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T19:47:01.708Z
shipped-in:
  - "528193553d66"
---

# f-7a7e77e1 — Provision the pinned native worker for Packagist PHP installs

## goal

Make the PHP binding work from an ordinary Packagist installation on its first PDF operation by provisioning the exact compatible YamPdf release worker without consumer setup.

## why

The PHP Composer package currently resolves only a workspace-built worker or explicit YAMPDF_WORKER. An ordinary Composer source install has neither. The public PHP source archive already contains the canonical repository worker manifest inputs and the release publishes exact per-target assets. The PHP binding should resolve one supported target, download only the worker named by the packaged canonical manifest on first operation, validate its exact size and SHA-256, and cache it atomically. It must remain import-safe, work offline with a verified warm cache, and fail closed for offline misses, unsupported targets, incompatible core ABI, invalid cache entries, or unsafe redirects.

## non-goals

- Do not change root Composer metadata, consumer repository configuration, Composer scripts, PHP platform requirements, package publication, or release assets.
- Do not add an unpinned worker URL, download a worker manifest at runtime, accept unverified bytes, or require a nonstandard PHP extension.
- Do not change the explicit YAMPDF_WORKER override or development workspace worker behavior.
- Do not edit docs/distribution.md, which is owned by a separate Composer distribution slice.

## slices

- global_gate: none

### S1 — Provision the exact packaged worker on first operation
- **Status**: done
- **Files**: `product/yampdf/bindings/php/src/Client.php`, `new:product/yampdf/bindings/php/src/WorkerProvisionService.php`, `new:product/yampdf/bindings/php/src/worker-assets.json`, `new:product/yampdf/bindings/php/tests/worker-provision.php`, `product/yampdf/bindings/php/tests/contract.php`
- **Gate**: e2e
- **Decisions**: Embed the byte-identical canonical worker-assets.json from the certified v0.27.0 release bundle, which publishes core 0.11.2 currently used by PHP. Keep existing explicit and development worker behavior. Only an installed client without a worker resolves the certified worker during its first call. Verify the supported target, official release origin, bounded download and cache integrity, and support verified offline reuse. Use the existing toolbox and local Composer package-root rehearsal.
- acceptance:
  - "Run `php product/yampdf/bindings/php/tests/worker-provision.php` in the offline toolbox with the verified v0.27.0 native worker and check lazy initialization, supported targets, locked caches, invalid bytes and explicit precedence."
  - "Run `bun tools/scripts/bindings/test-bindings.script.ts php` with the exact native worker and pinned Chrome, plus a Composer local-path installation that merges and inspects a real two-page PDF on a cold first call and in a new container with no network."
  - "Run `sha256sum product/yampdf/bindings/php/src/worker-assets.json` and compare against the certified v0.27.0 release checksum. Run `bun run validate`."
- ledger: {"activeMs":558645,"agent":"gpt-6-luna","at":"2026-12-15T03:07:37.645Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-7a7e77e1-S1-G2/php-packagist-auto-worker","wallMs":558645}
- shipped-in: `528193553d66`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 528193553d66, validate exit 0 and tests 205/205 claimed, no recorded run cited; acceptance 3/3: (1) Ran it once in the review worktree inside yampdf-toolbox:latest with --network=none: exit 0, "PHP worker provisioning contract: ALL PASS" with 18 individual ok… (2) Ran it once in the review worktree after building the native worker there (cargo build --release --locked --offline --bin yampdf-worker, exit 0): the script pr… (3) Ran sha256sum once in the review worktree: 60676d74b08a11c0158184db9118f27de32c81ca1dc3acb9c82ff90bd6f23f9f product/yampdf/bindings/php/src/worker-assets.json.… — delivery 528193553d66 judged on its own tree; provisioning contract ALL PASS offline, PHP bindings ALL PASS with the real worker and pinned Chrome 158.0.8127.107, Composer local-path rehearsal merged and inspected a real two-page PDF offline, embedded worker-assets.json matches the certified v0.27.0 release checksum byte for byte

## acceptance

- Run `php product/yampdf/bindings/php/tests/worker-provision.php` in the offline toolbox with the verified v0.27.0 native worker and check lazy initialization, supported targets, locked caches, invalid bytes and explicit precedence.
- Run `bun tools/scripts/bindings/test-bindings.script.ts php` with the exact native worker and pinned Chrome, plus a Composer local-path installation that merges and inspects a real two-page PDF on a cold first call and in a new container with no network.
- Run `sha256sum product/yampdf/bindings/php/src/worker-assets.json` and compare against the certified v0.27.0 release checksum. Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T19:47:06.528Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-7a7e77e1-all-G2/php-packagist-auto-worker"}
