---
id: f-b88b817a
title: "Component independence — compatibility manifest, version API, per-component changelogs and tags"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T05:15:24.006Z
last-transition-id: 37a44ff9-48fc-4fe8-8b15-08b555f008b4
last-correlation-id: 37a44ff9-48fc-4fe8-8b15-08b555f008b4
last-transition-from: in-progress
last-transition-at: 2026-12-04T05:38:22.442Z
shipped-in:
  - "44cdc42df6862bc84b7ad8bd72797967416ac8b0"
  - "b941b019ba7d6e8b60bbf2008821b497d7b4e0ca"
---

# f-b88b817a — Component independence — compatibility manifest, version API, per-component changelogs and tags

## goal

Complete the "each component publishes on its own" model that the owner asked for: (1) a GENERATED compatibility manifest that states, for every component, which core version it needs and which contract/worker-protocol/ABI versions it understands; (2) a `version()` API in every binding so a user can report exactly what they run; (3) per-component changelogs written by the engine; (4) per-component git tags (core/v…, ts/v…, python/v…, php/v…) so each component can be released without touching the others.

## why

The Release Engine already decides versions mechanically, but the model is not yet complete: the bindings do not declare which core they need, nothing tells a user what they have installed, there is no per-component changelog, and the registry's tagPrefix field is declared but never used — so a component still cannot be released truly on its own. The owner's requirement is that publishing to each package manager is decided mechanically per language; these four pieces are what make that true end to end.

## non-goals

- No registry publication (owner-gated, PROJECT-POLICY §2.6)
- No contract change (still v0) and no ABI change
- No macOS/Windows runners or platform claims
- No change to the render/planner/PDF behaviour

## slices

- global_gate: lint

### S1 — Compatibility manifest + version API in every binding
- **Status**: done
- **Files**: `new:releases/compatibility.json`, `new:tools/scripts/release/engine/compatibility.service.ts`, `new:tools/scripts/release/engine/compatibility.script.ts`, `new:tools/scripts/release/engine/version_files.service.ts`, `new:tools/scripts/release/engine/tests/compatibility.spec.ts`, `package.json`, `bindings/ts/package.json`, `bindings/python/pyproject.toml`, `bindings/php/composer.json`, `bindings/ts/test/contract.test.ts`, `bindings/python/tests/test_contract.py`, `bindings/php/tests/contract.php`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "a generated `releases/compatibility.json` states for every component its version, the core version it requires, the contract / worker-protocol / ABI versions it supports and its registry; it is produced by the engine (never hand-written) and `bun tools/scripts/release/engine/compatibility.script.ts --check` FAILS when the file drifts from what the engine would generate (negative proof: change one version in the file and the check fails naming the component)"
  - "every binding declares the core version range it requires in its own manifest (npm package.json, pyproject, composer extra), and the compatibility manifest reflects those declarations"
  - "every binding exposes `version()` returning the binding version, the required core version, the contract / worker-protocol / ABI versions and the platform; the values come from generated per-binding constant files that the engine writes, and the TS, Python and PHP contract tests assert them"
- shipped-in: `382d1d1878c1`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.8
- review-log: approved by claude-opus-4.8 — verified at 44cdc42df686, validate exit 0 and tests 51/51 claimed, no recorded run cited; acceptance 3/3: (1) --check exit 0 (5 components); regenerating via the script reproduced releases/compatibility.json byte-identical (git diff empty); drifting version to 9.9.9 ma… (2) ts yampdfCore=">=0.1.0 <0.2.0", python [tool.yampdf] core=">=0.1.0,<0.2.0", php extra.yampdf-core=">=0.1.0 <0.2.0"; manifest coreVersionRange matches each; sat… (3) version() observed: ts{0.2.1,core 0.1.1,">=0.1.0 <0.2.0",0/0/0,linux-x64} python{0.2.1,0.1.1,">=0.1.0,<0.2.0",0/0/0,linux-x64} php{0.1.1,0.1.1,">=0.1.0 <0.2.0"…

### S2 — Per-component changelogs, per-component tags and the validate gates
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `new:tools/scripts/release/engine/changelog_files.service.ts`, `new:tools/scripts/release/engine/tag.script.ts`, `new:tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/validate/validate.script.ts`, `tools/scripts/release/release.script.ts`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "the engine writes a per-component changelog (core/CHANGELOG.md, bindings/ts/CHANGELOG.md, bindings/python/CHANGELOG.md, bindings/php/CHANGELOG.md) whose entries come from the plan's own classification"
  - "`bun run validate` fails when a per-component changelog is missing or does not mention the component's current version, and it also runs the compatibility drift check from S1 (negative proof: break either one and the gate fails naming the component)"
  - "the release tooling can create the per-component tags the registry declares (core/v…, ts/v…, python/v…, php/v…) for the components a plan publishes, in dependency order, and it refuses to tag a component whose version is not the one the ledger records"
- shipped-in: `bb90fc44eaac`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-sonnet-4.6
- review-log: requested_changes by claude-opus-4.8 — DEFECT (blocking acceptance #1 "the engine writes a per-component changelog"): the engine produces a MALFORMED changelog once a component has a 2nd entry. bindings/ts/CHANGELOG.md (the only component with two accumulated entries, 0.2.1 + 0.2.0) contains the preamble block "Format: Keep a Changelog ... nothing here is typed by hand." TWICE — duplicated between the 0.2.1 and 0.2.0 sections — so it is not a valid Keep-a-Changelog document. Root cause in tools/scripts/release/engine/changelog_files.service.ts renderChangelog(): the "drop the old header block" step does existing.slice(existing.indexOf("\n")+1).replace(/^#.*\n/,""). indexOf("\n") removes ONLY the title line; the remaining text then begins with a blank line, so the regex /^#.*\n/ never matches and the old multi-line preamble is retained in the body. This WILL corrupt every component changelog (core/ts/python/php) on its second release; it is masked today only because core/python/php each have a single entry. Fix: strip everything from the start up to the first "## " version heading before re-emitting the kept entries (or rebuild from parsed sections). EVERYTHING ELSE IN S2 VERIFIED PASSING: changelogs exist and document the ledger versions (core 0.1.1, ts 0.2.1, python 0.2.1, php 0.1.1); core changelog does NOT claim to adopt a core (says "public API and contract unchanged"); release_gates.spec 8/8. Acceptance #2: bun run validate fails naming the component on a stale changelog ("php: bindings/php/CHANGELOG.md does not mention the current version 0.1.1", exit 1) and the gate runs the S1 compatibility drift check ("compatibility manifest matches the repository"); restored => PASS. Acceptance #3: tag.script.ts --dry-run plans exactly core/v0.1.1, ts/v0.2.1, python/v0.2.1, php/v0.1.1 in dependency order (core first) and tagged nothing (exit 0); against a non-main revision it REFUSES ("REFUSED: 5df0d68... is not on origin/main — tags are created on main only (PROJECT-POLICY §2.4)", exit 1); release.script.ts finish tags v<version> on the origin/main merge commit only, then invokes the per-component tag script on that same main sha. No registry publication, no stable/1.0 GA claim; macOS/Windows strings only in the version() platform reporter. Re-submit after fixing the preamble dedup.
- review-log: resubmitted by qwen-4-max — resubmitted; answers the request above: S2 fixes delivered (commit f7b305f, merge 55968a8): (1) BLOCKING — the changelog preamble is no longer duplicated on a second release (the renderer keeps only the previous entries); (2) the PHP binding's public surface was almost empty, so a breaking change in its functional API would have gone undetected — the registry now lists every file that defines the published surface and the PHP analyzer reads the namespace-level functions (render, renderBatch, repeat, merge, split, inspect, compose, save, version); (3) TS re-exports were invisible — the analyzer now reads them and the surface is deduplicated by the exported name; (4) a re-export's signature captured the text that FOLLOWED it, making an unchanged re-export look 'changed' (a FALSE BREAKING release) — the signature is now the re-export statement itself; (5) the baseline comparison is lenient about files that did not exist yet while the target stays strict; (6) only the components released since the last release get a tag. Regression test per defect: engine suite 46/46. Gates: validate PASS, tsc 0, compatibility --check exit 0, tag dry-run plans the four tags.
- review-log: approved by claude-sonnet-4.6 — verified at b941b019ba7d, validate exit 0 and tests 46/46 claimed, no recorded run cited; acceptance 3/3: (1) All 4 changelogs present with correct ledger versions (core 0.1.1, ts 0.2.1, python 0.2.1, php 0.1.1); preamble once each. Scratch script: renderChangelog() ca… (2) bun run validate exit 0 normally. Replaced bindings/php/CHANGELOG.md with fake version 9.9.9 — exit 1: 'php: bindings/php/CHANGELOG.md does not mention the cur… (3) bun tools/scripts/release/engine/tag.script.ts --dry-run exit 0 plans exactly 4 tags: core/v0.1.1 ts/v0.2.1 python/v0.2.1 php/v0.1.1 in dependency order (core/…

## acceptance

- a generated `releases/compatibility.json` states for every component its version, the core version it requires, the contract / worker-protocol / ABI versions it supports and its registry; it is produced by the engine (never hand-written) and `bun tools/scripts/release/engine/compatibility.script.ts --check` FAILS when the file drifts from what the engine would generate (negative proof: change one version in the file and the check fails naming the component)
- every binding declares the core version range it requires in its own manifest (npm package.json, pyproject, composer extra), and the compatibility manifest reflects those declarations
- every binding exposes `version()` returning the binding version, the required core version, the contract / worker-protocol / ABI versions and the platform; the values come from generated per-binding constant files that the engine writes, and the TS, Python and PHP contract tests assert them
- the engine writes a per-component changelog (core/CHANGELOG.md, bindings/ts/CHANGELOG.md, bindings/python/CHANGELOG.md, bindings/php/CHANGELOG.md) whose entries come from the plan's own classification
- `bun run validate` fails when a per-component changelog is missing or does not mention the component's current version, and it also runs the compatibility drift check from S1 (negative proof: break either one and the gate fails naming the component)
- the release tooling can create the per-component tags the registry declares (core/v…, ts/v…, python/v…, php/v…) for the components a plan publishes, in dependency order, and it refuses to tag a component whose version is not the one the ledger records
