# YamPdf core (PROVISIONAL TypeScript — contract v0)

First executable core slice: a versioned neutral job contract, the stable error
code set, and a minimal TypeScript planner over the proven render session
(pinned headless-shell, lifecycle waits, target reuse, session recycling).

**This is not the final architecture — and the final one is committed, not
optional.** The owner's agreed design is ONE Rust core + C ABI compiled once
per platform, with thin per-language adapters consuming it (01-product.md,
ADR-004/005). That work is now scheduled as **roadmap S10–S12**: S10 builds the
Rust core vertical slice and measures FFI vs worker, S11 switches the Tier-1
bindings to the native core, S12 lands tiered CI and publication readiness.
Until the Rust core passes the same neutral fixtures, this TS layer remains
the executable reference (parity oracle) — it is provisional scaffolding, not
the product. The contract is explicitly v0 and may change before v1.
Sources follow the repo-wide `{name}.{type}.ts` convention (policy §3.1).

## Layout

```
core/
  contract/
    job.schema.json     # versioned neutral contract (source of truth for shape)
    errors.ts           # 13 stable error codes + YamPdfError diagnostics
    index.ts            # runtime validation mirroring the schema, units, formats
    contract.spec.ts    # accept/reject cases, codes, conversions
  planner/
    planner.ts          # render/renderBatch/repeat, recycling, cleanup guarantee
    planner.spec.ts     # REAL PDF renders + dimension checks + orphan assertion
    repeat.spec.ts      # repeat count (render once + duplicate) + host callback
  pdf/
    backend.ts          # merge/split/inspect via qpdf (toolbox) — NO engine
    backend.spec.ts     # mixed-size merge, 1-based split, inspect, no-engine proof
    compose.ts          # imposition via pypdf (toolbox) — no scaling, OVERFLOW
    compose.spec.ts     # sheet geometry within tolerance, overflow, no-engine proof
  io/
    save.ts             # explicit write: no overwrite by default, atomic rename
    save.spec.ts        # overwrite refusal/opt-in, atomicity, validation
  index.ts              # functional API: render(), renderBatch(), repeat(),
                        # merge(), split(), inspect(), compose(), save()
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
bun test core/styles       # real Dart Sass via the toolbox image
bun test core/pdf          # qpdf via the toolbox image; never starts the engine
```

## S2 landed: real styles

- `core/styles/compiler.service.ts`: css verbatim; scss/sass through real Dart Sass
  (toolbox), ordered sheets, `@import` partials against baseDir/source file,
  inline staging inside the repo cache (container-visible), stable
  COMPILE_FAILED / RESOURCE_MISSING / UNSUPPORTED_CAPABILITY diagnostics.
- Planner compiles ALL sheets before staging HTML; file stylesheets and
  htmlFile injection supported; local-font fixture verified (embedded fonts).
- `fixtures/styles/`: label.scss + _vars.scss partial + fonts.css.
- 42 tests green at S2 (`bun test core/`), tsc strict clean.

## S3 landed: PDF backend + repeat

- `core/pdf/backend.service.ts`: merge (ordered concat, mixed MediaBoxes preserved),
  split (1-based ranges, bare `N` = N–N, open `N-` = N–end), inspect (page
  count, per-page mm boxes, encryption flag) — all through qpdf in the
  toolbox, **no engine process** (tests assert the engine never starts).
  Transient docker-daemon failures retried (3 attempts); real qpdf failures
  surface `PDF_INVALID` with stderr in the diagnostic.
- `repeat`: count path renders the identical source ONCE and duplicates
  pages with qpdf (100 identical labels in ~1.4 s measured); data+template
  path runs the callback in the HOST runtime per item — never shipped to the
  engine — and a callback error cancels with `CANCELLED` + full cleanup.
- 55 tests green at S3 (`bun test core/`), tsc strict clean.

## S4 landed: compose + save

- `core/pdf/compose.service.ts`: row-major shelf imposition of source pages onto
  physical sheets (named format or [w,h]), explicit margin/gap, pypdf inside
  the ONE toolbox image (`tools/scripts/pdf/impose.script.py`, documented
  necessity exception). NO implicit scaling — a page larger than the usable
  sheet area is `OVERFLOW`; a 0.3mm fit tolerance absorbs pt/mm rounding
  between declared sizes and engine MediaBoxes (Chrome A4 ≈ 210.23mm), never
  resizes content. Returns sheet count + per-page placements (pt).
- `core/io/save.service.ts`: explicit write, refuses overwrite by default (`IO_ERROR`),
  `overwrite:true` opt-in, atomic temp-file + same-dir rename, no leftovers.
- compose is also a contract v0 job (`operation:'compose'`, inputs/sheet/
  margin/gap) executed by the planner without ever starting the engine.
- 69 tests green (`bun test core/`), tsc strict clean.

## S7 landed: engine manager (phase 1 — verified fixed version)

- `core/engine/manager.service.ts`: `ensureEngine(policy)` / `engineStatus(policy)`;
  pinned (default) and offline policies; SHA-256-verified download with size
  cap, inter-process lock (O_EXCL + stale-pid detection), traversal-safe
  extraction, atomic activation, `engine.lock.json`, revoked-pin refusal.
  Negative tests: corrupt checksum, offline-without-engine, concurrent
  provisioning, revoked pin — all honest stable codes, nothing activated.
- Planner resolves the engine through the manager (explicit `chrome` wins);
  `tools/scripts/engine/fetch-engine.script.ts` is a thin CLI over it.
- Phase 2 (auto/latest-compatible, signed metadata/TUF) deferred and
  documented in `docs/engine-management.md` — no fake "latest", no claim of
  signature verification yet.
- 97 tests green (`bun test core/ bindings/ts`), tsc strict clean.

## Limits (honest, provisional)

- rotate/extract/watermark/compress come after contract stabilization (product doc).
- No remote font/asset fetching (security policy); local roots only.
- No packaging: workspace module, relative imports; npm/PyPI/Packagist is S5+.