# Public package verification during the 0.59.0 promotion

The release ledger stores package identities and immutable evidence. Each row below refers to the original component promotion. Replaying a protected workflow does not change the component version.

| Public distribution | Component promotion | Protected run | Verification |
| --- | --- | --- | --- |
| [C99 and C++11 SDK 0.19.0](https://github.com/CartagoGit/yampdf/releases/tag/core/v0.19.0) | [109](https://github.com/CartagoGit/yampdf/pull/109) | [52552439379](https://github.com/CartagoGit/yampdf/actions/runs/52552439379) | Downloaded the Linux x64 glibc archive anonymously, checked all three attested subjects and ran both isolated consumers. |
| [Rust 0.19.0](https://crates.io/crates/yampdf/0.19.0) | [109](https://github.com/CartagoGit/yampdf/pull/109) | [52552485785](https://github.com/CartagoGit/yampdf/actions/runs/52552485785) | The public archive matched the qualified checksum. The installed consumer passed cold and disconnected warm rendering, CLI, inspection and merge checks. |
| [Python 0.18.0](https://pypi.org/project/yampdf/0.18.0/) | [109](https://github.com/CartagoGit/yampdf/pull/109) | [52552484198](https://github.com/CartagoGit/yampdf/actions/runs/52552484198) | The public wheel and source distribution matched the approved digests. Both attestations and the same-run installed consumer passed. |
| [Java 0.3.8](https://central.sonatype.com/artifact/io.github.cartagogit/yampdf-java/0.3.8) | [97](https://github.com/CartagoGit/yampdf/pull/97) | [52552553428](https://github.com/CartagoGit/yampdf/actions/runs/52552553428) | Verified four Maven artifacts and signatures, then the ordinary public Maven consumer. |
| [.NET 0.2.13](https://www.nuget.org/packages/YamPdf/0.2.13) | [103](https://github.com/CartagoGit/yampdf/pull/103) | [52552537920](https://github.com/CartagoGit/yampdf/actions/runs/52552537920) | NuGet accepted attempt 1 before the index timed out. Recovered the signed public package from that submission. Cold rendering and disconnected warm rendering and merge passed. |

The native installation check used `bun tools/scripts/release/engine/record-native-sdk.script.ts --tag=v0.58.0 --record` with the verified pinned browser. Both consumers produced valid output. The toolbox loader reported a missing weak GLIBC_2.39 version on the hosted binaries. This run establishes compatibility only for the tested environment and operations.
