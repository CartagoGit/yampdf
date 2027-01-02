---
id: f-f88abb01
title: "Provision the verified native worker for an installed Python wheel"
kind: feat
status: done
type: proposal
track: product
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T21:06:13.488Z
shipped-in:
  - "ff6c31b3e53273153c982fef0bf2b2e348740284"
---

# f-f88abb01 — Provision the verified native worker for an installed Python wheel

## goal

Allow a clean installation of the certified YamPdf Python wheel to run its first supported PDF operation without a source checkout, compiler or worker override.

## why

A wheel built from the 0.32 candidate imports successfully but fails at its first operation without a separately supplied worker. The current rehearsals inject a compiled worker. The same certified release already provides platform-specific workers and a manifest used for the npm package.

## non-goals

- Publish to PyPI or alter another registry or language SDK.
- Download on import, bundle workers for other platforms, or install the rendering browser implicitly.
- Enable platforms or runtime versions beyond the documented compatibility evidence.

## slices

- global_gate: none

### S1 — Prepare, install and verify one platform worker from the certified manifest
- **Status**: done
- **DependsOn**: [x-ebc012db S1]
- **Files**: `product/yampdf/bindings/python/src/yampdf/client.py`, `new:product/yampdf/bindings/python/src/yampdf/worker_assets.py`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/capability.json`, `product/yampdf/bindings/python/README.md`, `new:product/yampdf/bindings/python/tests/test_worker_assets.py`, `tools/scripts/package/registry-candidate.script.ts`, `.github/workflows/registry-candidate.yml`, `libs/native/worker-assets.service.ts`, `tools/scripts/package/preview-sdk-proof.service.ts`
- **Gate**: e2e
- **Decisions**: Package the exact validated worker-assets manifest as wheel data from the existing release candidate inputs. Select OS, CPU and Linux libc using stdlib-compatible logic tied to the manifest targets. Preserve the explicit local worker override, and support verified cache reuse and an offline miss through the established YAMPDF_OFFLINE and worker cache configuration. Fetch one approved GitHub Release asset on first use in a packaged installation. Validate source version and platform provenance, received size and SHA-256 before atomic cache publication, and never execute a partial, unavailable or mismatched asset. Keep repository development behavior and Python's current compatibility floor. Document the browser requirement separately for HTML rendering and qualify every platform claim against actual evidence.
- acceptance:
  - "Run `python3 -m unittest discover -s product/yampdf/bindings/python/tests -p test_worker_assets.py`. Prove platform matching, an installed path with no compiler or implicit PATH lookup, cache reuse, bounded download, integrity and partial failure handling, explicit override and offline behavior."
  - "Run `bun run validate`. Rehearse the exact candidate wheel with an isolated venv and no worker override through registry-candidate workflow. Enforce package manifest inclusion and digest equality, compare the selected artifact against the protected release receipt, and execute independently inspected PDF output with that artifact. Install from local bytes or GitHub Release assets as permitted, without PyPI publication."
  - "Run `python3 -m unittest discover -s product/yampdf/bindings/python/tests -p test_contract.py` with the managed fixture. Preserve existing explicitly configured worker and previously supported jobs. Report which OS, architecture, libc and Python runtimes were actually exercised."
- ledger: {"activeMs":1118323,"agent":"gpt-6.2-sol","at":"2026-12-15T21:45:21.323Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-f88abb01-S1/provision-the-verified-native-worker-for-an","wallMs":1118323}
- shipped-in: `ab5c90e4d200`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at ff6c31b3e532, validate exit 0 and tests 45/45 claimed, no recorded run cited; acceptance 3/3: (1) test_worker_assets.py passed 11 tests; focused preview/receipt evidence shows Python package/cross-contract coverage, gate failure traced to unrelated missing … (2) installed exact wheel offline in isolated Python 3.11.2 venv; verified official worker manifest/build hash and no override/cache miss behavior; generated four … (3) test_contract.py passed 34 tests on managed official worker and Chrome fixture; bun run validate passed — Approved on slice criteria. Linux x64 glibc, Python 3.11.2 exercised. The shared gate had a known unrelated .NET dotnet receipt failure in preview-sdk-proof.spec.ts; does not implicate this Python slice. Contract suite optional lifetime test skipped.,

## acceptance

- Run `python3 -m unittest discover -s product/yampdf/bindings/python/tests -p test_worker_assets.py`. Prove platform matching, an installed path with no compiler or implicit PATH lookup, cache reuse, bounded download, integrity and partial failure handling, explicit override and offline behavior.
- Run `bun run validate`. Rehearse the exact candidate wheel with an isolated venv and no worker override through registry-candidate workflow. Enforce package manifest inclusion and digest equality, compare the selected artifact against the protected release receipt, and execute independently inspected PDF output with that artifact. Install from local bytes or GitHub Release assets as permitted, without PyPI publication.
- Run `python3 -m unittest discover -s product/yampdf/bindings/python/tests -p test_contract.py` with the managed fixture. Preserve existing explicitly configured worker and previously supported jobs. Report which OS, architecture, libc and Python runtimes were actually exercised.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T21:06:23.647Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-f88abb01-all/work"}
