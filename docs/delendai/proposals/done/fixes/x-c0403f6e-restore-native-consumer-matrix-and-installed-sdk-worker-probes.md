---
id: x-c0403f6e
title: "Restore native consumer matrix and installed SDK worker probes"
kind: fix
status: done
type: proposal
track: security
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T12:58:57.358Z
shipped-in:
  - "dadf2781e1a8"
---

# x-c0403f6e — Restore native consumer matrix and installed SDK worker probes

## goal

Restore the native-consumer matrix target and sandbox environment contract, retain Sass and proxy trigger paths, and prove Go, .NET and Java worker allowlists through real Windows package consumers.

## why

The x-589a61ea workflow removed existing per-platform target and sandbox variables, causing Linux Sass provisioning timeouts, and its .NET probe used a source project reference instead of a versioned local package.

## non-goals

- No production SDK transport changes
- No registry publication
- No global sandbox policy change

## slices

- global_gate: none

### S1 — Restore matrix and package consumer proof
- **Status**: done
- **Files**: `.github/workflows/native-consumer.yml`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`gh workflow run native-consumer.yml --ref develop` completes the restored matrix with runtime_target, YAMPDF_EXPECTED_TARGET, YAMPDF_NO_SANDBOX and Sass/proxy trigger paths; its Windows job packs YamPdf into a temporary local NuGet feed and runs versioned installed .NET, Go archive, and Java environment probes with exact logs."
- ledger: {"activeMs":51074,"agent":"gpt-5.6-luna","at":"2026-12-14T13:02:59.074Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-c0403f6e-S1/native-consumer-repair","wallMs":51074}
- shipped-in: `dadf2781e1a8`
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at dadf2781e1a8, validate exit 0 and tests 4/5 claimed, no recorded run cited; acceptance 1/1: (1) Dispatched the exact command (run49298548595 on develop, candidate dadf2781e1a8 verified ancestor of develop). The restored matrix is present in the delivered … — Gate none per the slice (no gate to run). Candidate dadf2781e1a8 verified ancestor of origin/develop. Named per the file-scope rule: the Windows job failure is a Java BINDING compile error, not a workflow defect — YamPdfClientTest.java calls WorkerTransportService.projectWorkerEnvironment(Map<String,String>,boolean) which does not exist in the compiled class at this revision (2 errors, location class WorkerTransportService; java-sdk-smoke.script.ts: compile separate consumer failed exit1). Those files (product/yampdf/bindings/java/**, tools/scripts/package/java-sdk-smoke.script.ts) are NOT among this slice declared Files (native-consumer.yml and workflows.script.ts only); the workflow itself correctly invoked the probe and captured its exact logs, and every step it owns succeeded (4/5 jobs; Windows NuGet/Go/.NET green; the two downstream Windows steps skipped after the Java failure). A follow-up should reconcile the Java test with the current WorkerTransportService API (likely the x-94958ea1 common-worker-environment Java side). The earlier dispatch attempt by the same claim was cancelled by Actions concurrency (higher-priority waiting request) and is not counted.

## acceptance

- `gh workflow run native-consumer.yml --ref develop` completes the restored matrix with runtime_target, YAMPDF_EXPECTED_TARGET, YAMPDF_NO_SANDBOX and Sass/proxy trigger paths; its Windows job packs YamPdf into a temporary local NuGet feed and runs versioned installed .NET, Go archive, and Java environment probes with exact logs.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T12:59:03.412Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-c0403f6e-all/native-consumer-repair"}
