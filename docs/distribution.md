# Distribution

YamPdf's [component catalog](../releases/components.json) declares release identities. The [distribution catalog](../releases/distribution.json) declares candidate formats. The [release ledger](../releases/state.json) records component versions and actual registry publication. A local receipt records the exact staged files and identifies the archives used by the clean consumer. For Java, the consumer resolves the binary JAR and POM. The rehearsal separately checks the source and Javadoc JARs, all four detached signatures and checksums, and the Central ZIP layout. It does not record a registry publication.

## Rehearse a candidate locally

1. Check out the exact candidate commit in a clean clone. Run the package commands from the repository root.
2. Build the cumulative image with `bun run toolbox build`. Install workspace dependencies with `bun install --frozen-lockfile` before building the npm archives. The tools and runtime pins come from [the toolbox](../docker/toolbox/README.md).
3. Prime a separate dependency cache before the isolated run. Populate its Cargo home with `cargo fetch --locked --manifest-path product/yampdf/core/Cargo.toml`. For Maven, point `YAMPDF_MAVEN_LOCAL_REPOSITORY` to a local repository populated by Maven install against the checked-out Java POM. The rehearsal checks the pinned Jackson archive digest before use.
4. Run each required preparer shown below with networking disabled. Mount the checkout, the primed Cargo home and, for Java, the Maven repository into the one toolbox container. Keep registry credentials out of the container.

```bash
candidate_root="$PWD"
candidate_seed="$candidate_root/.cache/yampdf/registry-dependencies"
mkdir -p "$candidate_seed/cargo"
# Populate "$candidate_seed/cargo" during the dependency step.
docker run --rm --network none --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e CARGO_HOME=/dependency-seed/cargo \
  -v "$candidate_root:/work" -v "$candidate_seed:/dependency-seed" -w /work \
  yampdf-toolbox bun tools/scripts/package/registry-candidate.script.ts --prepare-go
```

For Java, also pass `-e YAMPDF_MAVEN_LOCAL_REPOSITORY=/dependency-seed/maven` and populate that directory first. The same container command accepts the other component flags.

| Component | Prepare flag | Candidate files | Consumer evidence |
| --- | --- | --- | --- |
| Rust | `--prepare-crate` | `.crate` | Worker built from the extracted archive and used to inspect a PDF |
| TypeScript and JavaScript | `--prepare-npm` | One `yampdf` SDK `.tgz` | Plain Node and Bun install the SDK. It provisions the matching release worker on first use |
| Python | `--prepare-python` | Wheel and sdist | An external consumer installs the wheel and calls a real worker |
| PHP | `--prepare-composer` | Composer ZIP | Composer installs from a local feed and invokes a real worker |
| Go | `--prepare-go` | Module `.info`, `.mod` and `.zip` | A new Go project resolves the nested tag through a local proxy and calls the worker |
| .NET | `--prepare-nuget` | `.nupkg` | A new .NET project restores from the isolated feed and invokes the worker |
| Java | `--prepare-maven` | JAR, POM, sources, Javadoc, signed rehearsal ZIP and its public key | A separate Maven project resolves the checked package and calls the worker; receipt verification checks the ZIP layout, checksums and signatures |

Receipts are in `.cache/yampdf/registry-candidates/<commit>/<component>/receipt.json`. Run `bun run toolbox run bun tools/scripts/package/registry-candidate.script.ts --rehearse` to verify the receipts against the checked-out commit and the artifact files. The aggregation returns a nonzero exit code when any supported component lacks valid evidence. Consumer results are scoped to their recorded platforms. The current rehearsal harness produces Linux x64 glibc evidence. The [support matrix](planning/support-matrix.json) records additional native platform qualification separately.

## Choose a release identity

1. Run `bun run release:plan --baseline=origin/main --target=HEAD --prerelease=alpha --json` to preview a first alpha. Each component uses its own planned version.
2. Use the validated [Git release procedure](versioning.md) for promotion, tagging and recording. Confirm the component tag resolves to the certified `main` promotion. Go also requires the nested module tag described below.
3. Review the exact archive SHA-256, license and clean-consumer receipt for each target platform. A ZIP regenerated from equivalent files can differ due to packaging timestamps. Preserve the verified archives for approval and upload.

## Stage the verified artifacts in GitHub Actions

Open **Actions → Registry candidate → Run workflow** on the default branch. Enter the component ID, the exact annotated component tag and the merged develop-to-main promotion PR number. The workflow checks the tag and ledger, the promoted tree and CI evidence before building. Use a tagged revision that already includes this candidate tooling. Historical revisions without it can still be inspected through their recorded release assets and evidence.

Download the staged archive from the successful run before its 30-day expiration. It contains the promotion provenance, the platform receipt, the certified package files and `SHA256SUMS`. Run `sha256sum --check SHA256SUMS` from the extracted directory before reviewing or submitting the artifacts. Keep the provenance and receipt with the exact archives.

## Configure the authorized npm publisher

The registry-candidate workflow stages expiring GitHub Actions artifacts and has no registry write credentials. The owner has authorized one direct npm publication path: the guarded Git release flow dispatches `publish-npm.yml` on `main` for an exact new TypeScript component tag. That workflow verifies the promotion and package receipt, then publishes only `yampdf` with GitHub Actions OIDC through the `publish-npm` environment. No npm token or other OIDC token secret is stored in GitHub, and future certified releases require no per-release approval.

The worker-artifacts workflow automatically attaches the eight verified worker files, `worker-assets.json`, `worker-builds.json`, worker notices and `SHA256SUMS` to the exact project GitHub Release. It verifies the certified promotion, manifest and checksums before writing release assets. The release script only dispatches the workflow; it does not run npm or another registry command.

### npm

1. Reserve the npm name `yampdf`. The SDK chooses the worker based on OS, CPU and, for Linux, libc. The worker comes from the exact project GitHub Release. Chromium for HTML rendering has its own provisioning policy.
2. The release automatically runs **Native worker artifacts** after the exact project release is published. It records eight successful native PDF inspections and attaches the verified worker manifest and assets to that release. To qualify the platform matrix before promotion, use the workflow's rehearsal mode; rehearsal checks its dispatch revision and keeps the per-platform receipts as workflow artifacts.
3. For the one-time npm bootstrap, wait for the first certified `publish-npm.yml` run to produce its exact `yampdf-VERSION.tgz` artifact. Check `npm whoami --registry=https://registry.npmjs.org`, then run `npm stage publish ./yampdf-VERSION.tgz --tag prealpha` with that exact file. Open npm's **Staged Packages** page, inspect the package, and approve this first stage with 2FA (`npm stage approve <stage-id>`). This one-time step establishes the public npm identity; later releases do not use staging or manual approval.
4. Configure npm's **Trusted Publisher** for `yampdf` when the next certified TypeScript release is ready. Select publisher **GitHub Actions**, organization `CartagoGit`, repository `yampdf`, workflow `publish-npm.yml`, and environment `publish-npm`; explicitly allow **npm publish** and **npm dist-tag**. The first successful OIDC publish must complete within two days of creating the setting, or npm expires that configuration. If the release is not ready in that window, delete the expired setting and create a fresh one when it is. Use Node 22.14+ and npm CLI 11.21.0+ (or 12.2.0+ on the 12.x line) for the publisher. Do not add an npm token or OIDC token secret to GitHub. [Staged publishing](https://docs.npmjs.com/staged-publishing/) · [Trusted publishing](https://docs.npmjs.com/trusted-publishers/)
5. After bootstrap, the guarded release flow dispatches `publish-npm.yml` with the exact project tag, new annotated TypeScript tag and promotion number. Each release updates its lifecycle tag (`stable`, `beta`, `alpha` or `prealpha`). The publisher sets `latest` to the highest version in the best published channel in that order. A retry of an already-published release verifies its integrity and reconciles `latest` without publishing again. The workflow accepts only the exact main promotion and matching TypeScript release. A failed dispatch can be retried after the tag and release-note steps; those steps preserve existing verified tags and notes.
6. In a clean project, run `npm install --save-exact yampdf` for the default channel, then `npx --no-install yampdf setup` to verify provisioning without creating a PDF. Normal SDK calls provision automatically. For an offline consumer, carry the verified cache or set `YAMPDF_WORKER` to a verified executable. Setting `YAMPDF_OFFLINE=1` disables the SDK worker download.

The Linux worker build receipts report the newest required glibc ABI (at most
2.35) or a static musl binary. Chromium availability and HTML rendering are
qualified separately from the native PDF operations.

To reproduce the candidate preparation locally after verifying and downloading the release assets, run:

```sh
YAMPDF_RELEASE_WORKER_DIR=/absolute/path/to/worker-assets \
  bun run release:registry-candidate --prepare-component=ts
```

### PyPI

1. On PyPI, add a pending trusted publisher from your account settings for the first upload. For an existing project, add it under the project's publishing settings. TestPyPI has a separate account and trust configuration.
2. Review the exact wheel and sdist with `python3 -m twine check --strict WHEEL SDIST`. The registry identity uses the projected PEP 440 version, such as `0.11.0a1`.
3. With authorization, give the verified archives to the PyPA publishing action configured for the destination and trusted workflow. Then install the exact version in an empty virtual environment and run the real worker smoke. [PyPI publishing](https://docs.pypi.org/publishing/publishing-to-pypi/) · [Pending trusted publishers](https://docs.pypi.org/trusted-publishers/creating-a-project-through-oidc/)

### PHP, Symfony and Laravel

YamPdf stages one Composer package, `yampdf/yampdf`, from the certified PHP release candidate. Keep the package source in `product/yampdf/bindings/php` and stage the static Composer feed for the YamPdf Pages site. Packagist.org reads the manifest from the Git repository root. The static feed reads the SDK manifest from its certified ZIP. [Packagist submission requirements](https://packagist.org/about) · [Composer repositories](https://getcomposer.org/doc/05-repositories.md)

1. Run **Registry candidate** with component `php`, the exact annotated PHP component tag, and its merged promotion number. Download the successful artifact and check its `SHA256SUMS`.
2. Stage the feed from the exact candidate directories for every version the site should continue serving. The destination must be new. Pass the HTTPS URL where the site's `composer/` directory will be served.

   ```sh
   bun tools/scripts/package/composer-feed.script.ts \
     .cache/composer-feed https://cartagogit.github.io/yampdf/composer/ \
     /path/to/verified-php-candidate
   (cd .cache/composer-feed && sha256sum --check SHA256SUMS)
   ```

3. After the site serves the staged feed, configure this source once in the consuming project. PHP, Symfony and Laravel use the same commands and the same package.

   ```sh
   composer config repositories.yampdf composer https://cartagogit.github.io/yampdf/composer/
   composer require 'yampdf/yampdf:VERSION'
   ```

Replace `VERSION` with the PHP component version. Set `YAMPDF_WORKER` to the verified executable for the consumer's platform. The staging command writes the feed to a local directory for the Pages build.

### crates.io

1. Confirm ownership of the crate name on crates.io. Follow the registry's first crate setup with the owner when the name is new. Build and verify the locked crate in a clean staging directory before the approved publish step.
2. Configure trusted publishing for future versions when the crate settings support it. If bootstrap requires a token, use an owner-approved scoped token only for that step.
3. Verify that Cargo resolves the exact public version in a fresh consumer and compiles the worker. [Cargo publishing](https://doc.rust-lang.org/cargo/reference/publishing.html) · [crates.io trusted publishing](https://blog.rust-lang.org/2025/07/11/crates-io-development-update-2025-07/)

### Go modules

1. Use the [module path](../product/yampdf/bindings/go/go.mod) and the component version in the ledger. The release tag must be `product/yampdf/bindings/go/vVERSION` on the exact certified revision. Git is the distribution surface for this module.
2. Rehearse with the offline module artifacts and external consumer before the approved public tag.
3. Verify a fresh `go get github.com/CartagoGit/yampdf/product/yampdf/bindings/go@vVERSION` and run the worker smoke. [Go module tag mapping](https://go.dev/ref/mod#mapping-versions-to-commits)

### NuGet

1. On nuget.org, confirm you can publish package ID `YamPdf`. Add a Trusted Publishing policy for the GitHub workflow. Grant the new-package scope for an approved initial publication and limit the pattern to `YamPdf`.
2. Verify the `.nupkg` against its receipt. Use the trusted login action to exchange the job identity for the short-lived publish key in the approved workflow.
3. Restore the exact public version in a new project and verify native worker resolution. [NuGet trusted publishing](https://learn.microsoft.com/en-us/nuget/nuget-org/trusted-publishing)

### Maven Central

1. Claim the namespace for the [Java coordinates](../product/yampdf/bindings/java/pom.xml) in the Central Portal and complete the ownership challenge.
2. Obtain a scoped Portal user token and prepare the approved signing identity. The offline rehearsal signs the JAR, POM, sources and Javadoc with a disposable local OpenPGP key. It checks the Maven coordinate paths, MD5 and SHA-1 sidecars, and all four signatures against the included rehearsal public key. Prepare the owner-approved signatures for the actual upload.
3. Use Central's manual publication step to review the validated bundle and explicitly release it after approval. Resolve the exact coordinates from a separate Maven project and run the worker smoke. [Central requirements](https://central.sonatype.org/publish/requirements/) · [Central Portal token](https://central.sonatype.org/publish/generate-portal-token/)

## Add a distribution target

Add its release identity and path to the component catalog, then declare its archive format and registry in the distribution catalog. Pin the packaging tool in the cumulative toolbox. Add an exact artifact consumer proof before describing a platform as supported. Update the generated distribution surface from the catalog and ledger fields. An unverified package stays in rehearsal until the public install evidence can be recorded.
