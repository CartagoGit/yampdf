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
| TypeScript and JavaScript | `--prepare-npm` | SDK and platform worker `.tgz` files | Plain Node installs the exact SDK and matching worker |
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

The terminal route uses the same candidate workflow. For an existing `ts/v0.11.1` tag promoted in PR `45`, preview the exact inputs offline, then explicitly dispatch staging. Replace the tag and PR number with the released component's actual values.

```bash
bun run distribution -- plan --component=ts --tag=ts/v0.11.1 --promotion=45
bun run distribution -- stage --component=ts --tag=ts/v0.11.1 --promotion=45
```

The `stage` action uses your `gh` login for the repository named by Git `origin`. It runs the read-only **Registry candidate** workflow on the default branch. The workflow verifies the tag, promotion and archive. Use `bun run distribution -- --help` for the supported components. A publish action will be documented after its separately authorized workflow exists.

Download the staged archive from the successful run before its 30-day expiration. It contains the promotion provenance, the platform receipt, the certified package files and `SHA256SUMS`. Run `sha256sum --check SHA256SUMS` from the extracted directory before reviewing or submitting the artifacts. Keep the provenance and receipt with the exact archives.

## What the repository owner needs to configure

For approval, share the target registry, the public package or namespace name, your public account or organization handle, the component tag and promotion PR, and the intended channel. For PHP, include the URL of the approved public Composer export repository. For Maven, include the verified namespace and the public signing key fingerprint. Share whether each setup step succeeded. Keep passwords, tokens, private keys, recovery codes and OTP values in the registry or your configured secret store.

The existing **Registry candidate** workflow needs no registry credentials. It verifies and stages artifacts. Signing a Maven rehearsal bundle with its disposable key does not make that bundle suitable for Maven Central. Live registry publishing and mirroring to GitHub Releases require separate approval and an enabled workflow. No production publishing workflow is active in the repository today. Complete account and namespace setup before a release, then configure each trusted publisher once its exact workflow filename and environment are available.

### GitHub environment settings

1. Open **CartagoGit/yampdf → Settings → Environments → New environment**. Use the environment name specified by the approved publishing workflow. Create separate environments for each destination that can write and for any opt-in GitHub Release mirror.
2. In **Deployment protection rules**, select **Required reviewers** and add the owner or approved counterpart. Use **Prevent self-review** only after a second eligible reviewer is available. Under **Deployment branches and tags**, select **Selected branches and tags** and add the exact branch or tag patterns implemented in the workflow. Apply the smallest supported scope.
3. For an OIDC destination, use the repository owner `CartagoGit`, repository `yampdf`, workflow filename and environment name exactly as declared by the job. The registry delegates a short-lived credential to that job. The job needs `id-token: write` for OIDC. You do not need a long-lived secret for that destination.
4. If the registry requires an uploaded secret, open the relevant **Environment → Environment secrets → Add secret**. Set **Name** to the variable consumed by the approved workflow, paste the secret into **Value**, and select **Add secret**. Store public values such as a username in **Environment variables** if the workflow supports them. Let the operator know the secret name is configured. For approved terminal publishing, credentials can be supplied through your private `{{shellEnvs}}`. Keep credential files, commands that print credentials and credential-bearing logs outside Git and public artifacts. [GitHub environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) · [Environment secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)

### Planned GitHub Actions names and inputs

The proposed publisher is `registry-publish.yml`. Create trusted publisher policies and add secrets only after the actual workflow and its environments have landed. The following names define the proposed setup. Public account names and repository URLs can be shared for configuration review.

| Destination | Proposed GitHub environment | Credentials and inputs |
| --- | --- | --- |
| npm | `publish-npm` | GitHub OIDC scoped to staging. npm maintainer with 2FA approves each staged package. No long-lived npm token for the workflow. |
| PyPI | `publish-pypi` | GitHub OIDC. Project name `yampdf`, with an independent registration for TestPyPI if used. Manual `TWINE_PASSWORD` belongs in `{{shellEnvs}}` only when that route is explicitly approved. |
| Packagist | `publish-packagist` | Approved public Composer export repository URL. The manual Packagist route does not need a token. Any future export automation needs separately scoped access to that repository. |
| Maven Central | `publish-maven` | Verified namespace `io.yampdf` and the public signing key fingerprint. Proposed `CENTRAL_USERNAME` and `CENTRAL_PASSWORD` environment secrets apply only if the approved workflow uses the Portal API. The browser route needs neither secret in GitHub. |
| crates.io | `publish-crates` | First approved terminal publish uses `CARGO_REGISTRY_TOKEN` in `{{shellEnvs}}`. Later GitHub OIDC uses the crate's trusted publisher. |
| NuGet | `publish-nuget` | GitHub OIDC and public nuget.org username for the approved package owner. `NuGet/login` exchanges the identity for a short-lived push key. |
| Go modules | Git release route | Certified nested Git tag. No separate environment or registry credential. |
| GitHub Release copies | `mirror-release-assets` | Separate owner approval and narrowly scoped GitHub `contents: write` for that job. No registry secrets. |

For live publication we plan `bun run distribution -- publish --component=ID --tag=TAG --promotion=PR --candidate-run=RUN --execute`. This action is not available yet. `RUN` is the successful verified **Registry candidate** Actions run, not the release PR or its checks. The command should verify that artifact's provenance and use the protected workflow instead of reading registry secrets into the local CLI. The implemented `plan` and `stage` actions above remain available for preparation.

### npm

1. Sign in at npmjs.com. Open your avatar menu and **Account Settings** to configure **Two-Factor Authentication**. Under **Packages**, confirm access to `yampdf` and the platform packages declared in the [SDK manifest](../product/yampdf/bindings/ts/package.json). Bootstrap only the exact names approved for the release.
2. For the first authorized alpha, sign in through `npm login`. Stage each verified worker tarball with `npm stage publish ./PACKAGE.tgz --tag alpha`, then stage the SDK that declares those worker versions. On your npm account, open **Staged Packages**, select the versions, review the name, version and dist-tag for each, and choose **Approve** or **Approve packages**. Complete the 2FA challenge. For a new name, staging creates a public placeholder on npm, so wait for approval before running the first stage command.
3. For later automations, open **Packages → YOUR_PACKAGE → Settings → Trusted Publisher** and choose **GitHub Actions**. Set **Organization or user** to `CartagoGit`, **Repository** to `yampdf`, **Workflow filename** to the enabled publisher's filename including `.yml`, and **Environment name** to the job's environment. Keep the provider limited to staging. Repeat for each worker package and the SDK. Review and approve staged versions interactively. The first successful use must occur within npm's two-day setup window. Verify a fresh exact `npm install yampdf@VERSION` resolves the matching native worker and generates a PDF. [Staged publishing](https://docs.npmjs.com/staged-publishing/) · [Trusted publishing](https://docs.npmjs.com/trusted-publishers/)

### PyPI

1. Sign in at PyPI and enable 2FA in **Account settings**. For a new `yampdf` project open your account menu, then **Publishing**. For an existing project open **Your projects → yampdf → Manage → Publishing**. Use the TestPyPI account separately for a test upload.
2. Under **Add a new publisher**, select **GitHub**. For a pending publisher enter project name `yampdf`. Enter the owner `CartagoGit`, repository `yampdf`, the publishing workflow filename including `.yml`, and the protected environment exactly as declared by the job. Click **Add**. A pending publisher does not reserve the project name.
3. Use the approved job to publish only the verified wheel and sdist. OIDC publishing requires no PyPI API token. For a separately approved terminal upload, create a project-scoped token under **Account settings → API tokens → Add API token** after the project is available, set `TWINE_USERNAME` to `__token__` and supply the token through private `TWINE_PASSWORD` in `{{shellEnvs}}`. Rehearse with the actual `python3 -m twine check --strict WHEEL SDIST` command before approval. After upload, install the exact PEP 440 version in a fresh environment and run the installed SDK against a worker. [PyPI pending publishers](https://docs.pypi.org/trusted-publishers/creating-a-project-through-oidc/) · [PyPI publishing](https://docs.pypi.org/publishing/publishing-to-pypi/)

### Packagist and Composer

1. Approve a dedicated public source export repository for the PHP binding. The export must include the verified package tree with `composer.json` at its root. Use a Composer-compatible version tag there. The monorepo's component tag points at a different source layout.
2. Sign in at Packagist, preferably via GitHub. From the top navigation choose **Submit**, paste the approved export repository URL, choose **Check**, review `yampdf/yampdf`, then choose **Submit**. Run `composer validate --strict` against the root manifest of the verified export before the first publication.
3. For later versions, use the linked GitHub account to sync the export repository and turn on its Packagist integration. Alternatively, sign in to the package page as a maintainer and choose **Update** after adding the approved tag to the export repository. No Packagist token is required for the manual route. Test an exact `composer require 'yampdf/yampdf:VERSION'` from an empty project and verify the source reference and real worker smoke. [Packagist submission and updates](https://packagist.org/about)

### Maven Central

1. Sign in to **Central Publisher Portal** through GitHub. Open your user menu and select **View Namespaces**. Confirm the `io.yampdf` group ID from the [Java POM](../product/yampdf/bindings/java/pom.xml). If the namespace is absent choose **Add Namespace** and complete the ownership challenge displayed by Central. The approved namespace rather than a guessed vendor name governs the package coordinates.
2. Use an approved OpenPGP signing identity to sign the exact JAR, POM, sources and Javadoc files for Central. Publish the public key for verification, share only its fingerprint, and verify the signed bundle's layout and checksums. The local disposable rehearsal key is excluded from production packaging.
3. For the first manual release open **Publish → Publish Component**. Enter a recognizable deployment name, choose the verified, owner-signed ZIP and upload it. Under **Deployments**, wait for validation. Inspect the result, then select **Publish** on that deployment. For an approved automation later, open the portal user menu, choose **View Account → Generate User Token**, and store the generated username and password as separate secrets in the protected publishing environment. A manual browser upload needs no CI token. Verify exact coordinates from a clean Maven project after Central indexes the deployment. [Register a namespace](https://central.sonatype.org/register/namespace/) · [Upload a bundle](https://central.sonatype.org/publish/publish-portal-upload/) · [Publisher API](https://central.sonatype.org/publish/publish-portal-api/)

### crates.io

1. Sign in via GitHub at crates.io. Open your account menu and **Account Settings**. Under **API Tokens**, create the narrowest expiring token allowed for the approved first publish. Keep it in `{{shellEnvs}}` as `CARGO_REGISTRY_TOKEN` for a terminal session only. Run `cargo publish --dry-run --locked` against the certified crate source before the authorized first live invocation. Cargo packages the source during publication. Record the public crate checksum before treating it as identical to the rehearsed package or attaching a mirror.
2. After the crate exists, open the crate page and its **Settings**. Under **Trusted Publishing**, add the GitHub publisher for owner `CartagoGit`, repository `yampdf`, the enabled workflow filename and its environment. Verify the trusted route before enforcing it or revoking a bootstrap token. Prove a fresh external Cargo consumer resolves the exact public version. [Cargo publish](https://doc.rust-lang.org/cargo/commands/cargo-publish.html) · [Trusted publishing](https://blog.rust-lang.org/2025/07/11/crates-io-development-update-2025-07/)

### Go modules

1. Confirm the module name from [go.mod](../product/yampdf/bindings/go/go.mod). In this public repository, the Release Engine's `product/yampdf/bindings/go/vVERSION` tag is the Go publication event. No separate publisher account or secret is needed for the public proxy. The component release tag is the GitHub Release identity. The nested module tag is the Go index identity and resolves to the same commit.
2. Rehearse through the isolated Go module proxy. After the authorized Git tag exists, use a fresh Go consumer and run `go get github.com/CartagoGit/yampdf/product/yampdf/bindings/go@vVERSION`. Check the resolved version, module checksum and worker smoke. Verification can request the public proxy. There is no separate package payload upload to Go. [Publishing a Go module](https://go.dev/doc/modules/publishing) · [Nested tag mapping](https://go.dev/ref/mod#mapping-versions-to-commits)

### NuGet

1. Sign into nuget.org, then open **username → Trusted Publishing → Add a new trusted publishing policy**. Choose the owner that will own `YamPdf`. Select GitHub and enter repository owner `CartagoGit`, repository `yampdf`, the publisher filename and its environment. Scope the pattern to `YamPdf`. Select the permission to publish a new package only for first use. Enable the version publishing scope for subsequent releases.
2. Use the approved workflow to request a short-lived key with `NuGet/login`; the account value is the nuget.org profile username. Use the exact `.nupkg` verified by the receipt. For an approved manual first publish, sign in at nuget.org, open **Upload**, choose the `.nupkg`, review package and version metadata, then confirm **Submit**. No long-lived key is needed for that browser route. Restore the exact package in a fresh project and verify the worker. [NuGet trusted publishing](https://learn.microsoft.com/en-us/nuget/nuget-org/trusted-publishing) · [Manual upload](https://learn.microsoft.com/en-us/nuget/nuget-org/publish-a-package)

## GitHub Release copies of registry packages

GitHub Releases is a supported place to distribute additional binary assets without committing them to Git. GitHub documents up to 1,000 assets per release and requires each file to be smaller than 2 GiB. GitHub lists no aggregate release size or bandwidth quota for this feature, and its general excessive-use policy can still apply. Keep packages in their registries as the primary install source. Publish one verified copy per component release, with its checksum manifest, if the owner enables mirroring. The project release can link to component releases without repeating their archives. Keep CI artifacts, unapproved builds, dependency caches and rehearsal keys outside public Releases. [GitHub Release limits](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases#storage-and-bandwidth-quotas) · [GitHub excessive-use policy](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies#9-excessive-service-use)

The planned mirror will consume the exact registry-verified public bytes and release identity. When the registry creates or changes the package archive, the mirror must verify the public download and record its digest before attaching it. A retry preserves an existing matching asset and stops on a conflicting digest. GitHub's immutable releases must receive all authorized assets before being published. The current Git-only workflow continues to generate tags and release notes; the separate mirror remains disabled until owner approval and implementation. [GitHub immutable releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository#creating-a-release) · [GitHub CLI asset handling](https://cli.github.com/manual/gh_release_upload)

## Add a distribution target

Add its release identity and path to the component catalog, then declare its archive format and registry in the distribution catalog. Pin the packaging tool in the cumulative toolbox. Add an exact artifact consumer proof before describing a platform as supported. Update the generated distribution surface from the catalog and ledger fields. An unverified package stays in rehearsal until the public install evidence can be recorded.
