---
id: x-05f19732
title: "Restrict SDK worker subprocesses to purpose-specific environments"
kind: fix
status: done
type: proposal
track: security
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T04:13:45.589Z
shipped-in:
  - "8bf56a42dbc0072c86d0b0a54f1f335a91d9cf09"
  - "459b91ed4c5c84c2d547320c4c8f6decc8d27896"
---

# x-05f19732 — Restrict SDK worker subprocesses to purpose-specific environments

## goal

Prevent unrelated application and CI environment variables from crossing YamPdf worker, supervisor, and provisioning subprocess boundaries while preserving documented runtime and signing behavior.

## why

A local synthetic-marker test reproduced unrelated environment inheritance in the exact public yampdf 0.11.4 tarball and the locally rehearsed 0.11.5 candidate. The TypeScript binding builds worker and Linux supervisor probe environments from process.env. Python also constructs its worker environment from os.environ. No exfiltration or arbitrary shell evaluation was observed. Runtime security policy calls for restricted inherited environment. The Socket score prompted a review, rather than providing evidence of a defect by itself.

## non-goals

- Changing the Socket score as an acceptance criterion, removing necessary filesystem/worker access, or treating credential exposure as observed exfiltration.
- Passing real secrets to tests or changing documented explicit worker and engine selection.

## slices

- global_gate: none

### S1 — Separate TypeScript installer, probe and worker environment contracts
- **Status**: done
- **Files**: `product/yampdf/bindings/ts/src/client.service.ts`, `new:product/yampdf/bindings/ts/src/worker-environment.service.ts`, `product/yampdf/bindings/ts/test/distribution.test.ts`, `product/yampdf/bindings/ts/test/network-contract.spec.ts`, `product/yampdf/bindings/ts/test/signature-signing.test.ts`, `tools/scripts/package/npm-native-smoke.script.ts`, `docs/planning/05-runtime-security.md`
- **Gate**: type
- **Decisions**: Construct minimized per-purpose environments from documented keys, operating-system prerequisites for Node/native helper/Chromium, and explicit approved proxy and certificate settings where appropriate for provisioning. Do not copy all YAMPDF-prefixed variables or arbitrary internal overrides. Forward signer configuration only when needed by an explicit signing operation, never to the supervisor version probe or the installer. Preserve explicit worker selection, working directory, cache/offline, cancellation, timeouts and platform behavior. Exercise exact installed CommonJS and ESM import with no subprocess or network calls and use synthetic marker values in mocked worker, installer and supervisor tests. Preserve canonical Windows environment key handling, including SystemRoot and LOCALAPPDATA, and validated temporary/cache paths. Do not forward NODE_OPTIONS to the provisioner; replace the local npm smoke test preload dependency with a fixture that exercises installer verification without child environment injection. Keep the public hosted cold-download smoke for the real endpoint.
- acceptance:
  - "`bun test product/yampdf/bindings/ts/test/distribution.test.ts --bail` proves both imports stay inert, child environment boundaries omit unrelated synthetic markers, and offline, explicit worker and supported controls still work."
  - "`bun run typecheck` and `bun run validate` exit 0."
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` passes without relying on general child-process inheritance, and its offline cases still verify the selected native binary."
- ledger: {"activeMs":1275105,"agent":"gpt-6-luna","at":"2026-12-14T04:46:09.105Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-05f19732-S1/sdk-child-environment","wallMs":1275105}
- shipped-in: `a5f4a1cd3021`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 8bf56a42dbc0, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 3/3: (1) 4/4 pass, 52 assertions (2) both exit 0; validate PASS (3) previously executed focused smoke evidence passed — Independent review of landed develop merge 8bf56a42; code source commit a5f4a1cd. S2 remains separately reviewed, not changed here.

### S2 — Apply the same contract to other SDK worker launches
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `product/yampdf/bindings/python/src/yampdf/client.py`, `new:product/yampdf/bindings/python/src/yampdf/worker_environment_constant.py`, `product/yampdf/bindings/python/tests/test_signature_signing.py`, `product/yampdf/bindings/php/src/Client.php`, `new:product/yampdf/bindings/php/src/WorkerEnvironmentConstant.php`, `product/yampdf/bindings/php/tests/signature-signing.php`, `product/yampdf/bindings/ts/src/worker-environment.service.ts`, `product/yampdf/bindings/ts/src/client.service.ts`, `new:product/yampdf/core/toolchain/worker-environment.json`, `new:tools/scripts/bindings/worker-environment.script.ts`, `tools/scripts/validate/validate.script.ts`, `tools/scripts/package/portable-language-runtime-smoke.script.ts`, `docs/planning/05-runtime-security.md`
- **Gate**: type
- **Decisions**: Use one documented policy for per-purpose runtime keys with only necessary adapter implementation. Audit other SDK and native subprocess calls and preserve their platform and explicit operator cases. Never assume a projection sandbox allowlist alone covers the public SDKs.
- acceptance:
  - "`python3 -m unittest discover -s product/yampdf/bindings/python/tests -p test_signature_signing.py` and `php product/yampdf/bindings/php/tests/signature-signing.php` verify synthetic worker environment isolation and explicit signing configuration."
  - "`bun tools/scripts/package/portable-language-runtime-smoke.script.ts` verifies applicable installed packaged bindings and explicit platform controls with synthetic markers."
  - "`bun run typecheck` and `bun run validate` exit 0 and verify the generated policy projections."
- ledger: {"activeMs":289937,"agent":"gpt-6-luna","at":"2026-12-14T05:24:41.937Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-05f19732-S2/python-php-worker-environment","wallMs":1101937}
- shipped-in: `459b91ed4c5c`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 459b91ed4c5c, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) Python 3/3 passed; PHP/Python environment-parity receipt covers PHP 8.0/8.5 and Python 3.8/3.14 synthetic probes (2) environment-parity receipt archive SHA 6247c85bbfac30d0f059dab0cada091d361b24666f672d90e8cb2ba8863a6be5, four workerEnvironmentVerified profiles (3) typecheck exit 0; validate PASS with generated projections check — Independent exact S2 review of source commit 459b91ed4 on landed develop 8bf56a42. Java profiles in receipt are compatibility-only and intentionally outside this S2 declared Python/PHP implementation. Local PHP executable is unavailable; PHP evidence is the archived certified environment-parity receipt, not a fabricated local run.

## acceptance

- `bun test product/yampdf/bindings/ts/test/distribution.test.ts --bail` proves both imports stay inert, child environment boundaries omit unrelated synthetic markers, and offline, explicit worker and supported controls still work.
- `bun run typecheck` and `bun run validate` exit 0.
- `bun tools/scripts/package/npm-native-smoke.script.ts` passes without relying on general child-process inheritance, and its offline cases still verify the selected native binary.
- `python3 -m unittest discover -s product/yampdf/bindings/python/tests -p test_signature_signing.py` and `php product/yampdf/bindings/php/tests/signature-signing.php` verify synthetic worker environment isolation and explicit signing configuration.
- `bun tools/scripts/package/portable-language-runtime-smoke.script.ts` verifies applicable installed packaged bindings and explicit platform controls with synthetic markers.
- `bun run typecheck` and `bun run validate` exit 0 and verify the generated policy projections.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T04:13:51.426Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-05f19732-all-G2/work"}
