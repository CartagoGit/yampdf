# YamPdf JavaScript and TypeScript SDK

Generate, merge and inspect PDFs with the YamPdf native worker.

## Install

| Package manager | Command |
|---|---|
| npm | `npm install yampdf` |
| pnpm | `pnpm add yampdf` |
| Yarn | `yarn add yampdf` |
| Bun | `bun add yampdf` |

## Use

Run the following as `node report.mjs`, or import the same API into a TypeScript project.

```js
import { render, save } from 'yampdf';

const pdf = render({ html: '<h1>Invoice</h1>', size: 'A5' });
save(pdf, 'invoice.pdf');
```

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
  the same API.
- The worker resolves from `YAMPDF_WORKER`, a package-local binary or a
  repository release build when used in a checkout. An installed SDK provisions
  its exact OS, architecture and Linux libc worker from the matching GitHub
  Release on first use. It verifies the size and SHA-256 before caching the
  executable. It never searches `PATH`.
- Optionally run `npx --no-install yampdf setup` after installation to prewarm
  the worker cache before the first PDF operation. Set `YAMPDF_OFFLINE=1`, `true`, or `yes` to work
  from a verified cache (a cold miss fails before network access), or supply a local
  executable with `YAMPDF_WORKER`. Use `YAMPDF_WORKER_CACHE` to set the cache
  directory. This setting governs worker provisioning only; it does not disable
  document network access when a render job explicitly enables it.
- On managed targets, the current installed worker provisions its exact verified
  browser on the first valid HTML render and reuses the verified cache afterward.
  No browser is needed for pure PDF operations. Source checkouts keep their pinned
  default; `enginePolicy: 'pinned'` and `'offline'` never download during rendering.
  An explicit `YAMPDF_ENGINE` or `enginePath` is optional operator configuration
  and is needed on targets without a managed browser pin. See the
  [browser setup guide](https://github.com/CartagoGit/yampdf/blob/main/docs/engine-management.md).
- `renderNative` and `nativeVersion` are optional direct C-ABI calls that
  require Bun's `bun:ffi`; Node callers should use the worker-backed API.
- The npm tarball carries the SDK and the platform worker manifest. The
  download selects and caches only the worker for the current machine.

## Project and distribution

[YamPdf project](https://github.com/CartagoGit/yampdf#readme) · [TypeScript SDK source](https://github.com/CartagoGit/yampdf/tree/main/product/yampdf/bindings/ts) · [SDK distribution and compatibility](https://cartagogit.github.io/yampdf/downloads/ts/) · [npm](https://www.npmjs.com/package/yampdf)
