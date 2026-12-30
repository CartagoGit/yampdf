# Public SDK checks for v0.63.0

[Promotion #115](https://github.com/CartagoGit/yampdf/pull/115) produced [v0.63.0](https://github.com/CartagoGit/yampdf/releases/tag/v0.63.0) at `0aac8f0defc189c66735bdefcd457592c083cad3`. The [release ledger](../../../releases/state.json) holds the machine-readable receipts.

## Public consumer checks

- [Run 52649265085](https://github.com/CartagoGit/yampdf/actions/runs/52649265085) — npm installed yampdf without a version constraint on Node v22.24.0. Cold and disconnected warm renders each produced one A5 page and passed qpdf, geometry and text checks.
- [Run 52649286259](https://github.com/CartagoGit/yampdf/actions/runs/52649286259) — PyPI served the wheel and source archive. Both attestations identify the main publishing workflow. The public consumer verified installation and disconnected warm rendering.
- [Run 52649306042](https://github.com/CartagoGit/yampdf/actions/runs/52649306042) — The public crates.io consumer installed the dependency, rendered PDFs, and verified the command line and page inspection.
- [Run 52649329421](https://github.com/CartagoGit/yampdf/actions/runs/52649329421) — The Linux x64 glibc SDK passed C99 and C++11 consumer checks. This result is specific to that platform.

## Downloaded archives

SHA-256 digests of the public downloads on 2026-12-30.

- [yampdf-0.19.2.crate](https://static.crates.io/crates/yampdf/yampdf-0.19.2.crate) — `d8085e25075f01287041a2e5c61121669e2b4c390c0fc51908e8b45d945d2860`
- [yampdf-0.19.2.tgz](https://registry.npmjs.org/yampdf/-/yampdf-0.19.2.tgz) — `7a0ca7e92731ff7e1e528c9490d76ae33386c02d8b5d396cf51b0cd168d8c4a2`
- [yampdf-0.18.2-py3-none-any.whl](https://files.pythonhosted.org/packages/2e/b0/7fca791686e04a5789266abe965601f23a6c6458add46c714307a805ec71/yampdf-0.18.2-py3-none-any.whl) — `44c207e3ac4191214ae8c08bdfee1b1120f6c72a87eb84217a507ac1ea0bd0a3`
- [yampdf-0.18.2.tar.gz](https://files.pythonhosted.org/packages/81/25/b83458c1d32d71eee72f9e2e847aecdca6d3856e0c710069c31d674936c9/yampdf-0.18.2.tar.gz) — `4de85fa174468659b97c12c2234d29b820fdf912c8ca175e8dcf2a7076f5fbea`
- [yampdf-native-sdk-linux-x64-glibc-0.19.2.tar.gz](https://github.com/CartagoGit/yampdf/releases/download/core/v0.19.2/yampdf-native-sdk-linux-x64-glibc-0.19.2.tar.gz) — `d5f3bfa17dd0c7a05bb181adbe86341ac96522d8d564c87aed8e4ddd37624fbc`
