# YamPdf npm 0.17.0 publication evidence

The public `yampdf@0.17.0` tarball matches the certified candidate for
`v0.43.0` and the TypeScript component tag `ts/v0.17.0`. The promotion
merged the certified source at `7249c22bc038ce36944724402e58e4f895307068`.
The registry exposed both `latest` and `prealpha` at `0.17.0` at the time
of verification.

- [npm package version](https://www.npmjs.com/package/yampdf/v/0.17.0)
- [Certified promotion](https://github.com/CartagoGit/yampdf/pull/86)
- [OIDC run, attempt 1](https://github.com/CartagoGit/yampdf/actions/runs/52140191023/attempts/1)
- [Archived candidate and checksum](https://github.com/CartagoGit/yampdf/releases/tag/ts/v0.17.0)

The tarball SHA-256 is `0354888932b6dca4e33f3cd4d2c20d0bbcfac31aad5bf9fdeb4bbc54f721a6be`.
The public registry integrity is
`sha512-4ATtAO5jWct34D3pfwBKqz/lnIMN9YnErbQSOu92YD1ET2zow8Qp5Mr8SJGTr+ap6Rf7OIBl2gExP3vgqJKyJQ==`.

## Public consumer

An isolated Linux x64 glibc consumer using Node `22.24.0` ran ordinary
`npm install yampdf` from the public registry. The installation resolved
only the top-level `yampdf` package and its lockfile matched the registry
integrity. The package import left the native caches untouched. The first
render provisioned the verified worker and browser and produced a one-page
A5 PDF. The warm invocation reproduced the expected page size, page count
and text with networking disabled. Both outputs passed qpdf and Poppler
checks. The consumer confirmed process exit and removed its temporary
directory.

The raw public consumer receipt has SHA-256
`738719f47d3fdb7e1cc5de86c6a65e0918f2d94d5a276a943fde364a11ee55dc`.
It records 3,005 ms for the package install, 8,932 ms for the cold render
including provisioning, and 1,598 ms for the disconnected warm render.
These are measurements from this run.

## Hosted Preview proof

The packaged Preview job for promotion 86 used the same 56,841-byte npm
tarball as the public registry. The TypeScript rehearsal receipt and the
public download matched the release ledger's SHA-256, and the download also
matched the registry's SHA-512 integrity. The hosted receipt identifies main
commit `7249c22bc038ce36944724402e58e4f895307068` and the Linux x64 glibc
worker SHA-256
`58642d09ad9a86b7ce6c7f9e9613a308a5b6c7b806e630c2aa5e32b8124b56f7`.
The worker checksum also matches the project release asset and the ordinary
public consumer receipt above.

The hosted JUnit report records 91 passing tests and 1,291 assertions,
with zero failures or skips. The suite exercised installed SDK execution,
selected-SDK PDF publication, and final export behavior. Its Python, PHP
and .NET inputs were staged candidate archives. Public installation of
their current versions has separate acceptance criteria.

The proof ZIP has SHA-256
`c78048428b83076e6eb2c5b2c22b9af1a11be8e45e7d2ff605bfc6db1f29d6a3`.
It contains the proof receipt, the certified promotion identity and the
JUnit report. The receipt records the input SHA-256
`9027682fcc3793903ae503490f88bac153718afb49e585f07e1fe4b2bef52dde`.

- [Hosted packaged Preview job](https://github.com/CartagoGit/yampdf/actions/runs/52140191023/job/161233286777)
- [Proof artifact 17988778782](https://github.com/CartagoGit/yampdf/actions/runs/52140191023/artifacts/17988778782)

## Provenance and compatibility

`npm audit signatures --json --include-attestations` with npm `11.17.0`
verified the public package. Both the npm publication attestation and the
SLSA attestation identify `pkg:npm/yampdf@0.17.0` and the exact tarball
SHA-512. The SLSA statement identifies the certified main commit and the
OIDC workflow run and attempt above. The raw verification receipt has
SHA-256 `9d4305823dd35dfe16b554d6e559a8a8c384738cb1186697f40857ccfb6c5be3`.

The byte-identical staged tarball also passed the pinned Linux x64 glibc
consumer matrix. The runtime lanes covered Node `18.20.8`, `22.24.0`,
`24.24.0` and `26.15.0`. The declaration lanes covered TypeScript
`3.8.3`, `4.1.6`, `4.7.4`, `4.9.5`, `5.9.3`, `6.0.3`, `7.0.2`
and `7.1.2`. Both import formats were exercised. The private candidate
matrix receipt has SHA-256
`441c10a04c5238ed067db6f2616b16f04433d699424c16e75c551e52d5b50fd2`.
