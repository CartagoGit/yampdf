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
