# YamPdf Python 0.15.0 public distribution evidence

The independently released Python component is [python/v0.15.0](https://github.com/CartagoGit/yampdf/releases/tag/python/v0.15.0), promotion #75, commit `b72554881b4195fcd31a447a7d772cb56bccf6d9`. The publisher was authorized by the certified [project v0.40.0 pre-alpha release](https://github.com/CartagoGit/yampdf/releases/tag/v0.40.0), promotion #78, main commit `11ef774806aeb8d6237411a28cd6af9ef5404c22`.

The [public PyPI package](https://pypi.org/project/yampdf/0.15.0/) exposes the exact first candidate files, both non-yanked:

| Archive | Bytes | SHA-256 |
| --- | ---: | --- |
| `yampdf-0.15.0-py3-none-any.whl` | 19700 | `e8f0939bbc50d0c71b8a9c9ca7feea13423a4156f5ceebc36bc432d90ce5db85` |
| `yampdf-0.15.0.tar.gz` | 19350 | `fbcaa38afe0b25984535ed43e16f3bdab0e30ebebffd3a9e948e01ee57667415` |

[Publisher run 50689313894](https://github.com/CartagoGit/yampdf/actions/runs/50689313894), attempt 1, succeeded in its certified candidate and private qualification jobs, then failed in the publisher step after the archives became public. The exact candidate directory was downloaded and its `SHA256SUMS` checked before retrying. Attempt 2 rebuilt different archive bytes and refused to replace the immutable public version. GitHub removed the first-attempt artifacts after the rerun, so their original private proof cannot be downloaded again.

The explicit read-only recovery recorder verifies the original failed publish attempt, the original independently certified package and workflow promotions, the retained exact candidate, the anonymously downloaded public archive bytes, and two fresh independent installed consumer proofs. The original qualification job succeeded. Fresh private qualification and ordinary public install use the first candidate archive bytes, including the official worker and pinned browser manifests. Public installation selected `yampdf==0.15.0` from `https://pypi.org/simple`. Both proof runs generated an A5 PDF, inspected one page, merged two pages, checked qpdf and text, and ran warm in a physically disconnected container. Each scratch directory and runtime process was removed.

| Proof | Cold render | Disconnected warm render | Receipt SHA-256 |
| --- | ---: | ---: | --- |
| Exact original candidate | 9511 ms | 1509 ms | `08b448c0c261f694b28977224a406ee8bb1f98f887b69c6a297afe3ef454471d` |
| Ordinary public PyPI installation | 8745 ms | 1460 ms | `338eeea9f523f4a4d1e33d9d3a151fd087349cf6b9524c71d88d3aa891992fdc` |

These are measured single-host consumer proofs. The normal recorder continues to require exact successful same-run publisher artifacts. The recovery path records the failed original attempt and fresh qualification identities explicitly, with no registry write. Future publication must produce reproducible archives. The already published version and its bytes are immutable.
