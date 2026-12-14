---
id: f-7a7e77e1
title: "Provision the pinned native worker for Packagist PHP installs"
kind: feat
status: ready
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T19:47:01.708Z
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
- **Status**: pending
- **Files**: `product/yampdf/bindings/php/src/Client.php`, `new:product/yampdf/bindings/php/src/WorkerProvisionService.php`, `new:product/yampdf/bindings/php/src/worker-assets.json`, `new:product/yampdf/bindings/php/tests/worker-provision.php`
- **Gate**: e2e
- **Decisions**: Embed the byte-identical canonical worker-assets.json from the exact published public v0.27.0 release bundle, after verifying the annotated tag, peeled revision, core 0.11.2 identity, release asset digests, and SHA256SUMS. Do not maintain a PHP-specific digest table or fetch metadata at runtime. Reject a manifest whose release coreVersion differs from VersionConstant::CORE_VERSION. Resolve an explicit YAMPDF_WORKER first and preserve built/local workspace worker resolution for a real checkout. A Composer-installed source archive uses the pinned package manifest and provisioner only when no local worker or override exists. Download only the exact manifest asset for the detected supported OS, architecture, and Linux libc. Require HTTPS, constrain redirects to the official release asset hosts, bound time and bytes, verify exact size and SHA-256, and atomically activate a private per-user cache entry under a version/digest-specific path. YAMPDF_WORKER_CACHE selects the cache root; YAMPDF_OFFLINE prevents network access, permits a verified warm hit, and fails closed on a cold miss. Do not execute downloads or worker resolution while loading PHP files or running Composer. Keep PHP >=8.0 as the only required platform dependency. When HTTPS streams are unavailable, fail with an actionable ENGINE_UNAVAILABLE error rather than adding an extension requirement or fallback.
- acceptance:
  - "`docker run --rm -v <repo>:/work -w /work -e YAMPDF_WORKER=/work/core/target/release/yampdf-worker yampdf-toolbox php product/yampdf/bindings/php/tests/worker-provision.php` passes deterministic synthetic target, manifest, offline, cache corruption, explicit override, and development-worker precedence checks without external network access."
  - "`bun tools/scripts/bindings/test-bindings.script.ts php` passes using the exact public v0.27.0 worker for core 0.11.2 and managed engine, and the PHP installed-source fixture proves ordinary Composer package-root resolution selects the pinned provisioner without YAMPDF_WORKER or a workspace binary."
  - "`bun run validate` passes and verifies the packaged manifest is byte-identical to the exact public v0.27.0 worker-assets.json whose bundle asset digest and sizes match the published GitHub API metadata and SHA256SUMS."

## acceptance

- `docker run --rm -v <repo>:/work -w /work -e YAMPDF_WORKER=/work/core/target/release/yampdf-worker yampdf-toolbox php product/yampdf/bindings/php/tests/worker-provision.php` passes deterministic synthetic target, manifest, offline, cache corruption, explicit override, and development-worker precedence checks without external network access.
- `bun tools/scripts/bindings/test-bindings.script.ts php` passes using the exact public v0.27.0 worker for core 0.11.2 and managed engine, and the PHP installed-source fixture proves ordinary Composer package-root resolution selects the pinned provisioner without YAMPDF_WORKER or a workspace binary.
- `bun run validate` passes and verifies the packaged manifest is byte-identical to the exact public v0.27.0 worker-assets.json whose bundle asset digest and sizes match the published GitHub API metadata and SHA256SUMS.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T19:47:06.528Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-7a7e77e1-all-G2/php-packagist-auto-worker"}
