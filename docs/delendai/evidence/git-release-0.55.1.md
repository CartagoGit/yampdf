# YamPdf 0.55.1 Git release

The pre-alpha release was promoted through [PR 102](https://github.com/CartagoGit/yampdf/pull/102). [Develop certification](https://github.com/CartagoGit/yampdf/actions/runs/52390841284) covers the exact candidate `a77ccd542cbb0de32c831a917112a22867c535cd`. [Promotion CI](https://github.com/CartagoGit/yampdf/actions/runs/52392100843) certified the synthetic merge with the same tree. The final main merge is `34f5f8f70fb4de68a12b01a8e4480074bfe1933c`.

- [YamPdf 0.55.1](https://github.com/CartagoGit/yampdf/releases/tag/v0.55.1)
- [Ruby SDK 0.1.4 Git release](https://github.com/CartagoGit/yampdf/releases/tag/ruby/v0.1.4)
- [Downloads 0.1.22](https://github.com/CartagoGit/yampdf/releases/tag/downloads/v0.1.22)

All three annotated tags resolve to the main merge. The RubyGems published version remains 0.1.3. TypeScript did not change. The release used the Git promotion and npm-only registry scope, and [the Ruby candidate rehearsal](https://github.com/CartagoGit/yampdf/actions/runs/52392779887) runs with registry publication disabled.

The Docs suite passed 58 tests with 1,151 assertions after correcting the RubyGems receipt fixtures. Release recording reproduced the ledger byte for byte and preserved its registry publication entries.
