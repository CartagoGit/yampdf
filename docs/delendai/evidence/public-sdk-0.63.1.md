# Public SDK checks for v0.63.1

[Promotion #116](https://github.com/CartagoGit/yampdf/pull/116) produced [v0.63.1](https://github.com/CartagoGit/yampdf/releases/tag/v0.63.1) at `13f7a4d99534f5ecc3250cb194dd4608cbb0848f`. The [release ledger](../../../releases/state.json) contains the machine-readable receipts for the changed packages.

## Public consumer checks

- [npm 0.19.3](https://github.com/CartagoGit/yampdf/actions/runs/52661355271) — Both `latest` and `alpha` resolved to 0.19.3. An unpinned installation rendered one A5 page on Linux x64. The disconnected warm run also passed qpdf, geometry and text checks. Neither run left a worker process.
- [PyPI 0.18.3](https://github.com/CartagoGit/yampdf/actions/runs/52661372322) — Both the wheel and source distribution carry publish attestations from the main workflow at the release commit. The Python 3.11.2 consumer passed installation and disconnected warm rendering.
- [crates.io 0.19.3](https://github.com/CartagoGit/yampdf/actions/runs/52661390219) — The public Rust consumer passed installation, rendering, command-line and page inspection checks.
- [C and C++ 0.19.3](https://github.com/CartagoGit/yampdf/actions/runs/52661410446) — C99 and C++11 consumers passed on Linux x64 glibc 2.36. The loader warned about optional GLIBC_2.39 references to `pidfd_spawnp` and `pidfd_getpid` in the library and engine. This archive predates the stricter SDK qualification in [e6b9f117d](https://github.com/CartagoGit/yampdf/commit/e6b9f117d).

## Downloaded archives

On 2026-12-30 the npm, Python and Rust downloads matched their certified candidates byte for byte. The native archive matched the digest on the core release.

| Public archive | Bytes | SHA-256 |
| --- | ---: | --- |
| [yampdf-native-sdk-linux-x64-glibc-0.19.3.tar.gz](https://github.com/CartagoGit/yampdf/releases/download/core/v0.19.3/yampdf-native-sdk-linux-x64-glibc-0.19.3.tar.gz) | 4393747 | `119e7805f934b12c189cf651791628b652f3235b05959ca47fe335e057a91fb0` |
| [yampdf-0.19.3.crate](https://static.crates.io/crates/yampdf/yampdf-0.19.3.crate) | 443478 | `d6356d236c11cb6d0a59d6b0d0f88518145a677d117f6d27599aea17752b4bc3` |
| [yampdf-0.18.3-py3-none-any.whl](https://files.pythonhosted.org/packages/33/19/5f7c84a102ce554f57bfc120aed5e1f8cb112b21bebe89c52c74e75a1ba2/yampdf-0.18.3-py3-none-any.whl) | 20047 | `2fef1ec9187d750d1283794ed7344bacbde48b72453774556586c6bd18328c6c` |
| [yampdf-0.18.3.tar.gz](https://files.pythonhosted.org/packages/25/e7/5e18025402a05ebec511f947f1ceaa3b863b565c4dc10c1c30ffff0098f1/yampdf-0.18.3.tar.gz) | 17679 | `2bfe7da81c6d9f243b063c929ddb0fcb5ebec8c4361dacbdaea71edba776a677` |
| [yampdf-0.19.3.tgz](https://registry.npmjs.org/yampdf/-/yampdf-0.19.3.tgz) | 59308 | `37355b157959d4bab83949a0fc74f0cfe3fcc1471a5516693fec511fc87897a9` |
