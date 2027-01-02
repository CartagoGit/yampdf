# YamPdf release v0.64.2

[Promotion #121](https://github.com/CartagoGit/yampdf/pull/121) merged the certified candidate `c4032f4118f4a9a5b02ac11612805abbad3b91fe` at `be545b3efa2d5fed3237db86edcd64c0671bba37`.

[Push certification](https://github.com/CartagoGit/yampdf/actions/runs/52700834441) and [promotion certification](https://github.com/CartagoGit/yampdf/actions/runs/52703317189) passed. All 8 remote annotated tags resolve to this merge. Each component release links back to the project release.

- [v0.64.2](https://github.com/CartagoGit/yampdf/releases/tag/v0.64.2)
- [core/v0.19.6](https://github.com/CartagoGit/yampdf/releases/tag/core/v0.19.6)
- [ts/v0.19.6](https://github.com/CartagoGit/yampdf/releases/tag/ts/v0.19.6)
- [python/v0.18.6](https://github.com/CartagoGit/yampdf/releases/tag/python/v0.18.6)
- [preview/v0.11.8](https://github.com/CartagoGit/yampdf/releases/tag/preview/v0.11.8)
- [runner/v0.1.36](https://github.com/CartagoGit/yampdf/releases/tag/runner/v0.1.36)
- [docs/v0.1.9](https://github.com/CartagoGit/yampdf/releases/tag/docs/v0.1.9)
- [external-mcp/v0.1.5](https://github.com/CartagoGit/yampdf/releases/tag/external-mcp/v0.1.5)

This alpha patch compresses eligible page dictionaries in buffered merges and repeats. Stream payloads stay direct. Oversized graphs retain the plain writer.

Local checks on the ordered 10 and 64 page fixtures reduced output from 2,613 to 1,773 bytes and from 15,153 to 9,107 bytes. Both outputs passed qpdf and retained their page boxes, text and pixels at 120 dpi.

The first candidate failed the existing repeat size requirement after merge output shrank. The shared writer reduced a 200-page repeat from 52,070 to 9,155 bytes locally. Merging the document 200 times produced 143,763 bytes. Both files passed qpdf and contained the same 200 text markers. The [corrected core suite](https://github.com/CartagoGit/yampdf/actions/runs/52700381781) passed without changing the fourfold size requirement.

The release ledger was generated twice from the same tagged revision with identical output. Public distribution receipts remain separate until verification.
