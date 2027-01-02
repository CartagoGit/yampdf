# YamPdf 0.60.0 public distribution receipts

This evidence index binds the public package and native SDK receipts recorded in
`releases/state.json` to the certified release. Every listed workflow ran from
`main` at commit `eb733bafe8ce2a7499b63a9a171ce972d2459166`, promoted by PR 112.
The project tag is `v0.60.0` and the lifecycle is alpha.

| Distribution | Component release | Workflow run and attempt | Exact successful evidence |
| --- | --- | --- | --- |
| npm | `ts/v0.19.1` | [52607841659](https://github.com/CartagoGit/yampdf/actions/runs/52607841659), publication attempt 1; attachment retry 2 | Publisher succeeded on attempt 1. Only `attach-npm-assets` failed on attempt 1; attempt 2 archived the exact public tarball without rerunning the publisher. Candidate artifact `registry-candidate-52607841659-1`, SHA-256 `4378e4ba3b17ee2e0efc91a5211b24e49e6701f1db75abde64dffbfd6928003a`. |
| crates.io | `core/v0.19.1` | [52607899548](https://github.com/CartagoGit/yampdf/actions/runs/52607899548), attempt 1 | Candidate artifact SHA-256 `973437ffdae2345722871462a7c871541acc3cd1d06b679d823caef0d712f9a0`; publication artifact SHA-256 `99a65f8e7416f0179463534a06ee851d051f6e0f466f562f878e2a2ece262aa5`; public consumer artifact SHA-256 `4d25235377992edc1c2d5f5d86c159a2a0c9941acdf540755751c21f7445ef18`. |
| PyPI | `python/v0.18.1` | [52607870552](https://github.com/CartagoGit/yampdf/actions/runs/52607870552), attempt 1 | Candidate artifact SHA-256 `5e5ec613c91b1b8509f13e86783cb269288d8a145df9d1739c2f3c3dea8497cb`; publication artifact SHA-256 `88f0123cd127f0360b77f1da70daf60640a441e0c7a65f6cdd6cc5b8b646b863`; public consumer artifact SHA-256 `46b69edba7db2635828b3192270376010f9d0bdd5f2d7abfd08c10f860c98844`; private candidate proof artifact SHA-256 `6afd115d444b2c8590ab874a89b6febb28f48dcc17d9dcc11b24c8722af4e8c0`. |
| Native SDK | `core/v0.19.1` | [52607932927](https://github.com/CartagoGit/yampdf/actions/runs/52607932927), attempt 1 | Private consumer artifact SHA-256 `1602089374ae19d671a72dd181dd468a82fb336a82df0c046968f77ba0d34914`; native release artifact SHA-256 `2b0d0e5ebc0f81af6cbaea11af18a1eb58a24a5e62c047de83ac9b34c63b3dd0`. The recorded public archive is `yampdf-native-sdk-linux-x64-glibc-0.19.1.tar.gz`, SHA-256 `3102d0d38a4bc86722f164acd8b3eeb08e7c10c089516d096442597480be6e90`; attached public evidence SHA-256 `c18f4a2d3009ce4c0aeff42887b726e2839735359b73420de81d747ee12a1e9a`. |

Reconciliation used the existing Release Engine recorders for npm, crates.io,
PyPI and the native SDK. Those recorders verified the exact project and
component tags, promotion, publisher workflow evidence, registry bytes or
release assets, and the required public consumer evidence before updating the
ledger. The npm receipt retains its original successful publication attempt and
records the attachment-only retry separately. The crates.io and Python
recorders independently verified the public consumer evidence and package
integrity; the native recorder verified the attached archive, checksum,
attestation and C99/C++11 evidence.

Raw hosted workflow artifacts and API snapshots are retained in the local
ignored checkpoint `.cache/yampdf/checkpoints/release-0.60.0/receipts/`. They
are reproducibility evidence and are not committed into the repository.
