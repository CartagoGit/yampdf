---
id: f-8a02c12b
title: "f-e70bcb91 S7 follow-up: Verify the installed engine through Preview and cancellation on native platforms"
kind: feat
status: done
type: proposal
track: distribution
date: 2026-12-13
follows: f-e70bcb91 S7
shipped-in:
  - "f7ee615aea82"
---

# f-8a02c12b — f-e70bcb91 S7 follow-up: Verify the installed engine through Preview and cancellation on native platforms

## goal

Meet the criteria mai-code-2-flash found unmet in f-e70bcb91 S7:

- `bun test apps/preview/tests/design.spec.ts --bail --test-name-pattern 'native HTML/CSS Preview publishes the visible PDF'` exercises the verified installed browser through the actual Preview on each qualified native runner. Prove both locales, desktop and mobile, a preset, final page geometry, identical published bytes and digest, a visible matching PDF canvas, and successful close of the owned browser and profile.: hosted run 48955820789 passed Linux x64/ARM64 Preview, but macOS ARM64/Intel and Windows x64 Preview steps were skipped after macOS startup or Windows npm failures.
- `bun test apps/preview/tests/design.spec.ts --bail` preserves the full Design suite, including isolated server projection, on Linux with the project toolbox.: G12 design.spec.ts failed at 390x844: draftRetained=false instead of true after stylesheet reload; the native HTML/CSS test itself passed.
- `cargo test --release --manifest-path product/yampdf/core/Cargo.toml --test engine_startup_spec -- --test-threads=1` verifies startup-failure cleanup on each exact qualified host target.: Linux startup passed locally and in hosted Linux jobs; macOS ARM64/Intel startup failed with Resource temporarily unavailable and Windows startup was skipped after the npm timeout.

## why

The review of f-e70bcb91 S7 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-e70bcb91: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Verify the installed engine through Preview and cancellation on native platforms
- **Status**: done
- **Files**: `.github/workflows/native-consumer.yml`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/devtools-browser.helper.ts`, `product/yampdf/core/tests/engine_startup_spec.rs`, `docs/planning/support-matrix.json`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail --test-name-pattern 'native HTML/CSS Preview publishes the visible PDF'` exercises the verified installed browser through the actual Preview on each qualified native runner. Prove both locales, desktop and mobile, a preset, final page geometry, identical published bytes and digest, a visible matching PDF canvas, and successful close of the owned browser and profile. — proven by apps/preview/tests/design.spec.ts"
  - "`bun test apps/preview/tests/design.spec.ts --bail` preserves the full Design suite, including isolated server projection, on Linux with the project toolbox. — proven by apps/preview/tests/design.spec.ts"
  - "`cargo test --release --manifest-path product/yampdf/core/Cargo.toml --test engine_startup_spec -- --test-threads=1` verifies startup-failure cleanup on each exact qualified host target. — proven by apps/preview/tests/design.spec.ts"
- shipped-in: `f7ee615aea82`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at f7ee615aea82, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 3/3: (1) retained native-consumer run 49585802918 reports all five qualified native startup/Preview jobs successful with matching receipts; root full Design receipt rep… (2) retained/current Design evidence verifies both locales, desktop/mobile geometry, owned profile/browser close and normal deadline handling without claiming abru… (3) cargo engine_startup_spec passed 2/2 (including failed-startup cleanup and read deadline) and bun run validate passed — Independent gpt-5.6-luna review in G55. Exact source f7ee615aea82 reviewed. Current literal Linux startup tests and validate pass; hosted native receipts and pinned runtime evidence cover five qualified native jobs. Approval scoped to f-8a02c12b S1; no release certification claim.

## acceptance

- `bun test apps/preview/tests/design.spec.ts --bail --test-name-pattern 'native HTML/CSS Preview publishes the visible PDF'` exercises the verified installed browser through the actual Preview on each qualified native runner. Prove both locales, desktop and mobile, a preset, final page geometry, identical published bytes and digest, a visible matching PDF canvas, and successful close of the owned browser and profile.
- `bun test apps/preview/tests/design.spec.ts --bail` preserves the full Design suite, including isolated server projection, on Linux with the project toolbox.
- `cargo test --release --manifest-path product/yampdf/core/Cargo.toml --test engine_startup_spec -- --test-threads=1` verifies startup-failure cleanup on each exact qualified host target.
