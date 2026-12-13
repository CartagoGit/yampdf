---
id: x-635ef3ef
title: "Certify shared release inputs and MCP on their actual consumer paths"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T01:01:25.847Z
shipped-in:
  - "15ab33d783e1"
  - "5a6e1730ace7"
---

# x-635ef3ef — Certify shared release inputs and MCP on their actual consumer paths

## goal

Version every distributed consumer affected by a shared production input and require current functional CI for changes to MCP or native SDK resolution.

## why

The December 12 audit targets 21fd6cd0. On current develop the TypeScript SDK still bundles libs/native/platform-package.service.ts, but its source, build and package fingerprints only scan its own path. The current Certification SURFACES have no MCP entry, and the same resolver affects only Preview selection despite the direct SDK import. With a valid retained baseline, these are real omissions. The inherited certification framework itself is already shipped under x-b9199d6f and remains the common implementation.

## non-goals

- Do not re-version old tags or publish anything to a registry.
- Do not replace the cumulative certification evaluator or duplicate component input declarations.

## slices

- global_gate: none

### S1 — Declare shared production bundle inputs once
- **Status**: done
- **Files**: `releases/components.json`, `tools/scripts/release/engine/registry.helper.ts`, `tools/scripts/release/engine/fingerprint.service.ts`, `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`
- **Gate**: type
- **Decisions**: Use a production-input declaration on the component in the existing registry for transitive bundled source outside its own path. Reuse it for source and build/package fingerprints while keeping unrelated documentation and paths outside the bundle. Historical registries can omit the field.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/ --timeout 60000` includes a synthetic commit touching only the external resolver and verifies changes for its actual bundled consumers, plus a documentation-only control."
  - "`bun run validate` confirms the current and historical registries remain readable."
- ledger: {"activeMs":230915,"agent":"gpt-6.2-sol","at":"2026-12-12T01:57:48.915Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-635ef3ef-S1/declare-shared-release-inputs","wallMs":230915}
- shipped-in: `15ab33d783e1`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at 15ab33d783e1, validate exit 0 and tests 144/144 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in this review unit at its current HEAD (contains the delivery and any re-delivery): 144 pass, 0 fail, 870 expect() calls, exit 0 (45.1… (2) bun run validate PASS, exit 0 in this review unit — Independent reviewer (implementer gpt-6.2-sol). The declared gates pass on the delivered state: the engine suite proves a synthetic external-resolver-only commit is verified for its actual bundled consumers with a documentation-only control, and validate confirms the current and historical registries stay readable.

### S2 — Select and require MCP and binding jobs for actual production changes
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.service.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: e2e
- **Decisions**: Add the existing MCP effective functional tests as a named certification job; keep the aggregator exact and derive shared input consumers from S1. Explicitly classify production roots conservatively while documentation inherits existing proof.
- acceptance:
  - "`bun test tools/scripts/ci/ --bail` proves that with a valid baseline, MCP-only changes select the MCP job, a shared native resolver selects all actual consumers, and docs-only changes reuse evidence."
  - "`bun tools/scripts/ci/workflows.script.ts` proves a skipped MCP job cannot advance required MCP coverage and a selected job is wired into the CI aggregate."
- ledger: {"activeMs":159100,"agent":"gpt-6.2-sol","at":"2026-12-12T02:05:21.100Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-635ef3ef-S2/certify-mcp-and-shared-consumers","wallMs":159100}
- shipped-in: `f982cc76e89d`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at 5a6e1730ace7, validate exit 0 and tests 56/56 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in this review unit at its current HEAD, which contains the re-delivery 5a6e1730ace7 (the integration merge of the same implementing un… (2) Ran exactly as declared: exit 0 with 'CI WORKFLOWS AUDIT PASS' — the audit enforces that a skipped MCP job cannot advance required MCP coverage and that select… — Independent reviewer (implementer gpt-6.2-sol). The re-delivery 5a6e1730ace7 is the integration merge of the same implementing unit; my HEAD contains it and every gate run above executed against that tree. Both declared gates pass: MCP-only changes select the MCP job, a shared native resolver selects all actual consumers, docs-only changes reuse evidence, and the workflows audit refuses skipped MCP coverage while wiring selected jobs into the CI aggregate.

### S3 — Certify shared build helpers and their executable validations
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `.github/workflows/pr.yml`
- **Gate**: type
- **Decisions**: Declare Java packaging and toolchain consumers from their actual build graph. Treat specs for shared libraries as validation input explicitly and ensure the selected jobs execute them. Keep test-only changes outside release production fingerprints and notes. Exercise changed-path selection, missing required jobs and documentation-only evidence reuse against a valid retained baseline.
- acceptance:
  - "`bun test tools/scripts/ci/ --bail` proves that editing the Java packaging toolchain helper or its spec selects its actual functional suites with a retained baseline. Shared capabilities specs select and execute their actual validation path, while documentation keeps its existing inheritance."
  - "`bun tools/scripts/ci/workflows.script.ts` proves that those selected required suites cannot be skipped when advancing certification."
  - "`bun run validate` confirms the release source rules and workflow stay consistent."
- review-state: delegated
- follow-up: x-fe226c4d

## acceptance

- `bun test tools/scripts/release/engine/tests/ --timeout 60000` includes a synthetic commit touching only the external resolver and verifies changes for its actual bundled consumers, plus a documentation-only control.
- `bun run validate` confirms the current and historical registries remain readable.
- `bun test tools/scripts/ci/ --bail` proves that with a valid baseline, MCP-only changes select the MCP job, a shared native resolver selects all actual consumers, and docs-only changes reuse evidence.
- `bun tools/scripts/ci/workflows.script.ts` proves a skipped MCP job cannot advance required MCP coverage and a selected job is wired into the CI aggregate.
- `bun test tools/scripts/ci/ --bail` proves that editing the Java packaging toolchain helper or its spec selects its actual functional suites with a retained baseline. Shared capabilities specs select and execute their actual validation path, while documentation keeps its existing inheritance.
- `bun tools/scripts/ci/workflows.script.ts` proves that those selected required suites cannot be skipped when advancing certification.
- `bun run validate` confirms the release source rules and workflow stay consistent.
