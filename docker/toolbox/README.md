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
| Dart Sass | Real SCSS compilation | 1.83.4 |
| Node | Prototype runner inside the toolbox | 22.24.0 |
| Python 3 | Python binding smoke tests | Debian bookworm |
| Chromium runtime libs | Dependencies for pinned Chrome-for-Testing download | Debian bookworm |
| Liberation/DejaVu fonts | Deterministic rendering fixtures | Debian bookworm |
| Go | Offline worker SDK consumers | 1.27.5 |
| .NET SDK | Offline worker SDK consumers | 10.0.405 |
| Eclipse Temurin JDK | Java SDK compile and offline consumer tests | 21.0.13.1+2, archive SHA-256 pinned in Dockerfile |
| Jackson Core | Bounded streaming JSON for Java worker transport | Version read from the Java POM, JAR SHA-256 pinned in Dockerfile |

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
