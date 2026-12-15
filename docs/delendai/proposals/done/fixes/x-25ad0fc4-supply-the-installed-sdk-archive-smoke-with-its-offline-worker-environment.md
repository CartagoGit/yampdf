---
id: x-25ad0fc4
title: "Supply the installed SDK archive smoke with its offline worker environment"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T04:13:54.602Z
shipped-in:
  - "ff2f20b468b447ad73a01ad53dd0f888ab55616a"
---

# x-25ad0fc4 — Supply the installed SDK archive smoke with its offline worker environment

## goal

Run the real installed NuGet consumer under the same intentional offline worker inputs its environment fixture verifies, from the extracted archive and the existing network-disabled toolbox.

## why

Hosted Nightly job 152245089144 restored and ran the real NuGet consumer, then the fixture worker exited 20 in RunEnvironmentWorkerScript because the toolbox command did not supply YAMPDF_OFFLINE=1. The next assertion requires TMPDIR. Local reproduction in the toolbox used the locally packed YamPdf 0.1.15 NuGet and net10 consumer. With neither variable it reproduced exit 20. With only offline mode it produced exit 21. With both variables and exact synthetic signer and unrelated marker names, the installed fixture passed. The generated SDK already projects both allowed inputs and filters the negative controls.

## non-goals

- Keep production worker behavior, the generated SDK allowlist, and the toolbox definition in their existing scope.
- Keep this scoped to the extracted SDK archive harness and its offline proof.

## slices

- global_gate: none

### S1 — Seed the offline archive harness and its worker controls
- **Status**: done
- **Files**: `tools/scripts/package/smoke-install.script.ts`
- **Gate**: type
- **Decisions**: Set YAMPDF_OFFLINE in the shared offline SDK harness and use its already mounted, owned writable scratch root for TMPDIR. Keep the existing unrelated-parent sentinel and supply the exact synthetic signer and unrelated variable names expected by the fixture. The existing network-disabled toolbox and installed package continue to provide the end-to-end coverage.
- acceptance:
  - "`bun run package` and `YAMPDF_NO_SANDBOX=1 YAMPDF_PROVE_CONSUMER_RUNTIMES=1 bun run smoke` pass for the fresh extracted archive, including the installed .NET consumer and generated ordered merge example, with network disabled inside the toolbox."
  - "`bun run validate` passes. A local offline NuGet receipt records worker exit 20 without the offline input, 21 without TMPDIR, and success with the exact positive and negative input names."
- ledger: {"activeMs":84798,"agent":"gpt-6-luna","at":"2026-12-15T04:29:28.798Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-25ad0fc4-S1/supply-the-installed-sdk-archive-smoke-with-its","wallMs":775798}
- shipped-in: `3908c590d8fa`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at ff2f20b468b4, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) Fresh slim archive built; the complete offline Nightly equivalent passed, including installed NuGet render, merge and inspect, ordered .NET example, pinned Jav… (2) Validate and whole-repo typecheck passed. Same packed NuGet fixture reproduced expected worker 20 without OFFLINE, 21 without TMPDIR, then success with both va… — Independent approval. Existing mounted scratch is writable and the exact offline positives and filtered negative controls were verified.

## acceptance

- `bun run package` and `YAMPDF_NO_SANDBOX=1 YAMPDF_PROVE_CONSUMER_RUNTIMES=1 bun run smoke` pass for the fresh extracted archive, including the installed .NET consumer and generated ordered merge example, with network disabled inside the toolbox.
- `bun run validate` passes. A local offline NuGet receipt records worker exit 20 without the offline input, 21 without TMPDIR, and success with the exact positive and negative input names.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T04:14:02.418Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-25ad0fc4-all-G9/offline-dotnet-archive-environment"}
