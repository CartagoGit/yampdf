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
- The worker resolves from `YAMPDF_WORKER`, a package-local binary or a
  repository release build when used in a checkout. An installed SDK provisions
  its exact OS, architecture and Linux libc worker from the matching GitHub
  Release on first use. It verifies the size and SHA-256 before caching the
  executable. It never searches `PATH`.
- After installation, run `npx --no-install yampdf setup` to provision the worker
  before the first PDF operation. Set `YAMPDF_OFFLINE=1`, `true`, or `yes` to work
  from a verified cache (a cold miss fails before network access), or supply a local
  executable with `YAMPDF_WORKER`. Use `YAMPDF_WORKER_CACHE` to set the cache
  directory. This setting governs worker provisioning only; it does not disable
  document network access when a render job explicitly enables it.
- Engine: pinned headless-shell provisioned explicitly
  (`bun tools/scripts/engine/fetch-engine.script.ts`), or pass `enginePath`.
  Never a PATH search, never a download on import.
- `renderNative` and `nativeVersion` are optional direct C-ABI calls that
  require Bun's `bun:ffi`; Node callers should use the worker-backed API.
- The slim TAR carries the built package and a package-local worker link.

Tests: `bun test product/yampdf/bindings/ts/test` (real PDFs, common fixtures, zero orphan engines).
