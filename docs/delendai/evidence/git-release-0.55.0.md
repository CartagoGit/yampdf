# YamPdf 0.55.0 release evidence

[YamPdf 0.55.0](https://github.com/CartagoGit/yampdf/releases/tag/v0.55.0),
[Preview 0.10.5](https://github.com/CartagoGit/yampdf/releases/tag/preview/v0.10.5)
and [Benchmarks 0.1.10](https://github.com/CartagoGit/yampdf/releases/tag/benchmarks/v0.1.10)
are annotated Git releases in the pre-alpha product lifecycle. They point to
main commit `0e20d6926cc7166170828bc75b01f6b4b8a74139`, the merge of
[PR 101](https://github.com/CartagoGit/yampdf/pull/101). The develop candidate,
certified PR test merge and main merge share tree
`8b47ff26efa791b1eab05baa0d2d145f5a3b24ce`.
[Develop CI](https://github.com/CartagoGit/yampdf/actions/runs/52376954754)
and [promotion CI](https://github.com/CartagoGit/yampdf/actions/runs/52379997450)
covered all six required surfaces.

The release used the npm-only scope. TypeScript remained at `0.18.4`, so
the release skipped a new package upload. The independent
[OIDC maintenance run](https://github.com/CartagoGit/yampdf/actions/runs/52380723484)
removed the historical `alpha` alias. Anonymous npm metadata confirmed
`latest` and `prealpha` at `0.18.4` and the explicit historical version
`0.14.0-alpha.1` remained available.

A fresh anonymous registry check on 2026-12-29 confirmed that the `alpha`
alias remains absent and both `latest` and `prealpha` resolve to `0.18.4`.
The explicit historical and current tarballs downloaded successfully and
matched their registry-published integrity values.
[Public tags](https://registry.npmjs.org/-/package/yampdf/dist-tags) ·
[Historical version](https://registry.npmjs.org/yampdf/0.14.0-alpha.1) ·
[Current version](https://registry.npmjs.org/yampdf/0.18.4)

| Downloaded archive | Bytes | SHA-256 |
| --- | ---: | --- |
| `yampdf-0.14.0-alpha.1.tgz` | 56,176 | `bb5ae605f0b4296be1d54e616dae0896bfdc6fd64240aca75780cd513b1e2d45` |
| `yampdf-0.18.4.tgz` | 57,695 | `b08e8dbf5e7191a8e09da3dc94a4d8046a031748a0c65fe7f995361d357ab427` |

The `0.18.4` SHA-256 also matches the verified npm receipt in
[`releases/state.json`](../../../releases/state.json).

The owner authorized the separate
[initial RubyGems publication](https://github.com/CartagoGit/yampdf/actions/runs/52380485801)
of the exact `ruby/v0.1.3` archive from its original promotion. Its public
installation and provenance require a separate receipt. Replaying the Git
release record produced identical ledger bytes and preserved published versions,
publication receipts and publication history.
