# First alpha release

[Promotion #112](https://github.com/CartagoGit/yampdf/pull/112) merged the [certified source](https://github.com/CartagoGit/yampdf/actions/runs/52604188453) after the [promotion checks](https://github.com/CartagoGit/yampdf/actions/runs/52607122531) passed. The main commit `eb733bafe8ce2a7499b63a9a171ce972d2459166` has the same tree as the tested head `ebbd676114a2c4a43d7e830ae921ba385bf1c2fd`.

The fixed [alpha milestone](https://github.com/CartagoGit/yampdf/releases/tag/alpha) and the numeric [project release](https://github.com/CartagoGit/yampdf/releases/tag/v0.60.0) both include the pre-alpha history and the [roadmap to beta](../../planning/ROADMAP.md#alpha-to-beta). The milestone identifies the transition once. Later alpha releases keep their own numeric tags.

## GitHub verification

All eleven remote annotated tags resolve to the main commit above. Each has a GitHub Release with nonempty notes. The following nine component versions changed.

- [benchmarks/v0.1.11](https://github.com/CartagoGit/yampdf/releases/tag/benchmarks/v0.1.11)
- [core/v0.19.1](https://github.com/CartagoGit/yampdf/releases/tag/core/v0.19.1)
- [docs/v0.1.0](https://github.com/CartagoGit/yampdf/releases/tag/docs/v0.1.0)
- [downloads/v0.1.25](https://github.com/CartagoGit/yampdf/releases/tag/downloads/v0.1.25)
- [external-mcp/v0.1.0](https://github.com/CartagoGit/yampdf/releases/tag/external-mcp/v0.1.0)
- [preview/v0.11.1](https://github.com/CartagoGit/yampdf/releases/tag/preview/v0.11.1)
- [python/v0.18.1](https://github.com/CartagoGit/yampdf/releases/tag/python/v0.18.1)
- [runner/v0.1.31](https://github.com/CartagoGit/yampdf/releases/tag/runner/v0.1.31)
- [ts/v0.19.1](https://github.com/CartagoGit/yampdf/releases/tag/ts/v0.19.1)

## Package verification

The [ten-consumer qualification](public-distribution-matrix.md#public-consumer-qualification-for-v0590) covers the last pre-alpha baseline. Each changed package needs its own public installation receipt before its published version advances in the ledger. The native C and C++ archive targets Linux x64 with glibc.
