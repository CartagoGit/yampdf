# Additional distribution channels

This guide covers setup that an owner may need for proposed secondary channels. It does not announce a public package, grant publication permission, or replace the exact release and consumer evidence required for a channel. Check the [distribution catalog](../releases/distribution.json), [component catalog](../releases/components.json), and [release ledger](../releases/state.json) for current identities and evidence before acting.

## JSR for the TypeScript SDK

The proposed JSR identity is `@cartagogit/yampdf`. The scope and package are not verified as available or created. JSR uses owner-managed scopes, and GitHub Actions publishing requires linking the package to its GitHub repository. The JSR owner must create or confirm the scope, create the package, and link it to `CartagoGit/yampdf` in package settings. Follow the [JSR scope guide](https://jsr.io/docs/scopes) and [publishing guide](https://jsr.io/docs/publishing-packages).

The planned publisher uses GitHub Actions OIDC. JSR requires the workflow to run from the linked repository. Keep the scope's default restriction that the workflow trigger is a scope member unless the owner explicitly approves a different policy. A package link or local candidate does not authorize an upload. JSR publication and ordinary public consumer qualification remain blocked until separately authorized and evidenced.

JSR is an ESM channel derived from the existing TypeScript component release. It does not create another SDK or component version. The current SDK's runtime and process boundaries need their own qualification before making Deno or other runtime support claims.

## conda-forge for Python

The proposed conda recipe depends on an exact Python release that is already public on PyPI and has a verified ordinary consumer receipt. Reuse that release's source archive, digest, license, notices, and worker identity. Keep the conda recipe build number separate from the Python component version.

New packages enter conda-forge through a reviewed pull request to [staged-recipes](https://conda-forge.org/docs/maintainer/understanding_conda_forge/staged_recipes/). Read the [package contribution guide](https://conda-forge.org/docs/maintainer/adding_pkgs/) and its checklist, fork the repository, prepare the recipe in a new branch, pass its checks, and respond to review. After an accepted merge, conda-forge creates a feedstock for future maintenance. Contributing the recipe makes the contributor a package maintainer, so plan for ongoing updates and issue handling.

Do not open a staged-recipes or feedstock pull request as a rehearsal. Community build pipelines can publish from feedstock changes, and some update PR workflows can upload before merge. External submissions require separate owner authorization. A local recipe or environment test is not proof of public conda-forge availability.

The Python SDK currently provisions its native worker at runtime. Confirm that this behavior meets conda-forge policy and the reviewed recipe requirements before proposing the package. A recipe cannot claim offline cold rendering or broader platform support without corresponding consumer evidence.

## PHP framework integrations

Symfony and Laravel integration is planned as optional metadata and wiring around the existing `yampdf/yampdf` Composer package. It must not add another SDK or make either framework a dependency for ordinary Composer users.

For Symfony, a proposed Flex recipe would register the optional bundle and provide a small application configuration suggestion. The [Symfony Flex guide](https://symfony.com/doc/current/setup.html) describes recipes and their role in package setup. New community recipes belong in [recipes-contrib](https://github.com/symfony/recipes-contrib/blob/main/README.rst), where pull requests receive community review. Do not submit a recipe until the PHP integration and exact compatible version range have been qualified and the owner authorizes the external submission. Users without an accepted recipe must retain documented manual setup.

For Laravel, package discovery can load an explicitly declared service provider from the package's Composer `extra.laravel.providers` metadata. See Laravel's [package discovery documentation](https://laravel.com/docs/13.x/packages#package-discovery). Keep discovery opt-out behavior and avoid starting the worker or browser during application boot. Framework compatibility and real PDF operation evidence must be recorded before advertising the integration.

## GitHub Packages

GitHub Packages is a deferred enterprise option. The TypeScript SDK uses npm by default. GitHub's npm registry documentation says consumers need authentication to install public packages from the registry. See [working with the GitHub npm registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-npm-registry). Do not change the existing npm identity or tell public users to configure a token for routine installation. Revisit this option only for an approved enterprise use case with an authenticated consumer plan.

## Read-only channel plan

Run the following command from the repository root.

```text
bun tools/scripts/package/distribution-channels.script.ts [--json] [--component ts|python|php]
```

The command shows catalog-backed setup steps, channel status, and blockers without creating accounts, reading credentials, authenticating, submitting external changes, or publishing packages. A displayed candidate channel is not evidence that the channel is public or authorized.

The component release supplies the target version. A channel can only be verified when its owner setup and authorization are complete, the public observation is at most 48 hours old, and the archive, source commit, inventory and installed PDF proof agree. An explicit absence differs from missing or stale evidence. A descriptor never changes the default install instructions.

The download catalog keeps package, version and native asset counts separate. Secondary channels have no independent counter yet. A missing measurement has no numeric value. Existing npm, [Packagist](https://packagist.org/apidoc), RubyGems and GitHub observations retain their own windows and provenance.
