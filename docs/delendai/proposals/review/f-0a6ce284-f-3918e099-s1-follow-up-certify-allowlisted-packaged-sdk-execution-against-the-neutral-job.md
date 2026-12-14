---
id: f-0a6ce284
title: "f-3918e099 S1 follow-up: Certify allowlisted packaged SDK execution against the neutral job"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-13
follows: f-3918e099 S1
---

# f-0a6ce284 — f-3918e099 S1 follow-up: Certify allowlisted packaged SDK execution against the neutral job

## goal

Meet the criteria mai-code-2-flash found unmet in f-3918e099 S1:

- `YAMPDF_SDK_EXECUTION_PROOF=package YAMPDF_SDK_EXECUTION_TEST_PLAN=.cache/yampdf/sdk-execution-integration/plan.json bun test apps/preview/tests/sdk-execution.spec.ts --bail` exercises actual locally built npm, Python wheel and Composer consumer artifacts through their public entrypoints with the same synthetic render and repeat inputs. Compare shared-core page count, geometry and visible raster content. Verify receipt metadata matches the actual container OS/arch, runtime/version and SDK/package version rather than the label or host Preview process. The test must distinguish an unavailable selected SDK from a successful native execution.: failed explicitly with ENOENT plan.json; package integration did not execute

## why

The review of f-3918e099 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-3918e099: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Certify allowlisted packaged SDK execution against the neutral job
- **Status**: review
- **Files**: `libs/capabilities/capability.model.ts`, `libs/capabilities/capability-compiler.service.ts`, `product/yampdf/bindings/capability.schema.json`, `product/yampdf/bindings/ts/capability.json`, `product/yampdf/bindings/python/capability.json`, `product/yampdf/bindings/php/capability.json`, `new:libs/capabilities/sdk-execution.model.ts`, `new:apps/preview/src/server/sdk-execution.service.ts`, `apps/preview/src/server/projection-resource.service.ts`, `new:apps/preview/tests/sdk-execution.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`YAMPDF_SDK_EXECUTION_PROOF=package YAMPDF_SDK_EXECUTION_TEST_PLAN=.cache/yampdf/sdk-execution-integration/plan.json bun test apps/preview/tests/sdk-execution.spec.ts --bail` exercises actual locally built npm, Python wheel and Composer consumer artifacts through their public entrypoints with the same synthetic render and repeat inputs. Compare shared-core page count, geometry and visible raster content. Verify receipt metadata matches the actual container OS/arch, runtime/version and SDK/package version rather than the label or host Preview process. The test must distinguish an unavailable selected SDK from a successful native execution. — proven by apps/preview/tests/sdk-execution.spec.ts"
- shipped-in: `6f3c7f5ec2fb`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `YAMPDF_SDK_EXECUTION_PROOF=package YAMPDF_SDK_EXECUTION_TEST_PLAN=.cache/yampdf/sdk-execution-integration/plan.json bun test apps/preview/tests/sdk-execution.spec.ts --bail` exercises actual locally built npm, Python wheel and Composer consumer artifacts through their public entrypoints with the same synthetic render and repeat inputs. Compare shared-core page count, geometry and visible raster content. Verify receipt metadata matches the actual container OS/arch, runtime/version and SDK/package version rather than the label or host Preview process. The test must distinguish an unavailable selected SDK from a successful native execution.
