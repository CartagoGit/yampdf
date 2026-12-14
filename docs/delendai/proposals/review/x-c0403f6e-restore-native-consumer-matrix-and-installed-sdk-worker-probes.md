---
id: x-c0403f6e
title: "Restore native consumer matrix and installed SDK worker probes"
kind: fix
status: review
type: proposal
track: security
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T12:58:57.358Z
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
- **Status**: review
- **Files**: `.github/workflows/native-consumer.yml`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`gh workflow run native-consumer.yml --ref develop` completes the restored matrix with runtime_target, YAMPDF_EXPECTED_TARGET, YAMPDF_NO_SANDBOX and Sass/proxy trigger paths; its Windows job packs YamPdf into a temporary local NuGet feed and runs versioned installed .NET, Go archive, and Java environment probes with exact logs."
- shipped-in: `dadf2781e1a8`
- review-state: in_review
- review-implementer: gpt-5.6-luna
- ledger: {"activeMs":275000,"agent":"gpt-5.6-luna","at":"2026-12-14T13:02:59.074Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-c0403f6e-S1/native-consumer-repair","wallMs":275000}

## acceptance

- `gh workflow run native-consumer.yml --ref develop` completes the restored matrix with runtime_target, YAMPDF_EXPECTED_TARGET, YAMPDF_NO_SANDBOX and Sass/proxy trigger paths; its Windows job packs YamPdf into a temporary local NuGet feed and runs versioned installed .NET, Go archive, and Java environment probes with exact logs.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T12:59:03.412Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-c0403f6e-all/native-consumer-repair"}
