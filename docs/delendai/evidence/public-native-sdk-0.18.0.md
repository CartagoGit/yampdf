# Public C and C++ SDK 0.18.0

The shared Linux x64 glibc archive is available from the [Core 0.18.0 release](https://github.com/CartagoGit/yampdf/releases/tag/core/v0.18.0). It identifies the certified [YamPdf 0.56.0 promotion](https://github.com/CartagoGit/yampdf/pull/103) at `df526d1c6727a533f7cf857d016b438c41f05f39`.

- The downloaded archive is 4,394,699 bytes. Its SHA-256 is `f753e5498319643cfd0ee9cd9ed73ab4129ea61cd5eeace004a9d6df5d542a64`.
- Admission verified the public checksum, release evidence, SBOM digest and GitHub attestations. The [producer workflow](https://github.com/CartagoGit/yampdf/actions/runs/52410358890) tested the actual staged archive before publishing it.
- Fresh isolated C99 and C++11 consumers installed the public archive and passed PDF verification. The local loader emitted weak `GLIBC_2.39` symbol-version warnings. Both consumers and the PDF checks completed successfully.

This verification covers the shared native archive. The crates.io package retains its own independent registry receipt.
