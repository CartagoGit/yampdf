# YamPdf npm 0.19.0 public distribution evidence

The protected GitHub Actions workflow published `yampdf@0.19.0` using OIDC
from the certified project release at `f3a0a02101228b2ad680f090533d1666b640731b`.
The public tarball matched the hosted candidate byte for byte with SHA-256
`0d20d5aa25aa5d18c488b76a8413b49d9285acadb30dd18e23f48323349a5331`.
[Protected workflow](https://github.com/CartagoGit/yampdf/actions/runs/52453410168)
[TypeScript release and assets](https://github.com/CartagoGit/yampdf/releases/tag/ts/v0.19.0)

The anonymous public registry resolved both `latest` and `prealpha` to
`0.19.0`. A separate exact installation reported zero invalid and zero
missing entries when checked with `npm audit signatures`.
[Registry metadata](https://registry.npmjs.org/yampdf/0.19.0)
[Public provenance](https://registry.npmjs.org/-/npm/v1/attestations/yampdf@0.19.0)

The Linux x64 glibc consumer ran ordinary `npm install yampdf` from an
empty project, selected the certified worker, rendered a PDF, and rendered
again with Docker networking disabled. qpdf and Poppler verified the output.
The recorder ties the resulting ledger receipt to the exact certified
release, public archive integrity, and independent consumer result.
