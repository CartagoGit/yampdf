# YamPdf 0.50.0 release evidence

YamPdf 0.50.0 is a pre-alpha project release. The annotated project tag
identifies main merge `6f24eb742f43d17da7ddd072c6aa242896aa7d22`, which
contains candidate `04d28556835f18772461fab289ace58c1074da64`. The promotion
carries the existing component versions and tags.
[Release](https://github.com/CartagoGit/yampdf/releases/tag/v0.50.0) ·
[Promotion #93](https://github.com/CartagoGit/yampdf/pull/93) ·
[Exact candidate certification](https://github.com/CartagoGit/yampdf/actions/runs/52262036289)

## Independent public packages carried forward

The independent publications below use certified source
`7015aa4ded4e1e710f0a0a6dbe1120a9f41fb54b` from promotion #92. The ordinary
consumer checks exercised the published artifacts and warm rendering without
network access. Each registry receipt stays tied to the component tag and the
workflow attempt that qualified its installation.

| Distribution | Version | Verified evidence |
| --- | --- | --- |
| Rust | 0.17.3 | Exact crate and public sparse-index checksum. Cargo installed the public package and verified the standalone CLI and PDF output. [Registry](https://crates.io/crates/yampdf/0.17.3) · [Hosted consumer](https://github.com/CartagoGit/yampdf/actions/runs/52263969233) |
| Python | 0.17.3 | Exact wheel and sdist, two verified PyPI publish attestations, and a fresh ordinary pip install with cold and warm PDF rendering. [Registry](https://pypi.org/project/yampdf/0.17.3/) · [Hosted consumer](https://github.com/CartagoGit/yampdf/actions/runs/52263788286) |
| Java | 0.3.7 | Exact POM, JAR, sources and Javadoc. The four public OpenPGP signatures match the approved signing key. An isolated Maven consumer verified cold and disconnected warm rendering. [Registry](https://central.sonatype.com/artifact/io.github.cartagogit/yampdf-java/0.3.7) · [Hosted consumer](https://github.com/CartagoGit/yampdf/actions/runs/52264021114) |
| C and C++ | 0.17.3 | The shared Linux x64 glibc archive, checksum and signed evidence were verified through an anonymous download. Both C99 and C++11 CMake consumers exercised PDF output and disconnected warm use. [Core release](https://github.com/CartagoGit/yampdf/releases/tag/core/v0.17.3) · [Attachment workflow](https://github.com/CartagoGit/yampdf/actions/runs/52262416272) |

This release advances the project ledger while retaining the existing package
identities. RubyGems enrollment and the complete distribution acceptance remain
open. Packaged Preview verification runs separately for the tagged project
release. [Preview proof](https://github.com/CartagoGit/yampdf/actions/runs/52267803620)
