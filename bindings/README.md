# YamPdf bindings (PROVISIONAL v0 — pre-alpha, roadmap S5)

Functional wrappers over the private NATIVE contract worker (`yampdf-worker`, Rust;
framed stdin/stdout protocol). **Importing/include starts nothing**: no engine,
no downloads, no daemon, no postinstall scripts. One worker process per call;
pure PDF operations never launch the HTML engine.

| Package | Path | Runtime | Test |
|---|---|---|---|
| TS/JS (`yampdf`) | `bindings/ts` | Bun or Node ≥18 (worker transport: zero deps) | `bun test bindings/ts` |
| Python (`yampdf`) | `bindings/python` | stdlib ≥3.8, spawns native worker | toolbox: `python3 bindings/python/tests/test_contract.py` |
| PHP (`yampdf/yampdf`) | `bindings/php` | ≥7.4, proc_open (argv array, no shell) | toolbox: `php bindings/php/tests/contract.php` |

Both foreign-language suites: `bun tools/scripts/bindings/test-bindings.script.ts`.

Shared rules (all bindings):
- Host callbacks (`repeat` data+template) run in the CALLER's runtime and are
  expanded to `renderBatch` before the transport — functions never cross it.
- Stable error codes surface as typed errors (`YamPdfBindingError`,
  `yampdf.YamPdfError`, `YamPdf\YamPdfException`) with `code/operation/message`.
- Engine: pinned headless-shell provisioned explicitly, or an explicit
  `enginePath`/`engine_path` option. Never PATH search, never download on import.
- `save` refuses overwrite by default; atomic temp+rename.
- Workspace-local packages for now; registry publication is permission-gated
  and standalone packaging (worker path resolution) ships in the slim TAR.