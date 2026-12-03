# YamPdf core (PROVISIONAL — roadmap S1, contract v0)

First executable core slice: a versioned neutral job contract, the stable error
code set, and a minimal TypeScript planner over the proven render session
(pinned headless-shell, lifecycle waits, target reuse, session recycling).

**This is not the final architecture.** The Rust core + C ABI (ADR-004/005,
status P) remains the production candidate; this TS layer is the provisional
neutral implementation that makes the contract executable and testable now,
per the roadmap's "small prototype producing real PDFs over a monorepo of
stubs" rule. The contract is explicitly v0 and may change before v1.

## Layout

```
core/
  contract/
    job.schema.json     # versioned neutral contract (source of truth for shape)
    errors.ts           # 13 stable error codes + YamPdfError diagnostics
    index.ts            # runtime validation mirroring the schema, units, formats
    contract.spec.ts    # accept/reject cases, codes, conversions
  planner/
    planner.ts          # render/renderBatch, session recycling, cleanup guarantee
    planner.spec.ts     # REAL PDF renders + dimension checks + orphan assertion
  index.ts              # functional API: render(), renderBatch()
```

## Guarantees (tested)

- Invalid input → `INVALID_INPUT` before any engine launch.
- Missing file → `RESOURCE_MISSING`; scss/sass before the S2 compiler →
  `UNSUPPORTED_CAPABILITY` (never a silent approximation).
- One engine session per job; recycled every `recycleEvery` renders (default
  250) to bound RSS — the trade-off measured in `docs/planning/S1-RESULTS.md`.
- Cleanup on success/error/timeout; the test suite asserts zero orphan engines.
- renderBatch concatenates through qpdf (toolbox, no browser); mixed page
  sizes keep their source MediaBoxes.

## Run

```bash
bun test core/contract
bun test core/planner      # needs the pinned engine: bun run fetch-engine
```

## Limits (honest, provisional)

- Styles: only inline `css` is executed by the planner today; `scss/sass`
  compilation through real Dart Sass is the S2 slice (the spike proves the
  path). File-based stylesheets and imports also land in S2.
- `repeat` with host callbacks, `merge/split/inspect` as public API, and
  compose arrive in S3/S4 per the roadmap.
- No packaging: workspace module, relative imports; npm/PyPI/Packagist is S5+.