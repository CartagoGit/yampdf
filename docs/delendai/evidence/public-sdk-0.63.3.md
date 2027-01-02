# Public SDK checks for v0.63.3

[Promotion #118](https://github.com/CartagoGit/yampdf/pull/118) produced [v0.63.3](https://github.com/CartagoGit/yampdf/releases/tag/v0.63.3) at `d386454cc8ba719783d97af9ee88a9c7a3a744c2`. The [release ledger](../../../releases/state.json) records the verified package identities.

## Public consumer checks

- [npm 0.19.4](https://github.com/CartagoGit/yampdf/actions/runs/52677824952) — Both `latest` and `alpha` resolved to 0.19.4. The default installation rendered one A5 page on Linux x64 and repeated the render offline. Both runs passed qpdf, text and geometry checks and left no worker process.
- [PyPI 0.18.4](https://github.com/CartagoGit/yampdf/actions/runs/52677840998) — The wheel and source archive both carry publish attestations from the protected workflow at the release commit. Python 3.11.2 installed the public distribution and rendered a page with the warm cache disconnected.
- [crates.io 0.19.4](https://github.com/CartagoGit/yampdf/actions/runs/52677857302) — A clean Rust consumer installed the public crate and rendered an A5 document. Its offline CLI check inspected one page and verified the text.
- [C and C++ 0.19.4](https://github.com/CartagoGit/yampdf/actions/runs/52677875992) — The public Linux x64 glibc archive matched the qualified C99 and C++11 SDK. Both consumers exercised cold and warm rendering and rejected invalid jobs.

## Downloaded archives

On 2026-12-30 the public npm, Python and Rust downloads matched their certified candidates byte for byte. The SDK matched the published checksum and the core release digest.

| Public archive | Bytes | SHA-256 |
| --- | ---: | --- |
| [yampdf-native-sdk-linux-x64-glibc-0.19.4.tar.gz](https://github.com/CartagoGit/yampdf/releases/download/core/v0.19.4/yampdf-native-sdk-linux-x64-glibc-0.19.4.tar.gz) | 4406451 | `a0b420f00cf115df8dd0ac9746c2e889ae026f2d5c2a27cfcf391b45480908ae` |
| [yampdf-0.19.4.crate](https://static.crates.io/crates/yampdf/yampdf-0.19.4.crate) | 444490 | `255df7ec18bb59dcb85d3d7c6917edacb34db7d11b2cc3aebec8db0bcd267fb9` |
| [yampdf-0.18.4-py3-none-any.whl](https://files.pythonhosted.org/packages/46/21/f1623664597577f74aa6e505eaf22ac353820b3d4672f1e8e81af64f1d7f/yampdf-0.18.4-py3-none-any.whl) | 20047 | `8b14917b00a794ff640bfe1b7df1a7576ba6875bc768a5dfb6245b82738980f9` |
| [yampdf-0.18.4.tar.gz](https://files.pythonhosted.org/packages/98/1d/8b87303f9c9be773e50f0ce2605b706ece3d139d09e6f7206a884deee869/yampdf-0.18.4.tar.gz) | 17676 | `9866d392fa8fcf8f2f6e23e6f7c74cacf426f3d7d3efe9fb745cb460bb68d9cb` |
| [yampdf-0.19.4.tgz](https://registry.npmjs.org/yampdf/-/yampdf-0.19.4.tgz) | 59307 | `37c9b965c13ca2d45fd6ca53130fb1ed2226a30628630103bf627520651afbf7` |

## Unchanged packages

On the same date the public downloads below matched their existing archive receipts. Packagist metadata matched the certified source and distribution commit. These checks cover availability and identity only. The original installation tests remain linked in the release ledger.

| Package | Registry evidence | SHA-256 or Composer commit |
| --- | --- | --- |
| PHP 0.17.1 | [packagist](https://repo.packagist.org/p2/yampdf/yampdf.json) | `aaba3594a1d8ba5f5187caf7ea71dee9e147d13f` |
| Go 0.2.13 | [go-modules](https://proxy.golang.org/github.com/!cartago!git/yampdf/product/yampdf/bindings/go/@v/v0.2.13.zip) | `bbd1fe8fa7e888083918cf2269e58431afaf4b47bc73512d7815934a053af544` |
| Java 0.3.8 | [maven-central](https://repo.maven.apache.org/maven2/io/github/cartagogit/yampdf-java/0.3.8/yampdf-java-0.3.8.jar) | `800a62d3d76cfec25d259bfd8e75c673f953e17ee50a273ad310fbabbc7fcc77` |
| Ruby 0.1.4 | [rubygems](https://rubygems.org/gems/yampdf-0.1.4.gem) | `74bd6da2e60cad77a9addb85af9f06fcd24a18c71ce32c7cab43cc7bd16041f8` |
| .NET 0.2.13 | [nuget.org](https://api.nuget.org/v3-flatcontainer/yampdf/0.2.13/yampdf.0.2.13.nupkg) | `71761f25a1bab326cc8cb702260786e529a7328d9ce4c7e9cfa502fb6ba0a804` |
