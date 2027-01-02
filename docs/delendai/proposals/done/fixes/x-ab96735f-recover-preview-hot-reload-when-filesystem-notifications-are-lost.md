---
id: x-ab96735f
title: "Recover Preview hot reload when filesystem notifications are lost"
kind: fix
status: done
type: proposal
track: product
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T08:53:59.815Z
shipped-in:
  - "d94167c04544"
---

# x-ab96735f — Recover Preview hot reload when filesystem notifications are lost

## goal

Keep the local Preview bundle and its last known-good state synchronized with changes to its tracked sources and newly available imports, even when the host watcher fails to send an event.

## why

Exact 1d65b772 source under the pinned Bun 1.4.3 reproduced a missing-sibling SSE deadline in a clean two-test sweep. Controlled clock adjustment inside an owned child reproduced the same phase on both Bun 1.4.3 and the available stable Bun 1.4.5: kernel inotify saw MODIFY and CLOSE_WRITE while no Bun fs.watch callback, rebuild, or SSE notification occurred. A watched-input identity prototype recovered the original test with unchanged deadlines. Bun upstream issue 50500 and open patch 50183 document related clock and event-folding failure modes. A host wall clock step was not measured during the original spontaneous failures.

## non-goals

- Increase the existing test deadline, retry a failed test to accept a release, or replace Bun solely to conceal the observed symptom
- Change canonical Bun metafile input, Sass loaded URL, or failed-import metadata extraction
- Scan all source folders or change Preview's local transport, immutable final PDF sessions, or native renderer
- Add a resident process, Rust watcher, external service, or new runtime dependency

## slices

- global_gate: none

### S1 — Reconcile watched input state and coalesce Preview rebuilds
- **Status**: done
- **Files**: `apps/preview/src/server/preview.script.ts`, `new:apps/preview/src/server/client-reload.service.ts`, `apps/preview/tests/hot-reload.spec.ts`, `new:apps/preview/tests/client-reload.spec.ts`
- **Gate**: e2e
- **Decisions**: Keep fs.watch as the low-latency hint. Maintain a bounded snapshot of the exact selected input identity fields and nearest watched recovery ancestors. Compare identities by equality so a lower timestamp is still a change. Reconcile only with a live SSE subscriber, check on first subscription, stop when the last subscriber leaves, and clear timers and watches on server stop. Trigger existing compile commands only for a new snapshot or an explicit public-asset event. Keep one rebuild in flight and at most one pending newer input state, with changes to already-known inputs during rebuild retained for the next pass. After an unsuccessful attempt preserve the last good CSS, JS and chunk generations and update the selected recovery watch set. Suppress duplicate notifications for unchanged successful output while preserving explicit public change reload and recovery from an earlier error. Test deliberately absent watcher callbacks without requiring a platform clock shim in CI. Keep the platform reproduction as supporting evidence. Record source count, scans, cumulative/p95 scan time, and build count in a real idle Preview with and without a consumer rather than setting a hardware-dependent CI limit. Independent Luna draft review found a missed edit in a newly discovered import after its first build read. Confirm newly discovered named inputs once after a successful build, so the second pass has their pre-build identities. Leave failed-build recovery markers outside this confirmation, and suppress duplicate reloads when the artifact identities are unchanged.
- acceptance:
  - "`bun test apps/preview/tests/client-reload.spec.ts --bail` proves that lost notifications for a tracked file and missing relative dependency recover once, identities with earlier timestamps still count as changes, edits during a build of both existing and newly discovered inputs are retained without overlapping or repeated confirming builds, unchanged probes do not rebuild, and the final subscriber or server stop releases all monitoring."
  - "`bun test apps/preview/tests/hot-reload.spec.ts --timeout 60000 --bail` under the exact CI-pinned Bun proves complete SSE frames, atomic missing-directory and sibling recovery, no unrelated-file signal, exact retained asset bodies/ETags and bounded prior chunks with existing phase deadlines."
  - "`bun run typecheck` and `bun run validate` exit 0. Record the full Preview idle-cost sample with the pinned runtime and repeat the controlled filesystem-loss comparison on both currently available tested Bun versions."
- criterion-evidence: 1 fail apps/preview/tests/client-reload.spec.ts @e38a29d
- criterion-evidence: 2 fail apps/preview/tests/hot-reload.spec.ts @e38a29d
- ledger: {"activeMs":163143,"agent":"gpt-6.2-sol","at":"2026-12-13T08:59:43.143Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-ab96735f-S1/recover-preview-hot-reload-when-filesystem","wallMs":163143}
- shipped-in: `d94167c04544`
- criterion-evidence: 1 fail apps/preview/tests/client-reload.spec.ts @e38a29d
- criterion-evidence: 2 fail apps/preview/tests/hot-reload.spec.ts @e38a29d
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: x-7047dab8
- criterion-evidence: 1 fail apps/preview/tests/client-reload.spec.ts @e38a29d
- criterion-evidence: 2 fail apps/preview/tests/hot-reload.spec.ts @e38a29d
- criterion-evidence: 1 fail apps/preview/tests/client-reload.spec.ts @e38a29d
- criterion-evidence: 2 fail apps/preview/tests/hot-reload.spec.ts @e38a29d
- review-log: requested_changes by mai-code-2-flash — The two named Bun acceptance specs passed, and typecheck/validate passed, but the third criterion is unmet because no full required idle-cost metrics were implemented or recorded.; unmet: `bun run typecheck` and `bun run validate` exit 0. Record the full Preview idle-cost sample with the pinned runtime and repeat the controlled filesystem-loss comparison on both currently available tested Bun versions. => bun run typecheck exited 0 and bun run validate returned validate: PASS. Controlled lost-hint coverage passed under Bun 1.4.5 (client-reload 3/3) and pinned Bun 1.4.3 (hot-reload 5/5). A real pinned-Bun idle sample returned app/style 200 and stable 165-167 MiB RSS with/without SSE, but it did not measure or expose the required source count, reconciliation scan count, cumulative/p95 scan time, or build count; apps/preview/src/server/client-reload.service.ts:134-149 returns lifecycle controls only and has no idle-cost evidence fields.

## acceptance

- `bun test apps/preview/tests/client-reload.spec.ts --bail` proves that lost notifications for a tracked file and missing relative dependency recover once, identities with earlier timestamps still count as changes, edits during a build of both existing and newly discovered inputs are retained without overlapping or repeated confirming builds, unchanged probes do not rebuild, and the final subscriber or server stop releases all monitoring.
- `bun test apps/preview/tests/hot-reload.spec.ts --timeout 60000 --bail` under the exact CI-pinned Bun proves complete SSE frames, atomic missing-directory and sibling recovery, no unrelated-file signal, exact retained asset bodies/ETags and bounded prior chunks with existing phase deadlines.
- `bun run typecheck` and `bun run validate` exit 0. Record the full Preview idle-cost sample with the pinned runtime and repeat the controlled filesystem-loss comparison on both currently available tested Bun versions.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T08:54:07.397Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-ab96735f-all/work"}
