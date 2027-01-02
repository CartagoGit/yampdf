# YamPdf 0.51.0 release evidence

The [0.51.0 Git release](https://github.com/CartagoGit/yampdf/releases/tag/v0.51.0)
is pre-alpha. The annotated tag identifies the main merge
`d0028818bf7e16f94eac61f2e192e09f3a7fe780` of
[PR #96](https://github.com/CartagoGit/yampdf/pull/96). Its tree matches the
certified develop candidate `44a388af1c93653432829b43e01f7a741b9558ad`.
The [develop certification](https://github.com/CartagoGit/yampdf/actions/runs/52299261773)
and the [promotion certification](https://github.com/CartagoGit/yampdf/actions/runs/52303337340)
both passed.

The Git release kept the independent SDK and application versions. npm
remains at 0.18.3 from its earlier publication. The release ran with
`--npm-only` and the engine skipped npm dispatch because its version was
unchanged. The ledger replay produced identical bytes and preserved every
existing published version and registry receipt.

The [exact packaged Preview rehearsal](https://github.com/CartagoGit/yampdf/actions/runs/52303784659)
selected the eight original workers from v0.50.2. The restored workflow
artifact `18052548685` has SHA-256
`613bc07bcb6677fadf7b97a005320c7698f214842e5cf6b5976fd3b64a805955`.
The certified original build artifact `18047648420` has SHA-256
`e4281430bbd9da2a70119f7be5c081176633756b09854cc9d44a01c778a52af2`.
This evidence verifies the build selection and its original identity.
The installed SDK and browser results are tracked in that workflow.
