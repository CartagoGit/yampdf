# YamPdf release v0.73.0

[Promotion #133](https://github.com/CartagoGit/yampdf/pull/133) merged the certified candidate `fc1418abb0b63a63bf80c9b3cfef0b39dd06ac99` at `24ed9a7b53dbec19f0b0f6ec9b18a20b4e30ed82` with an identical Git tree.

[Push certification](https://github.com/CartagoGit/yampdf/actions/runs/52883267413) and [promotion certification](https://github.com/CartagoGit/yampdf/actions/runs/52885442300) passed. All four annotated tags point to the merge and have public release notes.

- [v0.73.0](https://github.com/CartagoGit/yampdf/releases/tag/v0.73.0)
- [preview/v0.11.19](https://github.com/CartagoGit/yampdf/releases/tag/preview/v0.11.19)
- [docs/v0.1.20](https://github.com/CartagoGit/yampdf/releases/tag/docs/v0.1.20)
- [external-mcp/v0.1.9](https://github.com/CartagoGit/yampdf/releases/tag/external-mcp/v0.1.9)

Chromium checks selected the second invoice row through the Pages preset picker. The draft, print input and exported HTML carried the selected invoice. A custom callback blocked printing and did not run. The server test checked the final PDF and recovery from an out-of-range row selection. Text extraction from the downloaded CLI PDF confirmed invoice FF-2026-186 and its purchase order. Picker heights matched without horizontal panel overflow at ten widths from 320 to 1440 pixels. Changing the language while the picker was open updated both labels. A separate failing test with Bun bail verified browser and server cleanup.

Recording this release twice produced an identical ledger. Public SDK package versions are unchanged.
