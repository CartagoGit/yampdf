# YamPdf TS/JS binding (pre-alpha, contract v0)

Functional API over the private contract worker. **Importing starts nothing**:
no engine, no downloads, no daemon. One worker process per call; pure PDF ops
never launch the HTML engine.

```ts
import { render, repeat, merge, split, inspect, compose, save } from 'yampdf';

const pdf = render({ html: '<h1>Hi</h1>', size: 'A5' });
save(pdf, './out.pdf');                       // refuses overwrite by default
const labels = repeat({ repeat: { count: 100, html, styles, size } });
const perItem = await repeat({ repeat: { data, template: (item) => ({ html: `<p>${item}</p>` }) } });
```

- Host callbacks run in YOUR runtime and expand to `renderBatch` before the
  worker transport (functions cannot cross a process boundary).
- Errors carry stable codes (`INVALID_INPUT`, `OVERFLOW`, `CANCELLED`, …) via
  `YamPdfBindingError.diagnostic`.
- Use `mergeBytes([first, second])` for PDFs already held as `Buffer`,
  `Uint8Array`, or `ArrayBuffer`. The inputs are copied and merged in order
  without staging PDF files. The worker allows up to 64 inputs, 32 MiB per
  PDF and 128 MiB of decoded input in total. This is a server-side API.
  Browser `Blob` and `File` values are unsupported. Use `merge(paths)` for
  existing files.
- Node >=18 supports the built ESM and CommonJS entrypoints; declarations cover
  the same API. Build them with `bun tools/scripts/package/build-ts-binding.script.ts`.
- The worker resolves in this order: explicit `YAMPDF_WORKER`, package-local
  `yampdf-worker`, then the repository release build in a checkout. It never
  searches `PATH`.
- Engine: pinned headless-shell provisioned explicitly
  (`bun tools/scripts/engine/fetch-engine.script.ts`), or pass `enginePath`.
  Never a PATH search, never a download on import.
- `renderNative` and `nativeVersion` are optional direct C-ABI calls that
  require Bun's `bun:ffi`; Node callers should use the worker-backed API.
- Workspace-local package for now; npm publication is permission-gated (S8).
  The slim TAR carries the built package and a package-local worker link.

Tests: `bun test bindings/ts` (real PDFs, common fixtures, zero orphan engines).
