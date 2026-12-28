---
id: x-52f71d9c
title: "Ship Python SPDX package metadata while retaining Python 3.8 source installs"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T05:12:37.092Z
shipped-in:
  - "5c52f235b1538303b2313fcb24e78375f9b7946e"
---

# x-52f71d9c — Ship Python SPDX package metadata while retaining Python 3.8 source installs

## goal

Keep Python wheel and source builds ready for distribution with standards-based BSD-3-Clause metadata, canonical license bytes and the existing Python 3.8 runtime floor.

## why

The exact-source archive rehearsal reproduced the setuptools deprecation of the project.license table with a removal deadline. Setuptools 77.0.3 implements SPDX metadata but requires Python 3.9. flit-core 4.2.0 supports PEP 639 and is available for Python 3.8. See https://pypi.org/project/setuptools/77.0.3/, https://pypi.org/project/flit-core/4.2.0/ and https://flit.pypa.io/en/stable/history.html#version-3-11.

## non-goals

- Keep the existing license and SDK minimum version. No public artifacts, version changes, deployments or new runtime dependencies.

## slices

- global_gate: none

### S1 — Use a Python 3.8 compatible backend for SPDX metadata and certify both archives
- **Status**: done
- **Files**: `docker/toolbox/Dockerfile`, `product/yampdf/bindings/python/pyproject.toml`, `tools/scripts/package/python-archive-builder.service.ts`, `tools/scripts/package/python-archive-builder.spec.ts`, `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/package/package-source-link.service.ts`, `tools/scripts/package/registry-candidate.spec.ts`
- **Gate**: type
- **Decisions**: Pin flit-core 4.2.0 as the build-only dependency and verify its upstream wheel checksum in the shared toolbox. Retain the existing pin for historical setuptools-tagged packages. Publish the BSD-3-Clause expression and LICENSE bytes through PEP 639. Use the existing reproducible archive builder and certified README/worker manifests.
- acceptance:
  - "Run `bun test tools/scripts/package/python-archive-builder.spec.ts` in the shared toolbox and verify byte-identical fresh builds, exact License-Expression and License-File metadata, canonical license bytes and the protected worker manifest."
  - "Build and install an ordinary wheel and a source distribution using the pinned Python 3.8 runtime and current toolbox Python, then run `bun run validate`. Confirm no changes to publication authority or consumer dependencies."
- shipped-in: `dc534b32de97`
- ledger: {"activeMs":321448,"agent":"gpt-6.2-sol","at":"2026-12-28T05:24:48.448Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-52f71d9c-S1/ship-python-spdx-package-metadata-while","wallMs":321448}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/package/python-archive-builder.spec.ts @b875783
- review-log: approved by gpt-6-luna — verified at 5c52f235b153, validate exit 0 and tests 42/44 claimed, no recorded run cited; acceptance 2/2: (1) Shared-toolbox tests passed 42/44 with two optional Maven integrations skipped. The Python archive builder case passed; the four-install Docker proof confirms … (2) `python-spdx-docker-install.json` records four successful offline installs and consumer proofs across Python 3.11.2 and 3.8.20. I ran typecheck and validate su…

## acceptance

- Run `bun test tools/scripts/package/python-archive-builder.spec.ts` in the shared toolbox and verify byte-identical fresh builds, exact License-Expression and License-File metadata, canonical license bytes and the protected worker manifest.
- Build and install an ordinary wheel and a source distribution using the pinned Python 3.8 runtime and current toolbox Python, then run `bun run validate`. Confirm no changes to publication authority or consumer dependencies.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T05:12:45.111Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-52f71d9c-all/keep-python-license-current-on-38"}
