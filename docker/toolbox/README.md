# YamPdf Docker toolbox

 ONE cumulative image (`yampdf-toolbox`) holding every tool the project needs
that is not already standard on the host. Binding rule:
`docs/delendai/PROJECT-POLICY.md` §3 — add tools here, never create a second
image, never install invasively on the host.

## Contents (S0)

| Tool | Purpose | Pin |
|---|---|---|
| PHP CLI + FFI | PHP binding smoke tests, worker-vs-FFI evaluation | Debian bookworm |
| qpdf | PDF backend candidate (merge/split/inspect) | Debian bookworm |
| Dart Sass | Real SCSS compilation | Core Dart Sass toolchain manifest |
| Node | Prototype runner inside the toolbox | 22.24.0 |
| Python 3 | Python binding smoke tests | Debian bookworm |
| Chromium runtime libs | Dependencies for pinned Chrome-for-Testing download | Debian bookworm |
| Liberation/DejaVu fonts | Deterministic rendering fixtures | Debian bookworm |
| Go | Offline worker SDK consumers | 1.27.5 (default), 1.21.13 (legacy) |
| .NET SDK | Offline worker SDK consumers | 10.0.405 (default), 8.0.428 (legacy), 11.0.101 (current) |
| Eclipse Temurin JDK | Java SDK compile and offline consumer tests | 21.0.13.1+2, archive SHA-256 pinned in Dockerfile |
| Jackson Core | Bounded streaming JSON for Java worker transport | Version read from the Java POM, JAR SHA-256 pinned in Dockerfile |
| npm | npm archives and local registry rehearsals | `NPM_VERSION` in Dockerfile |
| Composer | PHP validation and clean consumer installation | `COMPOSER_VERSION` in Dockerfile |
| Maven | Java package and clean consumer validation | `MAVEN_VERSION` in Dockerfile |
| GnuPG | Disposable OpenPGP signatures for the Maven Central rehearsal | Exact Debian package versions in Dockerfile |
| Bun | Repository packaging commands | [Shared CI version](.bun-version), Linux x64 SHA-256 pinned in Dockerfile |
| ZIP and unzip | Package proof archive fixtures and verification | Debian bookworm; ZIP writer version pinned in Dockerfile |
| Rust and Cargo | Crate packaging and Linux consumer compilation | `RUST_VERSION` in Dockerfile |
| Python Build and Twine | Python archive creation and metadata validation | Exact Debian package versions in Dockerfile |

The browser binary is NOT baked in: the spike downloads a pinned
Chrome-for-Testing build with checksum verification (see `spike/README.md`).

## Build & use

```bash
bun run toolbox build        # builds the single cumulative image
bun run toolbox run php -v   # runs the command inside the toolbox
bun run toolbox shell        # interactive bash in /work
```

The same Dockerfile can be certified under a temporary local tag with
`YAMPDF_TOOLBOX_IMAGE` set for `build` and `run`. Dependabot checks the pinned
Debian base digest weekly.

The repo is bind-mounted at `/work`; caches stay in `.cache/` (git-ignored).
When a later sprint needs a new tool, extend the Dockerfile, rebuild, and
record the change in the test log — one image, always.

## Packaging toolbox smoke

After building the toolbox, run:

```bash
bun run toolbox run npm --version
bun run toolbox run composer --version
bun run toolbox run mvn --version
bun run toolbox run gpg --version
bun run toolbox run gpgv --version
bun run toolbox run bun --version
bun run toolbox run cargo --version
bun run toolbox run python3 -m build --version
bun run toolbox run python3 -m twine --version
```

The toolbox build targets Linux amd64. Use Docker with Linux amd64 execution
on the host. Run native consumer certification separately on each target
platform, and keep registry authorization outside the toolbox image.

### Packaging tool provenance

The Dockerfile records package versions, official archive origins and digest
checks where it downloads standalone tools. Debian verifies its repository
metadata for APT packages and retains their license records under
`/usr/share/doc`. Keep this inventory with the toolbox evidence. Any future
redistribution of the toolbox itself needs its own review of bundled notices
and relinkable materials.

| Tool | Upstream notice and inventory |
|---|---|
| npm | [Artistic License 2.0 and bundled notices](https://github.com/npm/cli/blob/v12.2.3/LICENSE), also retained in `/opt/npm/LICENSE` |
| Composer | [MIT license](https://github.com/composer/composer/blob/2.11.4/LICENSE) |
| Maven | [Apache License 2.0 and notices](https://maven.apache.org/ref/3.9.16/licenses.html), retained in the upstream distribution under `/opt` |
| GnuPG | Debian license records for `gpg`, `gpg-agent`, `gpgconf` and `gpgv` under `/usr/share/doc` |
| Bun | [MIT, JavaScriptCore LGPL-2.0 and linked-library terms](https://github.com/oven-sh/bun/blob/bun-v1.5.0/LICENSE.md), including the matching upstream relink instructions |
| Rust and Cargo | [Rust distribution license inventory](https://github.com/rust-lang/rust/blob/1.99.0/COPYRIGHT.html), including the compiler and bundled components |
| Debian packaging tools | Per-package license records for `git`, `python3-build`, `python3-venv` and `twine` in the image |
