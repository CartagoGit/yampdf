# Public distribution evidence

The inventory for project `v0.42.0` used annotated commit `c549096d8de65fe894ede3e9ecc670b2c962b6f7` and independent package versions from its compatibility manifest. Fresh Linux x64 glibc consumers ran one at a time in the existing toolbox. They resolved the public packages and validated PDF output with qpdf and text or geometry checks. Warm invocations ran with the container network disabled. The public consumer runs removed their owned temporary directories.

| Channel | Component version | Observed public consumer |
| --- | --- | --- |
| crates.io | `0.15.0` | Passed exact crate checksum, render, inspect, save and two-page merge |
| npm | `0.16.2` | Passed ordinary default install and cold/warm rendering |
| PyPI | `0.15.0` | Passed after using the original certified wheel/sdist candidate matching the public files |
| Packagist | `0.14.0` | Passed ordinary default install and cold/warm rendering |
| Go Modules | `0.2.9` | Passed exact Git module archive and cold/warm rendering |
| NuGet | `0.2.9` | Passed installed package checksum and cold/warm rendering and merge |
| Maven Central | `0.3.3` | Pending verified public artifact |
| C and C++ | core `0.15.0`, ABI 0 | Pending public native distribution |

The Rust proof used Cargo `1.99.0` and toolbox image `sha256:2cba1fb8a70dddbe59d0dff1d2cb393020e328900d1c1710c271928a518b4169`. Registry resolution and fetch took 5,935 ms, offline compilation 80,195 ms, cold rendering 34,352 ms, and disconnected warm rendering 7,813 ms in this run. These are a single environment measurement and are distinct from the project benchmark series.

| Evidence retained in the local release checkpoint | SHA-256 |
| --- | --- |
| `public-distribution-live-v0.42.0.json` | `9b0744909366ffe587caab642ac8997b0e87fb43074be356670b4a21c8282bc6` |
| `public-distribution-python-exact-v0.42.0.json` | `d4aea4a72f100257339bed9294981b301a9639f9413ba977da32f6df45cffa98` |
| `rust-shared-consumer-v0.15.0.json` | `3be900e732d166767cb8aa7b58014a77d3db7e37fbb15a69ede8a5528ad2831e` |

The first report retains a failed PyPI candidate comparison from a retried build with different archive hashes. The subsequent PyPI-only report resolves the same package version using the original certified candidate. Every report keeps `complete` false while a required public lane remains unavailable or untested in that run. None of the evidence alters a registry or promotes the project lifecycle.

## v0.44.0 candidate and Git release

The release PR merged the certified candidate `ed63d6eed73842186a319b9c4148567855d99920` with an identical tree at tagged commit `0bbbb9a783b7b5e2f691d6c95b1934a3fc7be035`. Both the exact candidate push and the pull request passed CI and the release gate. [Candidate certification](https://github.com/CartagoGit/yampdf/actions/runs/52152655501), [release PR checks](https://github.com/CartagoGit/yampdf/actions/runs/52154837333), [GitHub release](https://github.com/CartagoGit/yampdf/releases/tag/v0.44.0)

The private Linux archive (SHA-256 `03771b8cc594440def77397588ff40592d1a773d429c75422c81b6bb3e629270`) passed disconnected C99 and C++11 render and inspection checks with A5 output validated by qpdf and Poppler. Its offline MCP examples and the runner's render using the archive worker also passed. Public C and C++ installation remains pending.

The npm workflow was in progress when the Git release was recorded. The previous npm publication receipt remains available until an exact public consumer verifies `0.17.1`. The project release deferred the numeric Composer tag alias and the Go module tag alias. [npm publication run](https://github.com/CartagoGit/yampdf/actions/runs/52155225864)

## C and C++ public archive qualification

The live matrix resolves the core component carried by the recorded project
release and checks its annotated GitHub Release. It downloads the slim Linux
x64 glibc archive, checksum and signed evidence without credentials. It verifies
all three attestation subjects against the exact core source and publication
workflow before extracting the archive. Shared validation caps manifest sizes,
entry count and unpacked bytes, and verifies the exact member inventory and
digests. The single signed evidence file must cover both languages even when
the operator selects one lane. One verification run exercises independent
C99 and C++11 CMake consumers, including the disconnected warm browser cache and
the PDF oracle. Each lane reports its own outcome and uses the same canonical
archive URL and digest.

The runner requires the project toolbox and an existing verified browser pin.
Run the live matrix with an absolute output path under
`.cache/yampdf/checkpoints/`. A missing archive or attestation keeps the native
lanes pending. Fixture tests exercise the verification path and its failure cases.
They do not record a public installation.

### v0.45.0 public native receipt

The `v0.45.0` project and `core/v0.17.0` core tags identify
`c862e0576b63af9409e3904d8f2c87fba92885e7`, ABI 0. The anonymous native
run downloaded the 4,395,065-byte archive from the public core release and
checked SHA-256 `5429907ae053019de2ac0f52fada4ef374ce5a60e4dac98a28d07f5aa02b1640`.
It verified the archive, checksum and signed evidence attestations against the
publisher workflow at that exact commit, then checked the complete archive
inventory and locked SBOM. The public signed evidence SHA-256 was
`426b2bf16e5a62105c673c634770b934002b5506c901f122ceb535099f469a50`.
[Core release](https://github.com/CartagoGit/yampdf/releases/tag/core/v0.17.0)
· [Publication workflow run](https://github.com/CartagoGit/yampdf/actions/runs/52173387736).

| Consumer | Cold with explicit verified browser | Disconnected warm | Fresh proof SHA-256 |
| --- | ---: | ---: | --- |
| C99 | 1,783 ms | 4,009 ms | `9475516e119cabdfe3d9e90185009c3e486d101d99d2cf172192fcfe2c89b71b` |
| C++11 | 1,010 ms | 3,720 ms | `8a83b4ef62f962e836cadc118be2a5865d45f26ff9567e964139e673e6ab989e` |

Both isolated CMake consumers ran with networking disabled. Each invocation
produced a one-page render and two-page repeat at A5, independently verified
with qpdf and Poppler text extraction. The runner verified cleanup. The
Debian GCC 12.2.0 toolbox uses glibc 2.36 and reported a nonfatal weak
`GLIBC_2.39` version warning for the helper and library. This run establishes
the tested toolbox behavior and does not establish a general glibc support
floor.

The native-only run verified both native lanes. Its overall matrix remains
incomplete because the other providers were outside this run. The report
`live-both-v0.45.0.json` and diagnostic log are retained in
`.cache/yampdf/checkpoints/release-0.45.0/native-sdk-s3-rehydrated-34acb489/`.
The report SHA-256 is
`4d604b576caec178a2cd7a0a9915ffc5a27247fefdb2a71836ba651affafe754`.

## v0.50.0 packaged Preview qualification

[Preview packaged SDK proof](https://github.com/CartagoGit/yampdf/actions/runs/52267803620)
passed 92 tests on Linux x64 glibc. It executed installed TypeScript and
JavaScript `0.18.3`, Python `0.17.3`, PHP `0.16.1`, and .NET `0.2.11`
archives built from the exact published project commit
`6f24eb742f43d17da7ddd072c6aa242896aa7d22`. The rehearsal covered
selected SDK render execution and browser behavior, including the final PDF
response. The SDK inputs are certified rehearsal archives. Public registry
installs have separate consumer receipts.

The workflow compiled and assembled the worker for all eight targets. The
packaged Preview execution ran on Linux x64 glibc. The receipts and JUnit
report are in artifact `preview-sdk-proof-52267803620-1`. The proof receipt
SHA-256 is `a5127b5066fcc813672c7ef469308e385e973414fc698938f079f5a3c6949919`
and the JUnit report SHA-256 is
`4f86da2a54845cbdf8bd1595dfcde5d6cd8d38e5eb93d2b0e93cb03d8ff67fb4`.

## v0.50.0 partial public distribution qualification

The [annotated pre-alpha release](https://github.com/CartagoGit/yampdf/releases/tag/v0.50.0)
identifies commit `6f24eb742f43d17da7ddd072c6aa242896aa7d22`. The isolated public
matrix used the ledger at `07c8ebff85a922899557b38219936e9be8e88d97`. The exact main release
was [promoted through PR #93](https://github.com/CartagoGit/yampdf/pull/93)
from its [certified candidate](https://github.com/CartagoGit/yampdf/actions/runs/52262036289).
Each listed lane resolved its recorded version through the ordinary public
distributor and passed its installed consumer and PDF oracle in the local
Linux x64 glibc toolbox. The separate public documentation observation
verified the registry package documentation and its exact SDK source links
for these same nine lanes.

| Consumer | Public distribution | Consumer proof SHA-256 |
| --- | --- | --- |
| Rust | [`0.17.3`](https://crates.io/crates/yampdf/0.17.3) | `1246f5e31959fb647baf318250c3782664e29ee824554a23fec8710865b1cf37` |
| TypeScript and JavaScript | [`0.18.3`](https://www.npmjs.com/package/yampdf/v/0.18.3) | `d8ebcd418e75cd65c52a56512579f0007c6e59caf6e7268edc2edf45c5f65e2f` |
| Python | [`0.17.3`](https://pypi.org/project/yampdf/0.17.3/) | `62198e5d936f385090bdee77c513f32db512f0384225651f30e9f2b6f0d28010` |
| PHP | [`0.16.1`](https://packagist.org/packages/yampdf/yampdf) | `2696b09e43df99d4baedb7cdfe39a71d1a73041fe14262b65d0ea1b18310d728` |
| Go | [`0.2.11`](https://pkg.go.dev/github.com/CartagoGit/yampdf/product/yampdf/bindings/go@v0.2.11) | `cda3236fc6d6e6a6a3f48ddc9c3eea13bdb94abdd49db369f12885373a2b41fb` |
| .NET | [`0.2.11`](https://www.nuget.org/packages/YamPdf/0.2.11) | `e1773677c1de7fd1d6331fe0de3a4b5730b22537e3dc6acd69e7a8a28e98b013` |
| Java | [`0.3.7`](https://central.sonatype.com/artifact/io.github.cartagogit/yampdf-java/0.3.7) | `36f1126fa208039a303c016fb3415be89071d00b17d55e4ef27a1217b9eaad0c` |
| C99 | [`0.17.3`](https://github.com/CartagoGit/yampdf/releases/download/core/v0.17.3/yampdf-native-sdk-linux-x64-glibc-0.17.3.tar.gz) | `fb7e14276a8daa43f3316ac7b03ecbd08051f48bbdf73d637707db56cb8494ee` |
| C++11 | [`0.17.3`](https://github.com/CartagoGit/yampdf/releases/download/core/v0.17.3/yampdf-native-sdk-linux-x64-glibc-0.17.3.tar.gz) | `f1c12eadaeef50308c11c4877b0b14a842f07f230282649a9d8435c2f03aef74` |

The Python and Java consumers used the exact publication workflow archives to
establish artifact identity while installing from the public registry.
[PyPI receipt workflow](https://github.com/CartagoGit/yampdf/actions/runs/52263788286)
· [Maven Central receipt workflow](https://github.com/CartagoGit/yampdf/actions/runs/52264021114).
C99 and C++11 share the Linux x64 glibc archive and have separate installed
consumer proofs.

The report records `complete: false` and `pendingBootstrap: ["ruby"]`.
The Ruby gem has private candidate evidence, while the public package
endpoint returned HTTP 404. This qualification covers the scope above.
Cross-platform compatibility and lifecycle admission require separate
evidence. The [exact-release Docs build](https://github.com/CartagoGit/yampdf/actions/runs/52270808862)
produced the app version manifest and all eight application routes in English
and Spanish. Its Downloads catalog omits the verified public releases of
Rust, Python and Java because it reads the older ledger at the project tag.
Proposal `x-94328e03` covers the paired source and distribution revisions
required for a release-ready Docs artifact.

The files below are retained in the local release checkpoint
`.cache/yampdf/checkpoints/release-0.50.0/`.

| Evidence file | SHA-256 |
| --- | --- |
| `public-distribution-live-v0.50.0-with-bootstrap.json` | `84af4d85038d9338d8a04938d29691ca41546ebc670b0ebfca6ba03028369cc5` |
| `public-documentation-v0.50.0-with-native.json` | `8330acd2d0ae5e62bd20a016934bfbf1f20b0cc9a5a35eba2be639907d6fe210` |

## v0.51.0 public npm native qualification

Project tag [`v0.51.0`](https://github.com/CartagoGit/yampdf/releases/tag/v0.51.0)
identifies `d0028818bf7e16f94eac61f2e192e09f3a7fe780`. The SDK retained its
independent [npm version `0.18.3`](https://www.npmjs.com/package/yampdf/v/0.18.3)
from [`ts/v0.18.3`](https://github.com/CartagoGit/yampdf/releases/tag/ts/v0.18.3)
and its official worker manifest from `v0.49.0`. The [hosted attempt](https://github.com/CartagoGit/yampdf/actions/runs/52308988371/attempts/1)
ran on `develop` at `e8b6586be9cf4ba3497f2c58c41bad1549a14156`.

Each native job installed the exact public tarball with npm 10.8.2 and Node
18.20.8, verified the single installed package against its release receipt,
and checked the managed worker and browser against their official pins.
The first invocation provisioned the runtime and produced a one-page A5 PDF.
The second invocation reused the cache with the SDK's offline policy. The
runner remained connected. PDF.js independently verified the text and page
dimensions in both PDFs using Node 24.24.0. The jobs verified runtime process
shutdown and temporary directory removal.

| Native target | Runner image | Hosted ZIP SHA-256 |
| --- | --- | --- |
| [`linux-arm64-glibc`](https://github.com/CartagoGit/yampdf/actions/runs/52308988371/job/161774505645) | `ubuntu22-arm64` | `769faf259c63fb7b7c5ea34ed010f4977ae3221c7a4d93627da06f5f8b910c9d` |
| [`linux-x64-glibc`](https://github.com/CartagoGit/yampdf/actions/runs/52308988371/job/161774505527) | `ubuntu22` | `6a58cf254a17ae4a7a7fefae08dd7c27c057f6e5dcff330c2f799ff6867b2c2f` |
| [`macos-arm64`](https://github.com/CartagoGit/yampdf/actions/runs/52308988371/job/161774505623) | `macos15` | `b795812c9c5370584b372e296c40000734452575a327ce66b6c4ab250d0271ea` |
| [`macos-x64`](https://github.com/CartagoGit/yampdf/actions/runs/52308988371/job/161774505085) | `macos15` | `dda28f677ae1769c54d4f157a7a1c854d9d7970ab6ce481f6356b20d8ab00571` |
| [`windows-x64`](https://github.com/CartagoGit/yampdf/actions/runs/52308988371/job/161774505325) | `win25-vs2026` | `0f3cb33dd7c7ff49796f52c23f8723d313ef7f6056c733ff47e4fcbd05877362` |

Recheck the attempt and its exact artifact contents while GitHub retains the
ZIPs. The verifier derives the target set and package identity from the
versioned release inputs.

```sh
bun tools/scripts/package/public-npm-hosted-proof.script.ts \
  --tag=v0.51.0 --run=52308988371 --attempt=1 \
  --head=e8b6586be9cf4ba3497f2c58c41bad1549a14156
```

The verified receipt index in the local release checkpoint has SHA-256
`01d2a6cc06c010833a653e97584f4022d8b3b17e03fee369227ce0b064ea28c1`.
The [initial run](https://github.com/CartagoGit/yampdf/actions/runs/52307962301)
recorded browser startup failure on Ubuntu 24.04 and a PDF.js runtime
mismatch on macOS and Windows. The successful run used Ubuntu 22.04 on
Linux with the Chromium sandbox active and separate Node toolchains.
Ubuntu 24.04, Linux musl, Windows ARM64, physical network isolation in
the hosted warm jobs, and native coverage for the other SDKs require
separate evidence.

## v0.55.0 RubyGems 0.1.3 publication proof

The certified [RubyGems publish attempt](https://github.com/CartagoGit/yampdf/actions/runs/52380485801/attempts/1)
completed successfully on canonical `main` at `0e20d6926cc7166170828bc75b01f6b4b8a74139`.
It published the exact candidate from [Ruby component tag `ruby/v0.1.3`](https://github.com/CartagoGit/yampdf/releases/tag/ruby/v0.1.3),
promoted by PR 97, with SHA-256
`420d03ecb5e37632362e8d2237231ef91ad0fd0a6258904842ac732e062c93d3`.
The package metadata identifies source project tag `v0.52.0`. The anonymous
RubyGems attestation endpoint returned a Sigstore DSSE bundle which verified
against the exact publish run and attempt. The matching SBOM attestation was
verified from GitHub for that same invocation.

The recorder independently installed the public gem in an isolated Ruby
container. Ruby 4.1.0 completed the cold bridge-network phase and Ruby 3.1.2
completed the warm no-network phase. Both checked `render`, `repeat`,
`renderBatch`, and `merge` PDFs at 1, 3, 2, and 4 pages, plus inspection,
malformed-job, timeout, and cleanup behavior. The immutable Ruby receipt and
both proof phases are recorded in `releases/state.json`; Ruby remains staged
for distribution catalog activation.

The checkpoint is `.cache/yampdf/checkpoints/release-0.55.0/`.

| Evidence file | SHA-256 |
| --- | --- |
| `rubygems-recorder-recorded.json` | `30b4f470fe95bfae6cdb382adb390753e2624a0ee271080f8d7eadfda4761ad2` |
| `rubygems-native-provenance.json` | `5febf74c3d5f89969f1124acd60bb11021171d223b91ea95924707478f684087` |
| `rubygems-ordinary-install.log` | `b0795145cac92cce58905b14b4bec5d6dba626605aa59db0ba1dfd9fd7745511` |

## v0.58.0 partial public distribution qualification

The [annotated pre-alpha release](https://github.com/CartagoGit/yampdf/releases/tag/v0.58.0)
identifies commit `f3a0a02101228b2ad680f090533d1666b640731b`. The live
consumer matrix ran on December 29, 2026 using the distribution ledger at
`c97eee94f321305d6d586a14ec878cde77203506`, with the exact source tag and
component versions. Fresh Linux x64 glibc containers exercised the available
public installations. The cold runs used bridge networking, the warm runs
used no network, and both consumer proofs recorded process and scratch cleanup.

| Required channel | Version carried by v0.58.0 | Observation |
| --- | --- | --- |
| npm | [`0.19.0`](https://www.npmjs.com/package/yampdf/v/0.19.0) | Ordinary install and validated PDF on Node 22.24.0 |
| Go Modules | [`0.2.13`](https://pkg.go.dev/github.com/CartagoGit/yampdf/product/yampdf/bindings/go@v0.2.13) | Ordinary install, render and two-page merge on Go 1.27.5 |
| crates.io | `0.19.0` | Exact public version unavailable |
| PyPI | `0.18.0` | Exact public version unavailable |
| Packagist | `0.17.0` | Package index available, exact version absent |
| NuGet | `0.2.13` | Exact public version unavailable |
| Maven Central | `0.3.8` | Exact public version unavailable |
| RubyGems | `0.1.4` | Exact public version unavailable |
| C99 and C++11 | Core `0.19.0`, ABI 0 | Exact public native archive and accompanying proof unavailable |

The [separate native npm matrix](https://github.com/CartagoGit/yampdf/actions/runs/52461569199/attempts/1)
passed on Linux x64 glibc and ARM64 glibc, macOS x64 and ARM64, and Windows x64
in one run attempt. The hosted warm runs exercised the SDK offline policy.
The Docker consumer evidence above establishes physical network isolation
for npm and Go on Linux x64 glibc.

The release-wide report records `complete: false`. These results do not meet
the distribution requirement for alpha. Evidence is retained under
`.cache/yampdf/checkpoints/release-0.58.0/`.

| Evidence file | SHA-256 |
| --- | --- |
| `alpha-exact-live-c97eee94f.json` | `37323945ad4ba7fb8453d0a8dc16b43a5b30e3603fea96bbf1fb55058c9eb712` |
| `alpha-exact-public-registry-observations.json` | `488c104a0b6af045f21acc188f94245ab21c0f6271c3043048b6979f91e6b795` |

## Public consumer qualification for v0.59.0

All ten consumers passed against [v0.59.0](https://github.com/CartagoGit/yampdf/releases/tag/v0.59.0) at `aaba3594a1d8ba5f5187caf7ea71dee9e147d13f`. The [input ledger](https://github.com/CartagoGit/yampdf/commit/ff1e25b0ca63f477128d97f621b2e739654c2cf5) fixes each independently published version. Registry, documentation, source and public installation proofs are bound to each lane in [the release ledger](../../../releases/state.json).

| Consumer and documentation | Public package | Component release |
| --- | --- | --- |
| [Rust](https://cartagogit.github.io/yampdf/downloads/core/) | [0.19.0](https://crates.io/crates/yampdf) | [core/v0.19.0](https://github.com/CartagoGit/yampdf/releases/tag/core/v0.19.0) |
| [TypeScript / JavaScript](https://cartagogit.github.io/yampdf/downloads/ts/) | [0.19.0](https://www.npmjs.com/package/yampdf) | [ts/v0.19.0](https://github.com/CartagoGit/yampdf/releases/tag/ts/v0.19.0) |
| [Python](https://cartagogit.github.io/yampdf/downloads/python/) | [0.18.0](https://pypi.org/project/yampdf/) | [python/v0.18.0](https://github.com/CartagoGit/yampdf/releases/tag/python/v0.18.0) |
| [PHP](https://cartagogit.github.io/yampdf/downloads/php/) | [0.17.1](https://packagist.org/packages/yampdf/yampdf) | [php/v0.17.1](https://github.com/CartagoGit/yampdf/releases/tag/php/v0.17.1) |
| [Go](https://cartagogit.github.io/yampdf/downloads/go/) | [0.2.13](https://pkg.go.dev/github.com/CartagoGit/yampdf/product/yampdf/bindings/go) | [go/v0.2.13](https://github.com/CartagoGit/yampdf/releases/tag/go/v0.2.13) |
| [.NET](https://cartagogit.github.io/yampdf/downloads/dotnet/) | [0.2.13](https://www.nuget.org/packages/YamPdf) | [dotnet/v0.2.13](https://github.com/CartagoGit/yampdf/releases/tag/dotnet/v0.2.13) |
| [Java](https://cartagogit.github.io/yampdf/downloads/java/) | [0.3.8](https://central.sonatype.com/artifact/io.github.cartagogit/yampdf-java) | [java/v0.3.8](https://github.com/CartagoGit/yampdf/releases/tag/java/v0.3.8) |
| [Ruby](https://cartagogit.github.io/yampdf/downloads/ruby/) | [0.1.4](https://rubygems.org/gems/yampdf) | [ruby/v0.1.4](https://github.com/CartagoGit/yampdf/releases/tag/ruby/v0.1.4) |
| [C99](https://cartagogit.github.io/yampdf/distribution/) | [0.19.0](https://github.com/CartagoGit/yampdf/releases/tag/core/v0.19.0) | [core/v0.19.0](https://github.com/CartagoGit/yampdf/releases/tag/core/v0.19.0) |
| [C++11](https://cartagogit.github.io/yampdf/distribution/) | [0.19.0](https://github.com/CartagoGit/yampdf/releases/tag/core/v0.19.0) | [core/v0.19.0](https://github.com/CartagoGit/yampdf/releases/tag/core/v0.19.0) |

The isolated Linux x64 glibc run started at 2026-12-29T16:12:40.123Z and finished at 2026-12-29T16:23:38.820Z. The ordinary Composer install resolved 0.17.1. The separately installed Rust CLI took 404,472 ms to install and 2,685 ms to render the offline A5 fixture. qpdf and pdftotext checked its output. These timings describe this run only.

C99 and C++11 used the same attested Linux x64 glibc archive. Both consumers rendered successfully despite a loader warning about a weak GLIBC_2.39 reference. Other native platforms and package manager recipes require separate qualification.

The canonical consumer matrix SHA-256 is `e01ae32a5afba08db73908fcfee603acd5adc3bf32ccde1b640169cbdde3c8d3` (compact JSON). The record covers the frozen pre-alpha release. Subsequent alpha and beta releases require their own applicable checks.
