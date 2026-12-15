# Security policy

## Releases

Use the [release ledger](releases/state.json) for the current published package versions and the [support matrix](docs/planning/support-matrix.json) for certified SDKs and execution environments. YamPdf is in pre-alpha. The [distribution guide](docs/distribution.md) explains how to verify published artifacts and which package channels are available.

## Reporting a vulnerability

Open the repository's [Security page](https://github.com/CartagoGit/yampdf/security) and use **Report a vulnerability** if the option is available. If it is unavailable, open an issue asking for a private reporting channel. Keep technical details, credentials, personal information, and customer documents out of that issue.

In the private report, include the exact YamPdf version and component, the platform and runtime, observed impact, and a minimal reproduction with synthetic input. Include the worker or rendering engine version if the issue involves native execution.

## Execution and provenance

- Importing the npm package leaves native worker provisioning and startup to explicit setup and PDF operations. The SDK selects the supported platform asset, verifies its length and SHA-256, and launches the executable with separate arguments. The [npm guide](docs/distribution.md#npm) describes the exact release and offline options.
- Application code controls the input documents, local paths and output destinations. The [runtime security guide](docs/planning/05-runtime-security.md) specifies renderer network and JavaScript controls, how native assets and caches are verified, and where operators need additional isolation for untrusted jobs.
- The [Preview server projection policy](docs/planning/05-runtime-security.md#preview-server-projection-boundary) describes the local toolbox restrictions and their limits. An explicit local worker or engine override is part of the operator's trusted configuration.
- Follow the [distribution guide](docs/distribution.md) for registry provenance and asset integrity and the [project license](LICENSE) and [packaging guide](docs/packaging.md) for third-party notices.
