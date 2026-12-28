# YamPdf npm 0.18.4 public distribution evidence

The [protected npm workflow](https://github.com/CartagoGit/yampdf/actions/runs/52322678962)
published [yampdf 0.18.4](https://www.npmjs.com/package/yampdf/v/0.18.4)
from the [certified project release](https://github.com/CartagoGit/yampdf/releases/tag/v0.52.0).
The [TypeScript release](https://github.com/CartagoGit/yampdf/releases/tag/ts/v0.18.4)
carries the exact tarball and its checksum. The public npm tarball, the hosted
registry candidate, and the GitHub release asset had identical bytes
with SHA-256 `b08e8dbf5e7191a8e09da3dc94a4d8046a031748a0c65fe7f995361d357ab427`.

The anonymous registry resolved both `latest` and `prealpha` to 0.18.4.
An ordinary exact npm installation passed `npm audit signatures` with no missing
or invalid signatures or attestations. The
[public provenance](https://registry.npmjs.org/-/npm/v1/attestations/yampdf@0.18.4)
is available from npm.

An independent Linux x64 glibc consumer installed from an empty npm project,
rendered the expected PDF, and rendered again in Docker with networking disabled.
qpdf and Poppler verified the output. The release recorder checked the exact
public archive and installation receipt before updating the ledger. Other
registry versions and receipts remained byte-identical.
