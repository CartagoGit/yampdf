# YamPdf release v0.67.0

[Promotion #125](https://github.com/CartagoGit/yampdf/pull/125) merged the certified candidate `bfc243e2d2c7fc5f2980da20be92055ea9fc866e` at `ee52645dba3bc6db67ecd7bde1f61df7a56ecf4c`.

[Push certification](https://github.com/CartagoGit/yampdf/actions/runs/52749421650) and [promotion certification](https://github.com/CartagoGit/yampdf/actions/runs/52750850328) passed. All 5 remote annotated tags resolve to this merge and link the component and project releases.

- [v0.67.0](https://github.com/CartagoGit/yampdf/releases/tag/v0.67.0)
- [preview/v0.11.12](https://github.com/CartagoGit/yampdf/releases/tag/preview/v0.11.12)
- [benchmarks/v0.1.22](https://github.com/CartagoGit/yampdf/releases/tag/benchmarks/v0.1.22)
- [downloads/v0.1.34](https://github.com/CartagoGit/yampdf/releases/tag/downloads/v0.1.34)
- [docs/v0.1.13](https://github.com/CartagoGit/yampdf/releases/tag/docs/v0.1.13)

The standalone Preview route ships the CLI app.ui.tsx bundle, SCSS, studio controller, template library and local PDF reader in each supported locale without loading SDK example records. Existing Playground links still work. PDF.js paints the visible page. On the dashboard and SDK reader, the shared Rust WebAssembly adapter counts pages locally in a disposable worker. Browser printing still handles HTML output.

Browser tests covered switching templates, reading a two-page file, closing the reader, and continuing to read after a failed adapter request.

Recording the tagged release twice produced the same ledger. Public SDK receipts are unchanged.
