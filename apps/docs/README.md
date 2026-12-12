# YamPdf documentation site

The documentation app builds a static English and Spanish site from the
repository's canonical capability and distribution data. It does not publish
the site or call the local Preview service.

## Build locally

From the repository root, install the locked dependencies and build:

```sh
bun install --frozen-lockfile
bun run docs:build
```

The generated site is written to `apps/docs/dist/`. For a repository Pages
path, use the same base as the Actions artifact build:

```sh
DOCS_BASE=/yampdf/ bun run docs:build
```

The `docs` GitHub Actions workflow builds with that base and uploads the
resulting directory as an inspectable, temporary workflow artifact. It does
not deploy Pages or publish a package. A repository owner must separately
authorize public activation and configure Pages for an approved deployment
workflow before a public site URL is advertised. Until a public URL has been
verified, use the local build and the workflow artifact.
