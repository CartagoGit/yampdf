# YamPdf release v0.63.3

[Promotion #118](https://github.com/CartagoGit/yampdf/pull/118) merged the certified candidate `af1a5ea7d0da6edd7a1d76e780bd85acccb4c7a4` at `d386454cc8ba719783d97af9ee88a9c7a3a744c2`.

[Push certification](https://github.com/CartagoGit/yampdf/actions/runs/52675718828) and [promotion certification](https://github.com/CartagoGit/yampdf/actions/runs/52677438090) passed. All ten remote annotated tags resolve to this merge. Each component release links back to the project release.

- [v0.63.3](https://github.com/CartagoGit/yampdf/releases/tag/v0.63.3)
- [core/v0.19.4](https://github.com/CartagoGit/yampdf/releases/tag/core/v0.19.4)
- [ts/v0.19.4](https://github.com/CartagoGit/yampdf/releases/tag/ts/v0.19.4)
- [python/v0.18.4](https://github.com/CartagoGit/yampdf/releases/tag/python/v0.18.4)
- [preview/v0.11.6](https://github.com/CartagoGit/yampdf/releases/tag/preview/v0.11.6)
- [runner/v0.1.34](https://github.com/CartagoGit/yampdf/releases/tag/runner/v0.1.34)
- [benchmarks/v0.1.17](https://github.com/CartagoGit/yampdf/releases/tag/benchmarks/v0.1.17)
- [downloads/v0.1.29](https://github.com/CartagoGit/yampdf/releases/tag/downloads/v0.1.29)
- [docs/v0.1.6](https://github.com/CartagoGit/yampdf/releases/tag/docs/v0.1.6)
- [external-mcp/v0.1.3](https://github.com/CartagoGit/yampdf/releases/tag/external-mcp/v0.1.3)

This alpha patch reuses identical embedded TrueType programs during PDF merges, keeps benchmark charts readable on phones and improves the layout of download observations. The Downloads export preserves the original observation order.

## Verification scope

A local merge of 64 copies of the benchmark résumé shrank from 1,733,777 to 305,629 bytes. Text extracted with `pdftotext -layout` and page pixels from `pdftoppm -r 120` matched the baseline. This case shares both font programs across all inputs. It does not predict savings for unrelated documents.

The [benchmark refresh](https://github.com/CartagoGit/yampdf/actions/runs/52675718911) retained 16 current paired comparisons of previously published packages. The shipping label failed the 0.5 pt width tolerance and is excluded. A local render with core 0.19.4 also measured 282.96 pt for 100 mm (283.46 pt expected).

The Git ledger was recorded twice with identical output and unchanged registry receipts. Public package availability requires separate consumer evidence.
