---
id: f-394a0b10
title: "Make the published SDK security boundaries verifiable"
kind: feat
status: done
type: proposal
track: security
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T06:44:45.051Z
shipped-in:
  - "e082a6348b98f429389178c418cafbb4cd6fd1cc"
  - "1b74f02e6fc902958d10a068e1fe79acf750a27f"
---

# f-394a0b10 — Make the published SDK security boundaries verifiable

## goal

Give consumers a maintained security policy and prove important properties against exact shipped npm artifacts.

## why

The historical Socket report lists network, subprocess, debugging, environment, filesystem and URL capabilities. The exact public npm 0.11.5 tarball has been checked against registry SHA-512. Linux ESM/CJS imports create no child process, network activity or worker cache files. The subprocess scanner includes child_process/spawn and did not provide exact debugging finding locations. Native provenance and checksums already exist. Collect reproducible evidence for the remaining security claims without changing legitimate SDK behavior for a score.

## non-goals

- Change the worker environment allowlist to conceal a scanner finding.
- Change npm publishing privileges or enable additional deployment providers.
- Assert general isolation for untrusted HTML.
- Attach new release assets without owner authorization.

## slices

- global_gate: none

### S1 — Document disclosure, runtime boundaries and public distribution sources
- **Status**: done
- **Files**: `new:SECURITY.md`, `README.md`, `docs/packaging.md`, `docs/planning/05-runtime-security.md`
- **Gate**: type
- **Decisions**: Link current supported published versions, OS runtime policy, official asset checks and the shared worker policy rather than copying their data. Verify report intake before linking it. GitHub private vulnerability reporting is currently disabled. Use an already published maintainer security contact where appropriate. Correct the stale packaging and approved license text. Distinguish built-in process/network boundaries from stronger operating system isolation.
- acceptance:
  - "`bun run validate` passes with the policy and cross-links."
  - "`bun run typecheck` passes. Security and packaging text agrees with the canonical policy and actual released channel."
- ledger: {"activeMs":94094,"agent":"gpt-6-luna","at":"2026-12-14T06:48:06.094Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-394a0b10-S1/published-sdk-security-policy","wallMs":94094}
- shipped-in: `e082a6348b98`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — verified at e082a6348b98, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Ran once; validate: PASS with all 37 checks green. (2) typecheck exited 0; the documentation slice files are the declared policy/cross-link texts. — Approved f-394a0b10 S1 at e082a6348b98f429389178c418cafbb4cd6fd1cc: validate and typecheck pass.
- review-attribution: gpt-6-luna from commit e082a6348b98 names refs/heads/wip/implement/gpt-6-luna/f-394a0b10-S1/published-sdk-security-policy (e082a6348b98f429389178c418cafbb4cd6fd1cc), opened by deepseek-v4.1-flash

### S2 — Verify inert imports from the installed artifact
- **Status**: done
- **Files**: `tools/scripts/package/npm-native-smoke.script.ts`, `.github/workflows/native-consumer.yml`
- **Gate**: type
- **Decisions**: Extend the existing exact installed npm consumer smoke with import and require from the unpacked package in isolated test directories. Verify process, network and empty cache side effects using a supported host test oracle; report the evidence scope. Inspect published production bundle for exact confirmed scanner call sites before making a security attribution.
- acceptance:
  - "`bun run validate` and `bun run typecheck` pass."
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` proves use and import of an exact installed artifact, with evidence for supported host measurements."
- ledger: {"activeMs":205531,"agent":"gpt-6-luna","at":"2026-12-14T14:30:43.531Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-394a0b10-S2/inert-npm-imports","wallMs":205531}
- shipped-in: `1b74f02e6fc9`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — verified at 1b74f02e6fc9, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Both exited 0 (validate: PASS). (2) Ran once; exit 0 with result passed: coreVersion 0.10.3, import-only CJS/ESM consumers made zero network calls, CJS/ESM warm offline rendered 1 page and merged… — Approved f-394a0b10 S2 at 1b74f02e6fc902958d10a068e1fe79acf750a27f: validate/typecheck pass and npm native smoke proves exact installed artifact use.
- review-attribution: gpt-6-luna from merge: land refs/heads/wip/implement/gpt-6-luna/f-394a0b10-S2/inert-npm-imports on develop (refs/heads/wip/implement/gpt-6-luna/f-394a0b10-S2/inert-npm-imports) (1b74f02e6fc902958d10a068e1fe79acf750a27f), opened by deepseek-v4.1-flash

## acceptance

- `bun run validate` passes with the policy and cross-links.
- `bun run typecheck` passes. Security and packaging text agrees with the canonical policy and actual released channel.
- `bun run validate` and `bun run typecheck` pass.
- `bun tools/scripts/package/npm-native-smoke.script.ts` proves use and import of an exact installed artifact, with evidence for supported host measurements.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T06:44:50.236Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-394a0b10-all-G4/published-sdk-security-proof"}
