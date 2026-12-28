# YamPdf 0.54.0 release evidence

[YamPdf 0.54.0](https://github.com/CartagoGit/yampdf/releases/tag/v0.54.0)
and [Benchmarks 0.1.9](https://github.com/CartagoGit/yampdf/releases/tag/benchmarks/v0.1.9)
are annotated pre-alpha Git releases. Both tags point to main commit
`5b86e1dd6dbac76a6ae5f5e97605786ac88d9aed`, the merge of [PR 100](https://github.com/CartagoGit/yampdf/pull/100).
The develop candidate, the certified PR test merge, and the main merge have
tree `11f0d36fd086ebc3d24487c486a2c0550adab5d2`.
[Develop CI](https://github.com/CartagoGit/yampdf/actions/runs/52360771314)
and [promotion CI](https://github.com/CartagoGit/yampdf/actions/runs/52363520927)
covered all six required surfaces.

The release used the npm-only scope. TypeScript remained at 0.18.4, so the
release skipped npm publication. Replaying the Git release record produced
identical ledger bytes and preserved published versions, registry observations,
receipts, and publication history.
