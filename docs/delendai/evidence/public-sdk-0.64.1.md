# Public SDK checks for v0.64.1

[Promotion #120](https://github.com/CartagoGit/yampdf/pull/120) produced [v0.64.1](https://github.com/CartagoGit/yampdf/releases/tag/v0.64.1) at `9daed9fd304f240a05bb0bda2a84132bb29b0aa3`. The [release ledger](../../../releases/state.json) records the verified package identities.

## Public consumer checks

- [npm 0.19.5](https://github.com/CartagoGit/yampdf/actions/runs/52690479939) — Both `latest` and `alpha` resolved to 0.19.5. A default installation rendered one A5 page on Linux x64 and repeated the render offline. Both runs passed qpdf, text and geometry checks.
- [PyPI 0.18.5](https://github.com/CartagoGit/yampdf/actions/runs/52690496014) — The wheel and source archive carry publish attestations from the protected workflow at the release commit. The public installation rendered a page with the warm cache disconnected.
- [crates.io 0.19.5](https://github.com/CartagoGit/yampdf/actions/runs/52690510952) — A clean Rust consumer installed the public crate and rendered an A5 document. Its offline CLI check inspected one page and verified the text.
- [C and C++ 0.19.5](https://github.com/CartagoGit/yampdf/actions/runs/52690528723) — The public Linux x64 glibc archive matched the qualified C99 and C++11 SDK. Both consumers exercised cold and warm rendering and rejected invalid jobs.

## Downloaded archives

On 2026-12-30 the public npm, Python and Rust downloads matched their certified candidates byte for byte. The native SDK matched the published checksum and the core release digest.

| Public archive | Bytes | SHA-256 |
| --- | ---: | --- |
| [yampdf-native-sdk-linux-x64-glibc-0.19.5.tar.gz](https://github.com/CartagoGit/yampdf/releases/download/core/v0.19.5/yampdf-native-sdk-linux-x64-glibc-0.19.5.tar.gz) | 4404813 | `816c8150a943f4fa3c3df4efe0e9d0dfaf120faaaabeb238db5f148f9cbd1199` |
| [yampdf-0.19.5.crate](https://static.crates.io/crates/yampdf/yampdf-0.19.5.crate) | 445346 | `85826f765788279f1358ff547baea006b061307555ab3650dcf57c8b49335c48` |
| [yampdf-0.18.5-py3-none-any.whl](https://files.pythonhosted.org/packages/ec/43/3b0fa699ff7dadabb645de5f489ed52755beb85d249448fc0153334a0f88/yampdf-0.18.5-py3-none-any.whl) | 20042 | `7a1351e29e70da2d1142db0a7ad86bcf0adbca55e8ead18b554e329f32b47001` |
| [yampdf-0.18.5.tar.gz](https://files.pythonhosted.org/packages/f6/a8/98aa8c8254c11bf43dc0f0b748323cbf03421d507b3b0cb5c2886dec45e9/yampdf-0.18.5.tar.gz) | 17678 | `0dab81d461d1486dc395de03e0956fbd2b8cb6cda9e73f5bc558da296813ee68` |
| [yampdf-0.19.5.tgz](https://registry.npmjs.org/yampdf/-/yampdf-0.19.5.tgz) | 59309 | `1fc9d6b2bf686c060330ccf207ca9149d1e8c719f048ae5c8e276305836cc7dc` |

## Unchanged packages

On the same date the public downloads below matched their existing archive receipts. Packagist metadata matched the certified source and distribution commit. These checks cover availability and identity only. The original installation tests remain linked in the release ledger.

| Package | Registry evidence | SHA-256 or Composer commit |
| --- | --- | --- |
| PHP 0.17.1 | [packagist](https://repo.packagist.org/p2/yampdf/yampdf.json) | `aaba3594a1d8ba5f5187caf7ea71dee9e147d13f` |
| Go 0.2.13 | [go-modules](https://proxy.golang.org/github.com/!cartago!git/yampdf/product/yampdf/bindings/go/@v/v0.2.13.zip) | `bbd1fe8fa7e888083918cf2269e58431afaf4b47bc73512d7815934a053af544` |
| Java 0.3.8 | [maven-central](https://repo.maven.apache.org/maven2/io/github/cartagogit/yampdf-java/0.3.8/yampdf-java-0.3.8.jar) | `800a62d3d76cfec25d259bfd8e75c673f953e17ee50a273ad310fbabbc7fcc77` |
| Ruby 0.1.4 | [rubygems](https://rubygems.org/gems/yampdf-0.1.4.gem) | `74bd6da2e60cad77a9addb85af9f06fcd24a18c71ce32c7cab43cc7bd16041f8` |
| .NET 0.2.13 | [nuget.org](https://api.nuget.org/v3-flatcontainer/yampdf/0.2.13/yampdf.0.2.13.nupkg) | `71761f25a1bab326cc8cb702260786e529a7328d9ce4c7e9cfa502fb6ba0a804` |
