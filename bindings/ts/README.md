# YamPdf TS/JS binding (PROVISIONAL v0 — pre-alpha)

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
- Engine: pinned headless-shell provisioned explicitly
  (`bun tools/scripts/engine/fetch-engine.script.ts`), or pass `enginePath`.
  Never a PATH search, never a download on import.
- Workspace-local package for now; npm publication is permission-gated (S8).
  The package currently runs from the repo (worker path resolved relative to
  the repo root); standalone packaging ships in the slim TAR.

Tests: `bun test bindings/ts` (real PDFs, common fixtures, zero orphan engines).