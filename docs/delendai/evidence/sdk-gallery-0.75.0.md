# SDK gallery and application release checks

The offline toolbox built and reverified the generated sources at `f25f79f4cc3ea429b68d61602437fb2c7d3b11f5` with a locally compiled worker. Chromium selected every example on the resulting Spanish site. The checks matched each visible source digest, runtime version, selector label, PDF and thumbnail digest, and the parsed inspection report to its receipt. Both files from each split were checked separately.

| SDK language | Verified examples |
| --- | ---: |
| TypeScript | 10 |
| JavaScript | 10 |
| Python | 10 |
| PHP | 10 |
| Java | 6 |
| .NET | 5 |
| Go | 5 |

This covers all 56 generated combinations across ten catalog operations. The examples use synthetic data. Coverage is limited to the supported combinations in the SDK generator. The evidence does not establish feature parity across bindings.

The SDK and site suite passed 23 tests including keyboard navigation, six theme contrast checks, narrow screens and the setup and source panels. Preview tests exercised the bundled CSS to Sass round trip, stylesheet error navigation, blocked row recovery, localized operation descriptions and .NET code highlighting.

## Public installation evidence

The previous [certified promotion](https://github.com/CartagoGit/yampdf/pull/134) supplied the components used for the installation checks. The local npm consumer installed the unqualified package from the public registry, confirmed the expected version and exercised a cold installation and offline reuse. The registry recorders check the package and workflow identities before writing the release ledger.

- [npm publication](https://github.com/CartagoGit/yampdf/actions/runs/52893101584)
- [Python publication and consumer](https://github.com/CartagoGit/yampdf/actions/runs/52893119385)
- [Rust publication and consumer](https://github.com/CartagoGit/yampdf/actions/runs/52893136626)
- [Shared Linux x64 glibc SDK for C and C++](https://github.com/CartagoGit/yampdf/actions/runs/52893156583)

Release preparation must reproduce identical file digests on a second pass. Hosted certification and Pages publication are separate gates.
