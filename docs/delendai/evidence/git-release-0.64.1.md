# YamPdf release v0.64.1

[Promotion #120](https://github.com/CartagoGit/yampdf/pull/120) merged the certified candidate `c23ec92441f916edf0d1369e2c4bda447663ac89` at `9daed9fd304f240a05bb0bda2a84132bb29b0aa3`.

[Push certification](https://github.com/CartagoGit/yampdf/actions/runs/52688111289) and [promotion certification](https://github.com/CartagoGit/yampdf/actions/runs/52690102091) passed. All 9 remote annotated tags resolve to this merge. Each component release links back to the project release.

- [v0.64.1](https://github.com/CartagoGit/yampdf/releases/tag/v0.64.1)
- [core/v0.19.5](https://github.com/CartagoGit/yampdf/releases/tag/core/v0.19.5)
- [ts/v0.19.5](https://github.com/CartagoGit/yampdf/releases/tag/ts/v0.19.5)
- [python/v0.18.5](https://github.com/CartagoGit/yampdf/releases/tag/python/v0.18.5)
- [preview/v0.11.7](https://github.com/CartagoGit/yampdf/releases/tag/preview/v0.11.7)
- [runner/v0.1.35](https://github.com/CartagoGit/yampdf/releases/tag/runner/v0.1.35)
- [downloads/v0.1.30](https://github.com/CartagoGit/yampdf/releases/tag/downloads/v0.1.30)
- [docs/v0.1.8](https://github.com/CartagoGit/yampdf/releases/tag/docs/v0.1.8)
- [external-mcp/v0.1.4](https://github.com/CartagoGit/yampdf/releases/tag/external-mcp/v0.1.4)

This alpha patch shares identical font resource dictionaries across merged pages. Downloads pairs related fields on narrow screens while retaining table headers and expanding source evidence to the full available width.

Local checks using the 10 and 64 page ordered memory fixtures reduced output from 2,717 to 2,613 bytes and from 16,002 to 15,153 bytes respectively. qpdf validated each file. Text and raster bytes at 120 dpi matched the previous engine for both fixtures. Mixed font maps and pages with additional resource types stay independent.

The release ledger was generated twice from the same tagged revision with identical output. Public distribution receipts remain separate until verification.
