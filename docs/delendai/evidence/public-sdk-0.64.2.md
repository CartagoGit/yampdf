# Public SDK checks for v0.64.2

[Promotion #121](https://github.com/CartagoGit/yampdf/pull/121) produced [v0.64.2](https://github.com/CartagoGit/yampdf/releases/tag/v0.64.2) at `be545b3efa2d5fed3237db86edcd64c0671bba37`. The [release ledger](../../../releases/state.json) records the verified package identities.

## Public consumer checks

- [npm 0.19.6](https://github.com/CartagoGit/yampdf/actions/runs/52703741574) — Both `latest` and `alpha` resolved to 0.19.6. A default installation rendered one A5 page on Linux x64 and repeated the render offline. Both runs passed qpdf, text and geometry checks.
- [PyPI 0.18.6](https://github.com/CartagoGit/yampdf/actions/runs/52703759658) — The wheel and source archive carry publish attestations from the protected workflow at the release commit. The public installation rendered a page with the warm cache disconnected.
- [crates.io 0.19.6](https://github.com/CartagoGit/yampdf/actions/runs/52703780733) — A clean Rust consumer installed the public crate and rendered an A5 document. Its offline CLI check inspected one page and verified the text.
- [C and C++ 0.19.6](https://github.com/CartagoGit/yampdf/actions/runs/52703801698) — The public Linux x64 glibc archive matched the qualified C99 and C++11 SDK. Both consumers exercised cold and warm rendering and rejected invalid jobs.

## Downloaded archives

On 2026-12-30 the public npm, Python and Rust downloads matched their certified candidates byte for byte. The native SDK matched the published checksum and the core release digest.

| Public archive | Bytes | SHA-256 |
| --- | ---: | --- |
| [yampdf-native-sdk-linux-x64-glibc-0.19.6.tar.gz](https://github.com/CartagoGit/yampdf/releases/download/core/v0.19.6/yampdf-native-sdk-linux-x64-glibc-0.19.6.tar.gz) | 4449436 | `6cfce8efb5168f2a7f519b038ebc16801fa7bad0feb13bd20f917216ea8008f8` |
| [yampdf-0.19.6.crate](https://static.crates.io/crates/yampdf/yampdf-0.19.6.crate) | 446202 | `143735bbf1e8c79c84dbbfbaf6f4d6a12b24db4f3f6a3b09311029af80761c71` |
| [yampdf-0.18.6-py3-none-any.whl](https://files.pythonhosted.org/packages/bf/f2/53e957580a75b1a4daeb8715360cbc192bcad1b25bc9de6763384107c720/yampdf-0.18.6-py3-none-any.whl) | 20042 | `03c5996aaaef17ab6dd30a39945a92750686200b1f233566f834a265b37f30fd` |
| [yampdf-0.18.6.tar.gz](https://files.pythonhosted.org/packages/fd/6e/806418de756c1cb2701958a9484213eba9cb239296f88ed599c7493f3351/yampdf-0.18.6.tar.gz) | 17683 | `982225f36a6eb8b66b6ec363d5ffadee5f18f731c03d04601be2b225d6a38df3` |
| [yampdf-0.19.6.tgz](https://registry.npmjs.org/yampdf/-/yampdf-0.19.6.tgz) | 59308 | `f143406cd33263412ad3ebff82525785bdea2e088df82d3736b85f2ee6bca283` |

## Unchanged packages

On the same date the public downloads below matched their existing archive receipts. Packagist metadata matched the certified source and distribution commit. These checks cover availability and identity only. The original installation tests remain linked in the release ledger.

| Package | Registry evidence | SHA-256 or Composer commit |
| --- | --- | --- |
| PHP 0.17.1 | [packagist](https://repo.packagist.org/p2/yampdf/yampdf.json) | `aaba3594a1d8ba5f5187caf7ea71dee9e147d13f` |
| Go 0.2.13 | [go-modules](https://proxy.golang.org/github.com/!cartago!git/yampdf/product/yampdf/bindings/go/@v/v0.2.13.zip) | `bbd1fe8fa7e888083918cf2269e58431afaf4b47bc73512d7815934a053af544` |
| Java 0.3.8 | [maven-central](https://repo.maven.apache.org/maven2/io/github/cartagogit/yampdf-java/0.3.8/yampdf-java-0.3.8.jar) | `800a62d3d76cfec25d259bfd8e75c673f953e17ee50a273ad310fbabbc7fcc77` |
| Ruby 0.1.4 | [rubygems](https://rubygems.org/gems/yampdf-0.1.4.gem) | `74bd6da2e60cad77a9addb85af9f06fcd24a18c71ce32c7cab43cc7bd16041f8` |
| .NET 0.2.13 | [nuget.org](https://api.nuget.org/v3-flatcontainer/yampdf/0.2.13/yampdf.0.2.13.nupkg) | `71761f25a1bab326cc8cb702260786e529a7328d9ce4c7e9cfa502fb6ba0a804` |
