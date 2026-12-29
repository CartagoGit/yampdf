# Distribution

YamPdf's [component catalog](../releases/components.json) declares release identities. The [distribution catalog](../releases/distribution.json) declares candidate formats. The [release ledger](../releases/state.json) records component versions and actual registry publication. A local receipt records the exact staged files and identifies the archives used by the clean consumer. For Java, the consumer resolves the binary JAR and POM. The rehearsal separately checks the source and Javadoc JARs, all four detached signatures and checksums, and the Central ZIP layout. It does not record a registry publication.

## Rehearse a candidate locally

1. Check out the exact candidate commit in a clean clone. Run the package commands from the repository root.
2. Build the cumulative image with `bun run toolbox build`. The tools and runtime pins come from [the toolbox](../docker/toolbox/README.md). Dart Sass archive and member pins are owned by `product/yampdf/core/toolchain/dart-sass.json`; the current slim TAR projects its verified Linux x64 glibc entry without adding Sass assets to YamPdf releases.
3. Prime a separate dependency cache before the isolated run. Populate its Cargo home with `cargo fetch --locked --manifest-path product/yampdf/core/Cargo.toml`. For Maven, point `YAMPDF_MAVEN_LOCAL_REPOSITORY` to a local repository populated by Maven install against the checked-out Java POM. The rehearsal checks the pinned Jackson archive digest before use.
4. Run the non-npm preparers shown below with networking disabled. Verify every receipt in the same isolated toolbox. Mount the checkout, the primed Cargo home and, for Java, the Maven repository into the one toolbox container. Keep registry credentials out of the container.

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

For Java, also pass `-e YAMPDF_MAVEN_LOCAL_REPOSITORY=/dependency-seed/maven` and populate that directory first. The same container command accepts the other non-npm flags. Prepare the npm candidate on a supported native host using the pinned tools and the command in the npm section.

| Component | Prepare flag | Candidate files | Consumer evidence |
| --- | --- | --- | --- |
| Rust | `--prepare-crate` | `.crate` | Worker built from the extracted archive and used to inspect a PDF |
| TypeScript and JavaScript | [Native npm preparer](#npm) | One `yampdf` SDK `.tgz` | Plain Node and Bun install the SDK. It provisions the matching release worker on first use |
| Python | `--prepare-python` | Wheel and sdist | An external consumer installs the wheel and calls a real worker |
| PHP | `--prepare-composer` | Composer ZIP | Composer installs from a local feed and invokes a real worker |
| Go | `--prepare-go` | Module `.info`, `.mod` and `.zip` | A new Go project resolves the nested tag through a local proxy and calls the worker |
| .NET | `--prepare-nuget` | `.nupkg` | A new .NET project restores from the isolated feed and invokes the worker |
| Java | `--prepare-maven` | JAR, POM, sources, Javadoc, signed rehearsal ZIP and its public key | A separate Maven project resolves the checked package and calls the worker; receipt verification checks the ZIP layout, checksums and signatures |

Receipts are in `.cache/yampdf/registry-candidates/<commit>/<component>/receipt.json`. Run `bun run toolbox run bun tools/scripts/package/registry-candidate.script.ts --rehearse` to verify the receipts against the checked-out commit and the artifact files. The aggregation returns a nonzero exit code when any supported component lacks valid evidence. Consumer results are scoped to their recorded platforms. The current rehearsal harness produces Linux x64 glibc evidence. The [support matrix](planning/support-matrix.json) records additional native platform qualification separately.

Rust source consumers can check the compiler required by the locked dependencies and the compiler used to build the extracted crate in the [support matrix](planning/support-matrix.json). Cargo editions govern source syntax and behavior. The package and its dependencies determine the required compiler. C ABI consumers can link the prebuilt native archive directly.

## Choose a release identity

1. Run `bun run release:plan --baseline=origin/main --target=HEAD --prerelease=alpha --json` to preview a first alpha. Each component uses its own planned version.
2. Use the validated [Git release procedure](versioning.md) for promotion, tagging and recording. Confirm the component tag resolves to the certified `main` promotion. Go also requires the nested module tag described below. After tagging, reconcile that exact `main` release into an isolated DelendAI unit and run `record.script.ts --revision=<certified-main-sha> --tag=<project-tag>` before delivery to `develop`. Git recording preserves independently verified registry receipts, history and immutable reservations; a Git tag alone never establishes a registry publication.
3. Review the exact archive SHA-256, license and clean-consumer receipt for each target platform. A ZIP regenerated from equivalent files can differ due to packaging timestamps. Preserve the verified archives for approval and upload.

## Plan downloadable component assets

For a component whose exact release is already recorded in `releases/state.json`, the offline planner verifies the local candidate's provenance, receipt, archive names, byte counts and SHA-256 values before producing a deterministic asset plan. It binds the plan to the annotated component tag and commit, which must be present in and reachable from the current checkout. The plan includes a `.sha256` companion for every archive and for its provenance JSON companion, and reports the registry component/version reference with its published or candidate-unpublished state. A `plannedRegistry` destination is descriptive only and does not authorize publishing there. The planner makes no network request and cannot attach or publish files.

```sh
bun tools/scripts/package/release-download-plan.script.ts --help
bun tools/scripts/package/release-download-plan.script.ts \
  --component=php \
  --candidate=/path/to/verified-registry-candidate
```

The output is a plan for owner review, not a release upload. Downloadable binaries are separate from GitHub's automatic source archives. GitHub allows at most 1000 assets per release, and every asset must be under 2 GiB; GitHub documents no aggregate release-size limit. The planner counts each archive and its checksum, plus the provenance manifest and its checksum, against that per-release asset cap and rejects filename collisions or an oversized archive. [GitHub release limits](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases) · [Managing releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository).

For an immutable release, prepare the draft and verify its notes, tag, plan and checksums before publishing it. Publishing or attaching assets requires a separate owner-authorized workflow. Do not copy signing keys, temporary intermediates or files that are not in the verified registry receipt into the release assets.

## Stage the verified artifacts in GitHub Actions

Run the operator without `--stage` to print the workflow, component tag, archive format and promotion number. Supply the component version and the pull request that merged that component's release into `main`.

```sh
bun run distribution -- php 0.10.2 46
bun run distribution -- php 0.10.2 46 --stage
```

The second command uses your existing GitHub CLI login to request **Registry candidate** on `develop`. If needed, sign in with `gh auth login --hostname github.com`. For the browser equivalent, open **Actions → Registry candidate → Run workflow**, select `develop`, and enter the component, tag and promotion from the plan. The workflow checks the annotated tag, ledger, promoted tree and CI evidence before building. Use a tagged revision that already includes this candidate tooling. Historical revisions without it can still be inspected through their recorded release assets and evidence.

Open the successful run and download its registry candidate from **Artifacts** before the 30-day expiration. In the extracted directory, run `sha256sum --check SHA256SUMS`. Keep the provenance and consumer receipt together with the verified archives.

## Prepare the release documentation artifact

After the certified release has been reconciled on `develop`, run the
read-only **docs** workflow from `main` with `release_tag` and
`distribution_ledger_sha`. Supply the annotated tag for the live main
commit and the exact integration commit recording its public package
receipts. The artifact records both revisions in `app-versions.json`.
Installation, Playground and Downloads use the same validated distribution
view while the app code and versions remain pinned to the release tag.

Use that successful run ID when preparing the separate **pages** workflow.
Its gate checks the release, source, route files and ledger identity before
the deployment job can run. An artifact from a source-only build or a ledger
for a different release fails the gate.

## Inventory the recorded public distribution

```sh
bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION
```

Use the latest project tag recorded by the Release Engine. The read-only plan pins package names and component versions to the tagged manifests and checks their annotated component tags. It reports the exact install command and recorded publication receipt where available. Fresh public consumer certification is reported separately. An absent or unmatched receipt leaves the channel pending, including native C and C++ when no public archive has been verified.

To re-run the isolated public consumers, supply an absolute new JSON path inside the checkout's ignored `.cache/yampdf/checkpoints/` directory. Create its parent directory before running the command.

```sh
bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION --live --output=/absolute/checkout/.cache/yampdf/checkpoints/distribution.json
```

The live runner uses the existing toolbox and schedules up to two lane checks concurrently. Each independent proof runs on a worker thread so synchronous toolbox commands can overlap. The report preserves catalog order. C and C++ share one native archive proof. Add `--component=ID` to run a single lane, or supply `--python-candidate=DIR` and `--java-candidate=DIR` when you have their exact retained candidate artifacts. These artifacts establish identity; the consumer still downloads from the public registry. A missing candidate, missing publication, unavailable producer, failed integrity check or skipped lane keeps the release incomplete and returns exit code 1. The plan and report list required channels staged for their first publication under `pendingBootstrap`. The report remains incomplete while any of these channels still needs to join the public matrix. The JSON report is still saved with the eligible measurements and their hashes. The Rust lane uses the same read-only consumer as the protected crates.io workflow. The C and C++ lanes still require public native archive admission.

An ordinary certified release dispatches the native SDK attachment after a new
core component tag is published. C99 and C++11 share the Linux x64 glibc
archive on the matching core GitHub Release. Its checksum and attested evidence
are published alongside it. An unchanged core version carries forward its
existing archive. Manual workflow recovery requires the exact project tag, core
tag and validated promotion.

## Set up accounts and credentials

Check the distribution catalog and [project policy](delendai/PROJECT-POLICY.md#2-releases-always-no-exceptions) for each registry’s authorized publication route. Hosted publishers use their own protected environments. Packagist indexes eligible Composer tags, and the Go proxy resolves the exact nested module tag. To manage an existing environment, open **GitHub repository → Settings → Environments**, then select its name. For a future authorized workflow that needs a secret, use **Environment secrets → Add environment secret**. Restrict its deployment refs under **Deployment branches and tags**. Shared setup information can include usernames, package IDs, namespace verification status, and workflow and environment names. Enter credential values directly in the authorized environment or supply local credentials from `{{shellEnvs}}`. [GitHub environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)

### Read the exact publisher configuration

The [distribution catalog](../releases/distribution.json) defines the prospective workflow filename, environment and credential names. Use the same read-only command for any component, without installing additional publishing tools:

```sh
bun run release:publisher-plan --component=python
```

The result identifies the package, exact recorded release, workflow filename, environment, whether the workflow exists, and whether registry writes are authorized. A planned workflow name is an onboarding configuration value. Registry write authorization belongs to each catalog entry. Automatic Packagist indexing and public Go module resolution have separate evidence requirements. `workflowPresent` reports presence in the current checkout; configure the provider only after the named workflow is present on the released `main` branch. To verify a prepared candidate against its exact merged promotion, pass its component tag, promotion number and artifact directory:

```sh
bun run release:publisher-plan --component=python --tag=python/vVERSION --promotion=PR_NUMBER --candidate=/path/to/verified-candidate
```

This command performs read-only provenance and artifact verification. It never authenticates to or uploads to a package registry.

## Publication after the component release

A registry workflow may be dispatched by the ordinary release finish when the newly changed component version has its own annotated tag pointing to the same certified main merge. Each dispatched provider receives the exact main commit as `expected_main`. The candidate stage checks the workflow revision and the verified component tag before staging an archive. An unchanged component stays idle unless the release introduces the [first exact Ruby grant](#rubygems-candidate-rehearsal) for the still-current version. That grant binds the original component promotion and worker separately from the newly certified workflow commit. The separately authorized first-package and recovery paths use the protected workflow and the exact component tag and original promotion. Package publishing does not run on an hourly schedule.

The release gate checks conditional jobs against the workflow definitions. An inactive npm consumer, GitHub Packages mirror or download collector requires a successful admission job in the same workflow run. A missing selector, another run's success or a cancelled job blocks promotion.

GitHub release metadata and private candidate archives identify what was built. A public registry receipt and an ordinary isolated consumer establish what can be installed from the public registry. Before alpha, record the first public package, current package and installation documentation, and real public-consumer evidence for every supported ecosystem in the [public distribution matrix](delendai/evidence/public-distribution-matrix.md).

## Configure the authorized npm publisher

The registry-candidate workflow stages expiring GitHub Actions artifacts and has no registry write credentials. The owner has authorized one direct npm publication path: the guarded Git release flow dispatches `publish-npm.yml` on `main` for an exact new TypeScript component tag. That workflow verifies the promotion and package receipt, then publishes only `yampdf` with GitHub Actions OIDC through the `publish-npm` environment. No npm token or other OIDC token secret is stored in GitHub, and future certified releases require no per-release approval.

When only npm publication is authorized, use `bun run release finish <project-version> --npm-only`.
The engine records the scope on the project tag, retains the project and canonical component tag checks, and leaves the Composer numeric alias and Go resolver tag uncreated.
It also keeps the other registry publishing workflows idle. A root Composer version that could resolve the project tag, or a root Go module, makes the constrained release fail before writing tags.
The release notes and ledger retain the original scope. A later authorized finish on that same certified main commit can create the deferred aliases without rewriting the existing annotated tags.

Use `bun run release npm-status <project-version>` to inspect the exact release's dispatches, including queued runs with zero jobs, inconsistent workflow snapshots, and the live registry version. The command marks publication verified only when its registry integrity matches the recorded receipt for the exact release. A repeated `release finish` reports an existing dispatch. If all exact runs have consistently reached a terminal failure and the version is still absent from npm, `bun run release npm-retry <project-version>` dispatches the same certified main release. An active or inconsistent run remains pending until GitHub provides a conclusive state.

The worker-artifacts workflow automatically attaches the eight verified worker files, `worker-assets.json`, `worker-builds.json`, worker notices and `SHA256SUMS` to the exact project GitHub Release. It verifies the certified promotion, manifest and checksums before writing release assets. The release script only dispatches the workflow; it does not run npm or another registry command.

After successful npm publication or reconciliation of an existing version, a separate job archives `yampdf-VERSION.tgz` and `yampdf-VERSION.tgz.sha256` on the TypeScript component release at `ts/vVERSION`. It rechecks the certified candidate receipt and requires the tarball's SHA-512 to match the public npm version's `dist.integrity`. If npm returns 404 for that version, the job waits up to five minutes for it to become public. If that window expires, rerun the attachment job once npm shows the version. Use `sha256sum -c yampdf-VERSION.tgz.sha256` with both files in the same directory to verify a download. Retries keep matching assets and fail on conflicts. The job skips the one-time bootstrap while npm has yet to publish the version.

### npm

1. Reserve the npm name `yampdf`. The SDK chooses the worker based on OS, CPU and, for Linux, libc. The worker comes from the exact project GitHub Release. Chromium for HTML rendering has its own provisioning policy.
2. The release automatically runs **Native worker artifacts** after the exact project release is published. It records eight successful native PDF inspections and attaches the verified worker manifest and assets to that release. To qualify the platform matrix before promotion, use the workflow's rehearsal mode; rehearsal checks its dispatch revision and keeps the per-platform receipts as workflow artifacts.
3. For the one-time npm bootstrap, wait for the first certified `publish-npm.yml` run to produce its exact `yampdf-VERSION.tgz` artifact. Check `npm whoami --registry=https://registry.npmjs.org`, then run `npm stage publish ./yampdf-VERSION.tgz --tag prealpha` with that exact file. Open npm's **Staged Packages** page, inspect the package, and approve this first stage with 2FA (`npm stage approve <stage-id>`). This one-time step establishes the public npm identity; later releases do not use staging or manual approval.
4. Configure npm's **Trusted Publisher** for `yampdf` when the next certified TypeScript release is ready. Select publisher **GitHub Actions**, organization `CartagoGit`, repository `yampdf`, workflow `publish-npm.yml`, and environment `publish-npm`; explicitly allow **npm publish** and **npm dist-tag**. The first successful OIDC publish must complete within two days of creating the setting, or npm expires that configuration. If the release is not ready in that window, delete the expired setting and create a fresh one when it is. Use Node 22.14+ and npm CLI 11.21.0+ (or 12.2.0+ on the 12.x line) for the publisher. Do not add an npm token or OIDC token secret to GitHub. [Staged publishing](https://docs.npmjs.com/staged-publishing/) · [Trusted publishing](https://docs.npmjs.com/trusted-publishers/)
5. After bootstrap, the guarded release flow dispatches `publish-npm.yml` with the exact project tag, new annotated TypeScript tag and promotion number. Each release updates its lifecycle tag (`stable`, `beta`, `alpha` or `prealpha`). The publisher sets `latest` to the highest version in the best published channel in that order. A retry of an already-published release verifies its integrity and reconciles `latest` without publishing again. The workflow accepts only the exact main promotion and matching TypeScript release. A failed dispatch can be retried after the tag and release-note steps; those steps preserve existing verified tags and notes.
6. Before requesting npm write permissions, the publisher runs the packaged Preview proof using the same verified tarball it will upload. A relevant project release without a new TypeScript tag dispatches the same proof with a read-only worker rehearsal. The workflow retains its exact project and archive identities, original runner image details, JUnit XML and test log. An unchanged proof fingerprint can retain an unexpired receipt from a successful ancestral Actions run. Missing or expired evidence requires a new proof.
7. In a clean project, run `npm install --save-exact yampdf` for the default channel, then `npx --no-install yampdf setup` to verify provisioning without creating a PDF. Normal SDK calls provision automatically. For an offline consumer, carry the verified cache or set `YAMPDF_WORKER` to a verified executable. Setting `YAMPDF_OFFLINE=1` disables the SDK worker download.

The Linux worker build receipts report the newest required glibc ABI (at most
2.35) or a static musl binary. Chromium availability and HTML rendering are
qualified separately from the native PDF operations.

To verify the published worker bundle, download `SHA256SUMS`, `worker-assets.json`,
`worker-builds.json`, the notices archive, and all worker binaries from the same
project release into one empty directory. From that directory, run
`sha256sum --strict --check SHA256SUMS` with GNU coreutils, or
`shasum -a 256 -c SHA256SUMS` on macOS. Match the revision in both JSON receipts to
the project tag's peeled commit. Each target's filename, byte count and hash
must agree across the manifest and build receipts. The `inspectionPages` field
records the one-page fixture inspection performed on that target's native runner.

To reproduce the npm candidate on Linux x64 glibc, use the exact release checkout and verified worker bundle. The native preparer installs locked dependencies, builds the engine manager, and provisions the pinned browser. It then installs the SDK in clean Node and Bun consumers and exercises worker inspection, CSS, SCSS and Sass rendering. Preparation requires network access for the pinned browser and the cold Sass download. The workflow verifies the resulting archive and receipt in the network-disabled toolbox.

```sh
YAMPDF_RELEASE_WORKER_DIR=/absolute/path/to/worker-assets \
  bun tools/scripts/package/prepare-npm-candidate.script.ts
```

### PyPI

1. For the first upload, open **Your account → Publishing** on PyPI. Enter the project name from the [Python manifest](../product/yampdf/bindings/python/pyproject.toml). For an existing project, open **Your projects → Manage → Publishing**. Select **GitHub Actions**, enter owner `CartagoGit` and repository `yampdf`, workflow filename `publish-pypi.yml` and environment `publish-pypi` once the planned publisher exists. Choose **Add**. TestPyPI has a separate account and publisher configuration. OIDC supplies the publishing credential. [Existing project publisher](https://docs.pypi.org/trusted-publishers/adding-a-publisher/) · [Pending trusted publishers](https://docs.pypi.org/trusted-publishers/creating-a-project-through-oidc/)
2. Review the exact wheel and sdist with `python3 -m twine check --strict WHEEL SDIST`. The registry identity uses the projected PEP 440 version, such as `0.11.0a1`.
3. After the owner-authorized workflow is certified on main, dispatch the independent Python release with `gh workflow run publish-pypi.yml --ref main -f tag=python/vVERSION -f promotion=ORIGINAL_PR -f mode=publish`. For rehearsal, select `mode=rehearse`. The current workflow and the historical package source are independently certified. The private candidate proof renders a real PDF before the OIDC job; ordinary PyPI installation and disconnected warm rendering are then verified by a separate read-only consumer job. The publisher attaches a PyPI Publish Attestation for each file it uploads. Before recording a new publication, the recorder checks the public archive bytes and validates the attestations against the certified workflow revision. Download the same-run candidate and public proof artifacts and record the actual registry receipt in an owned work unit using `bun tools/scripts/release/engine/record-pypi.script.ts --candidate=DIR --tag=python/vVERSION --promotion=ORIGINAL_PR --run=RUN_ID --attempt=ATTEMPT --public-proof=FILE --record`. Release finish dispatches only an unrecorded independent Python version and observes prior exact dispatch history. No tokens or manual per-version approvals are required.

When the authenticated publisher step fails after the exact files become public, retain the original registry-candidate artifact before any rerun. Use the existing exact candidate and verify both public downloads; a rebuild cannot replace an immutable registry version. If the original qualification artifact has been lost, run fresh candidate and ordinary public installed proofs against the retained original archive. The recorder's explicit `--recovery-private-proof=FILE --workflow-promotion=PR_NUMBER` mode requires a completed failed original publisher attempt, successful original candidate and qualification jobs, both fresh proof receipts, certified source identities and matching public bytes. Its default remains read-only. See the [Python 0.15.0 recovery evidence](delendai/evidence/python-0.15.0-publication.md).

### PHP, Symfony and Laravel

YamPdf uses one Composer package, `yampdf/yampdf`, for plain PHP, Symfony and Laravel. The [root Composer manifest](../composer.json) exposes the PHP SDK in this repository. Corrected releases derive the root package version from the PHP component and expose a plain numeric Composer alias, independent of the project tag. The [PHP component manifest](../product/yampdf/bindings/php/composer.json) supplies the description, keywords, PHP requirements, documentation and source links, and other package metadata. Release preparation projects that manifest into the root adapter, changing only the repository-relative autoload paths and using the independently generated PHP version. The Packagist language badge may reflect GitHub’s repository-wide detected language rather than the PHP SDK. Package runtime requirements, source paths and installed PHP consumer evidence identify the actual binding. Composer’s strict validation uses `--no-check-version` only for this intentionally explicit, independently versioned adapter; the release gate separately verifies exact version equality.

Use `lastRelease.tag`, `components.php.releasedVersion` and the certified `components.php.composerTag` in the [release ledger](../releases/state.json) to find the project tag, PHP SDK version and Composer alias. The publisher plan leaves the registry version unset until the independent alias is certified. Confirm that the release includes the tested root Composer package and its pinned worker manifest, then verify the existing Packagist registration; submitting a second package is unnecessary.

1. Sign in to Packagist with GitHub and open the existing `yampdf/yampdf` package.
2. Confirm its source repository is `https://github.com/CartagoGit/yampdf`; keep the same repository and package.
3. Open `yampdf/yampdf`, verify that the exact bare numeric PHP alias is indexed at the same certified commit as its php/v component tag, and check that GitHub synchronization is active. [Packagist submission and GitHub synchronization](https://packagist.org/about#github-hook)

Automatic indexing is authorized for the exact certified PHP alias once the compatible worker has passed ordinary default rendering proof. The active GitHub push webhook updates the existing Packagist registration.

For the one-time correction of historical project-version listings, use a fresh consumer directory:

1. Read the exact verified PHP alias (`VERSION`) from `components.php.composerTag` in the release ledger. Run `composer require "yampdf/yampdf:VERSION"`, replacing `VERSION` with that alias. Confirm the installed version and source reference with `composer show yampdf/yampdf`, then generate real HTML with `require 'vendor/autoload.php';` and `YamPdf\render(['html' => '<h1>Hello</h1>'])` using the ordinary installed defaults.
2. Open the [existing Packagist package](https://packagist.org/packages/yampdf/yampdf) as its maintainer. In the versions list, select the remove (×) control beside each erroneous historical general project version identified by the read-only Packagist observation, then confirm the version soft-deletion. Preserve the verified PHP alias and the package registration. [Packagist version immutability](https://packagist.org/about/version-immutability)
3. In a separate fresh project, run `composer require yampdf/yampdf` and `composer show yampdf/yampdf`. Verify the selected independent PHP version and repeat the real default HTML render. The public registry observation must show only eligible PHP versions for ordinary version selection. Future general project tags with a different PHP manifest version are ignored, and new PHP aliases are generated by the certified release engine.

After the correction, install normally in PHP, Symfony or Laravel:

```sh
composer require yampdf/yampdf
```

On the first PDF operation, the SDK fetches and verifies the pinned worker for a supported platform and caches it for later calls. For an offline install with a pre-provisioned worker, set `YAMPDF_WORKER` to the verified executable. [Composer library versioning](https://getcomposer.org/doc/02-libraries.md)

#### Operator feed rehearsal

1. Run **Registry candidate** with component `php`, the exact annotated `php/vVERSION` tag from `components.php.releasedVersion` in the ledger, and its merged promotion number. Download the successful artifact and check its `SHA256SUMS`.
2. Stage the feed from the exact candidate directories for every version the site should continue serving. The destination must be new. Keep this as an operator artifact until a publication host is authorized, then check the generated checksums. The [Composer feed test](../tools/scripts/package/composer-feed.spec.ts) exercises a loopback serving fixture for URL verification.

   ```sh
   bun tools/scripts/package/composer-feed.script.ts \
     .cache/composer-feed https://operator.invalid/yampdf/composer/ \
     /path/to/verified-php-candidate
   (cd .cache/composer-feed && sha256sum --check SHA256SUMS)
   ```

See the [project publication policy](delendai/PROJECT-POLICY.md) for the authorized distribution surfaces.

### crates.io

1. Sign in to crates.io with GitHub and confirm the crate name in the [Rust manifest](../product/yampdf/core/Cargo.toml). For an approved first release, open **Account Settings → API Tokens → New Token**, grant the new-crate publication scope needed for bootstrap, and authenticate Cargo for that release. Build and verify the locked crate in a clean staging directory before approval.
2. For later versions, open the crate page and choose **Settings → Trusted Publishing**. Enter GitHub owner `CartagoGit`, repository `yampdf`, workflow filename `publish-crates.yml` and environment `publish-crates` once the planned publisher exists. The publishing job requests `id-token: write` and exchanges its identity with `rust-lang/crates-io-auth-action@v1`. Revoke the bootstrap token once it is no longer needed.
3. Verify that Cargo resolves the exact public version in a fresh consumer and compiles the worker. [Cargo publishing](https://doc.rust-lang.org/cargo/reference/publishing.html) · [crates.io trusted publishing](https://blog.rust-lang.org/2025/07/11/crates-io-development-update-2025-07/)

A Python version that shares its promotion with a new TypeScript version uses the project release worker bundle made by the npm workflow. If TypeScript is unchanged, the release engine dispatches `publish-project-workers.yml` for the exact certified Python and project tags before dispatching PyPI. The project workflow runs the shared native worker build, attaches the same allowlisted bundle and uses it for the packaged Preview proof. Its attachment job has GitHub contents write permission and no registry credentials. The credential-free candidate waits for a verified manifest while the exact producer is active. If the producer ends without the required files, the candidate stops before building or authenticating to PyPI.

After a Python upload, the publisher waits for the admitted files to appear in public release metadata. Before pip installation, the public consumer separately waits for the ordinary PyPI Simple index to show the same wheel and source hashes. Each wait is bounded. An inconsistent file fails immediately, while a later guarded run can verify an already matching upload without uploading it again.

### Go modules

1. Use the [module path](../product/yampdf/bindings/go/go.mod) and the component version in the ledger. The release tag must be `product/yampdf/bindings/go/vVERSION` on the exact certified revision. Git is the distribution surface for this module.
2. Rehearse with the offline module artifacts and external consumer before the approved public tag.
3. Verify a fresh `go get github.com/CartagoGit/yampdf/product/yampdf/bindings/go@vVERSION` and run the worker smoke. [Go module tag mapping](https://go.dev/ref/mod#mapping-versions-to-commits)

### NuGet

1. On NuGet.org, open your account menu and select **Trusted Publishing → Add new policy**. Enter GitHub owner `CartagoGit`, repository `yampdf`, workflow filename `publish-nuget.yml` and environment `publish-nuget` once the planned publisher exists. In the GitHub environment, open **Environment variables → Add environment variable**, then enter `NUGET_USER` and your NuGet account username. Grant the new-package scope for an approved initial publication and limit the package pattern to `YamPdf`.
2. Verify the `.nupkg` against its receipt. The approved workflow requests `id-token: write` only after the exact managed package qualifies in a clean private consumer, passes the configured NuGet username to the pinned `NuGet/login` action and uses the returned temporary API key to push the exact certified archive. It verifies the public repository signature and all package-member content because NuGet.org signs the archive after upload.
3. The public consumer restores the exact version from NuGet.org, verifies the signed archive digest and its embedded worker manifest, and performs cold A5 render, inspect, merge and save followed by disconnected warm rendering before a public receipt is recorded. [NuGet trusted publishing](https://learn.microsoft.com/en-us/nuget/nuget-org/trusted-publishing)

### Maven Central

1. Sign in to Central Portal, open **Namespaces → Add Namespace**, enter the group ID from the [Java coordinates](../product/yampdf/bindings/java/pom.xml), and complete the ownership challenge. The approved namespace is `io.github.cartagogit`. [Namespace ownership](https://central.sonatype.org/register/namespace/)
2. Open **Account → Generate User Token**, choose a display name and save the username and password securely when the portal presents them. In GitHub **Settings → Environments → publish-maven**, configure the secrets `MAVEN_CENTRAL_USERNAME` and `MAVEN_CENTRAL_PASSWORD`. Import the dedicated approved OpenPGP private key as `MAVEN_GPG_PRIVATE_KEY` and its passphrase as `MAVEN_GPG_PASSPHRASE`. Add the public variable `MAVEN_GPG_FINGERPRINT` matching the independently verified fingerprint in the distribution catalog. Publish the corresponding public key to a Central-supported keyserver and independently retrieve and verify it before activation. [Portal token](https://central.sonatype.org/publish/generate-portal-token/) · [OpenPGP requirements](https://central.sonatype.org/publish/requirements/gpg/)
3. The guarded `publish-maven.yml` workflow on certified main checks the exact Java component tag and historical promotion, verifies an ordinary installed private candidate from a fresh isolated Maven repository, signs only the four certified archive files using the approved key and submits the immutable bundle using the Portal API automatic publishing mode. The deployment journal preserves the accepted deployment ID across attempts. It verifies all four public archive digests and performs an ordinary Maven Central install, cold PDF operation/render and disconnected warm render before publication evidence can be recorded with `bun run release:record:maven --candidate=DIR --tag=java/vX.Y.Z --promotion=PR --workflow-promotion=PR --run=RUN --attempt=ATTEMPT --record`. [Portal API](https://central.sonatype.org/publish/publish-portal-api/) · [Central requirements](https://central.sonatype.org/publish/requirements/)

The Java candidate uses the certified Git commit time for the Maven and JDK archive entries, orders source and documentation archive paths, and suppresses Javadoc generation timestamps. Publication recovery compares the original binary, sources, Javadoc, and POM digests. The disposable rehearsal signatures and signing key are separate evidence and may differ between builds.

## Add a distribution target

Add its release identity and path to the component catalog, then declare its archive format and registry in the distribution catalog. Pin the packaging tool in the cumulative toolbox. Add an exact artifact consumer proof before describing a platform as supported. Update the generated distribution surface from the catalog and ledger fields. An unverified package stays in rehearsal until the public install evidence can be recorded.

## Independent PHP versions in the same repository

When a newly certified core release supplies its public worker assets, run `bun run release:adopt-php-worker --tag=vPROJECT_VERSION` to verify the exact GitHub release manifest, checksums and build receipts. Add `--apply` inside the owned Delendai worktree to adopt a newer core. A project release carrying the same core leaves the PHP worker pin untouched. The release engine then computes the PHP version and generated core compatibility before its installed-default qualification.

For corrected future PHP releases the root `composer.json` version is generated
from the PHP component by the Release Engine. Consumers use the ordinary
`yampdf/yampdf` package; no additional repository or branch is required.
The canonical `php/vVERSION` tag and plain numeric `VERSION` Composer alias must
point to the same certified main commit. The project keeps its independent
`vPROJECT_VERSION` tag. Composer ignores a project tag whose numeric version
disagrees with the explicit root PHP version. Release notes link all identities
reciprocally; recording verifies the alias and preserves historical releases.

The alias route is enabled by component registry metadata. Historical releases
without that capability retain their original unversioned root metadata and tag
behavior. A historical numeric tag without a root Composer manifest did not
index this package. A historical package-bearing tag with an omitted or matching root version
reserves its numeric identity and is rejected as a normalized collision. A tag
with a different explicit PHP version is ignored by Composer and does not
reserve that numeric identity; existing raw tags are never
repointed. Prior public stable versions remain immutable even after maintainer
soft-deletion. Public collision/deletion observations must remain separate from
local Composer fixtures and must be reconciled before public correction.

The initial public correction is complete. The independently certified PHP alias,
public package identity and ordinary default-consumer evidence are recorded in
`publicationReceipts.php` in the release ledger. Historical incorrect listings
were soft-deleted after exact-version installation and rendering succeeded;
their immutable version reservations and Git tags remain. Subsequent PHP releases
follow the same qualification and public verification process.

Numeric Composer aliases now require `installed-default-render-v1` qualification.
The offline release plan exposes `components[].composerAlias`; the durable
release record uses `components.php.composerAlias` with `qualified` or `deferred`
status, an explicit reason, and the exact adopted worker identity. A deferred
PHP Git component release still gets its canonical primary tag and release
notes, but no numeric alias. Retrying an already recorded deferred PHP version
cannot add its alias later. Adopt the subsequently published worker manifest,
bump PHP, and qualify that new version instead. Project-only changes do not
bump PHP, rewrite the root PHP version, or create a new PHP alias.

Run `bun tools/scripts/package/php-default-render-proof.script.ts --allow-downloads`
in the committed candidate checkout. This creates a private exact Git ZIP and
installs that archive with offline Composer using the one toolbox image. The
runtime has a fresh private home/cache, no worker or renderer overrides, and
uses only the packaged default path. Official worker/browser downloads require
the explicit flag. The producer verifies the installed source reference,
archive bytes, real A5 PDF and text, worker digest, activated browser executable
and activation record against the adopted worker release's toolchain pin.
It prints qualification JSON only after all checks pass; failures print no
proof. Add `--record` to record successful measured evidence under
`composerAliasQualifications.php.versions[PHP_VERSION]` in the release ledger;
this refuses concurrent changes to the candidate HEAD or ledger. Review and
commit that evidence before certification.
Its source commit must remain an ancestor with identical PHP package inputs;
recording the evidence does not require the ledger to contain its own SHA.

Once the corrected certified alias exists publicly, verify a fresh exact-version
`composer require yampdf/yampdf:PHP_VERSION` and default HTML rendering first.
Only after that succeeds may the owner soft-delete precisely the previously
observed wrong project-version listings. Then verify an unqualified
`composer require yampdf/yampdf` and default HTML in another clean consumer.
Higher wrong public versions otherwise prevent a meaningful unqualified check.
These are distinct public observations; local candidate proof neither publishes
nor declares Packagist availability. A clean actual npm default render remains
required before proceeding to Python publication.

## Retire verified wrong Packagist listings

The version-only helper defaults to a read-only plan:

```sh
bun tools/scripts/release/engine/retire-packagist-versions.script.ts --tag=vPROJECT_VERSION --php-proof=PUBLIC_PHP_EXACT_RECEIPT
```

This requires the committed x13 observation/reservation ledger, the exact
qualified Composer numeric alias and PHP source, and a successful exact-version PHP receipt from
the ordinary public consumer runner. Private candidate, inspect-only, failed or
incomplete receipts do not qualify. The current runner measures inert import,
cold default A5 HTML, qpdf/text oracles, disconnected warm reuse, official worker
and activated browser digests, process cleanup and removed scratch. Its receipt
files must be bounded, owner-held, regular and recent. No package is installed
by the cleanup helper. The observation and reservation ledger must be present before using this
helper; missing dependencies fail closed. PHP public exact-version
installation must already have passed. An unrelated pending npm publication
does not block correction of the PHP listings. Optional `--npm-proof=FILE`
validates an additional npm public-default receipt when supplied; it is not a
cleanup prerequisite. Both PHP and npm public verification remain required
before proceeding to Python publication.

The plan selects only pre-observed wrong numeric project versions with exact
historical source and current public references. It protects the corrected
alias, PHP primary releases, unknown versions and development references.
Immutable reservations remain after removal. Review the exact plan digest;
explicit `--apply --confirm=PLAN_DIGEST` re-creates the plan and requires
`PACKAGIST_USERNAME` and `PACKAGIST_MAIN_API_TOKEN` in the environment. The main
token is sent only in the Bearer header, never a URL, output or ledger. Do not
put credentials on the command line or in receipt files.

Only `yampdf/yampdf` version endpoints can be called. Actions run sequentially,
with fresh bounded Composer p2 identity checks before each request and confirmed
absence afterward. Already absent versions are skipped. A 404 is successful only
when fresh metadata confirms absence; stale metadata, changed sources, rejected
authentication or unconfirmed removal stops further actions. Sanitized output
retains completed actions for a later idempotent retry. The full package API can
be cached for twelve hours. Its historical inventory supplies the committed
reservations; it never gates admission of the new alias or confirmation of
deletion. Fresh expanded p2 metadata and the actual public Composer lock are
authoritative for the installed version and source/dist identity.

Packagist soft-deletes tagged numeric versions (including alpha/beta) reversibly,
while their identities
remain immutable. Development-version deletion is permanent and is excluded.
See the [official authentication and version deletion API](https://packagist.org/apidoc).
After authorized cleanup, verify unqualified Composer installation and default
HTML again in a separate clean public consumer. The helper does not claim that
final default verification, delete Git tags, or delete the package.


Current PHP publication observation uses anonymous Composer p2 metadata from
`https://repo.packagist.org/p2/yampdf/yampdf.json`, including Composer's minified
field inheritance. The full Packagist package API remains historical inventory;
its cached listings cannot override current Composer source/dist identity or
remove immutable reservations. P2 receipts retain their own endpoint and body
digest rather than being labelled as full-API evidence.

After Git release recording, run
`bun tools/scripts/release/engine/record-packagist.script.ts --live --tag=<project-tag> --consumer-proof=<public-default-receipt> --record`
in an owned DelendAI unit. The optional consumer receipt must prove an actual
ordinary unqualified public Composer install and cold/default plus offline/warm
render against the exact tagged worker and browser pin. This records local
evidence only; it sends no registry writes or credentials. Existing exact-version
PHP cleanup proofs remain separate and continue to require an exact constraint.


Use the tracked ordinary-public consumer producer for new evidence:

```text
bun tools/scripts/package/public-consumer-proof.script.ts npm <version> <certified-component-commit> --output=<absolute-new-checkpoint.json>
bun tools/scripts/package/public-consumer-proof.script.ts php <version> <certified-component-commit> --exact --output=<absolute-new-checkpoint.json> --live
```

The measured runner currently supports Linux x64 glibc through the toolbox.
The first command only plans. Add `--live` to permit an ordinary public install
and cold worker/browser activation inside the existing toolbox. npm always
installs the default public package. PHP `--exact` verifies a corrected alias
before retiring historical wrong versions; omit it afterward to verify the
ordinary unqualified Composer default. Every run requires a new output file
below this checkout's `.cache/yampdf/checkpoints/`; existing evidence is never
overwritten. No host credentials, dependency caches or runtime overrides enter
the private consumer. Warm rendering uses a separate container with no network.

New successful receipts use `public-installed-default-render-v1`, identify the
producer source digest and timestamps, and require qpdf, physical A5 geometry,
text, exact worker/browser digests and complete cleanup. The canonical receipt
validator and Packagist recorder accept this protocol and preserve its identity.
Existing unversioned checkpoint receipts remain supported as
`public-consumer-checkpoint-v1`; their files and historical producer stay frozen.
A failed receipt cannot authorize publication or version retirement.


### Certified crates.io publication

The owner-authorized workflow `publish-crates.yml` uses `publish-crates` on main. Dispatch the exact certified core component tag and historical promotion PR. Use bootstrap mode once with the scoped `CARGO_REGISTRY_TOKEN` environment secret; after publication configure crates.io Trusted Publishing for CartagoGit/yampdf, workflow publish-crates.yml, environment publish-crates, and remove the bootstrap token. Subsequent dispatches use oidc mode. The official Cargo Registry Web API sends the exact verified archive rather than repackaging it. An anonymous sparse-index and archive digest check prevents conflicting overwrites. Public registry installation and cold/warm rendering in clean containers provide a separate proof before recording distribution. See https://doc.rust-lang.org/cargo/reference/registry-web-api.html and https://forge.rust-lang.org/infra/docs/trusted-publishing.html.

### Maven Central deployment status after an unsuccessful run

The certified main workflow supports a status-only `diagnose` mode when a publisher run fails after Central accepts an upload. It checks the original GitHub run, attempt, main commit, component tag, promotion, candidate and proof artifacts, and the submitted or failed journal before accessing Central credentials. The status-only request records the observed state and, for failed validation, sanitized errors in a short-lived `maven-diagnostic-<run>-<attempt>` artifact. Keep the original artifacts available and use a separate diagnostic dispatch before rerunning the publisher.

Use the failed publisher run's exact values with `gh workflow run publish-maven.yml --ref main -f mode=diagnose -f tag=java/v<version> -f promotion=<PR> -f diagnostic_run=<run> -f diagnostic_attempt=<attempt> -f diagnostic_head=<commit> -f diagnostic_deployment=<deployment-id>`. A pending state means the existing deployment is still awaiting a result. A published state identifies the accepted coordinate and still requires the ordinary public archive and installed-consumer checks. Use validation errors to identify the cause of a terminal failure.

## RubyGems candidate rehearsal

The Ruby gem is staged for its first release. Its compatibility floor is MRI 3.1 on Linux x64 glibc. The qualification also exercises current MRI 4.1 on the same platform. The candidate uses one gem for Ruby and Rails applications and resolves the matching native worker on demand.

From a clean checkout, build the opt-in target of the existing toolbox and provision the project-pinned browser. Put the certified worker manifest and its Linux x64 glibc executable together in a local directory.

```sh
bun run toolbox build --target=ruby-qualification
bun run fetch-engine
bun tools/scripts/package/ruby-registry-candidate.script.ts --plan
bun tools/scripts/package/ruby-registry-candidate.script.ts \
  --prepare --workers=/path/to/verified-worker-assets --browser=/path/to/chrome-headless-shell
```

The command returns the local gem, its SHA-256 and a CycloneDX inventory that binds it to the external worker used for the rehearsal. Ruby takes its component version from the Release Engine ledger and uses its own `ruby/vVERSION` tag. The prepared gem projects that version into RubyGems syntax and retains the exact source revision and admitted worker. A local staged candidate has no public package receipt. GitHub Actions also offers **RubyGems candidate rehearsal** to build the unpublished artifact with read-only repository permissions. The rehearsal runs the same gem through RubyGems and Bundler in disconnected containers. It keeps Ruby outside the default toolbox and active registry release matrix.

For a certified rehearsal, supply both `component_tag` and `promotion` to the read-only workflow. For example, `gh workflow run publish-rubygems.yml --ref develop -f worker_tag=v0.45.0 -f component_tag=ruby/v0.1.0 -f promotion=90` selects the exact component source from promotion 90 and retains its provenance with the gem, inventory, and isolated consumer proof. The read-only hosted verifier binds these files to the successful canonical workflow attempt and repeats the private admission checks.

```sh
bun tools/scripts/package/ruby-hosted-admission.script.ts \
  --tag=ruby/v0.1.0 --promotion=90 --run=52211344714 --attempt=1
```

A successful verification documents a qualified candidate. Public installation requires its separately authorized registry workflow and consumer proof. Add `--observe-public` to compare the exact gem with RubyGems metadata and downloaded bytes anonymously. An unavailable or partially indexed archive leaves publication unconfirmed.

The installed Ruby proof uses the same toolbox and requires the exact source
SHA, expected gem digest and version from the verified release candidate or
publication evidence. Pass `--candidate` for the private gem.
Without it, the tool uses the ordinary RubyGems source to fetch the exact gem,
verifies the fetched bytes, and then installs them in an isolated gem home.
Neither mode writes to the registry. A private result cannot record a public
installation.

```sh
bun tools/scripts/package/ruby-default-proof.script.ts --version="$GEM_VERSION" \
  --commit="$COMPONENT_COMMIT" --sha256="$GEM_SHA256" \
  --output="$CHECKPOINT_JSON" --candidate="$QUALIFIED_GEM"
```

The proof records cold managed provisioning, disconnected warm reuse, the Ruby
runtime versions, and independent page count, geometry and text verification. The
read-only GitHub rehearsal runs this proof before retaining its gem artifact.

The protected publisher requires a certified main revision with the exact
owner-authorized Ruby scope in the publisher catalog. The scope binds
the component tag, original promotion, worker tag and approved gem SHA-256.
Ordinary workflow dispatches continue to produce read-only rehearsal evidence. An authorized publication
uses the exact qualified gem and SBOM from the same run in the
`publish-rubygems` environment.

For the first authorized upload, use a pending **GitHub Actions** trusted
publisher for gem `yampdf`, repository `CartagoGit/yampdf`, workflow
`publish-rubygems.yml`, and environment `publish-rubygems`. Set the
`YAMPDF_RUBYGEMS_OWNER_ID` variable in that GitHub environment to the immutable
account ID shown on RubyGems, and verify that the pending publisher is still
active. The first dispatch uses `publish=true` and `bootstrap=true` with the
exact component tag, worker tag, and promotion from the authorized catalog
scope. After the first successful upload, RubyGems converts the pending
publisher into a trusted publisher for the gem. Later uploads use that trusted publisher with the certified update scope.
For an approved update, the certified catalog must contain an entry under
`publishers.ruby.updates` keyed by the exact Ruby component tag. Each entry
binds `componentTag`, `promotion`, `workerTag` and `gemSha256`. The update
dispatch uses `bootstrap=false`. Ordinary `release finish` only dispatches a
new Ruby version on its first exact catalog authorization. The gem embeds
its source revision, so its digest usually becomes available after promotion.
Qualify the exact tag first and certify the catalog entry in a later release.
For this case the still-current Ruby version must match the ledger and its
original annotated tag. The entry must be absent from the previous release
catalog. The workflow receives `expected_main` for the newly certified
workflow, `expected_component` for the original package source, and
`expected_gem_sha256` for the exact archive.

The engine checks publication history across main revisions. Any previous
publication attempt for the version or incomplete history blocks automatic
retries. A clearly identified rehearsal alone does not block publication.
For older runs with ambiguous titles the engine requires Git evidence that
the run predates the package source or its certified catalog lacked a grant
for this gem. For a separately authorized manual recovery, use the
original tag, promotion and worker, `publish=true`, `bootstrap=false` and omit
the three automatic expectations. The public recorder verifies the original
candidate and successful publishing attempt, attestation and public consumer
before advancing the current Ruby receipt and preserving earlier receipts.
Use the canonical component tag and original package promotion when recording.
See the [RubyGems first upload guide](https://guides.rubygems.org/trusted-publishing/pushing-a-new-gem/).
