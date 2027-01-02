# YamPdf versioning and releases

How YamPdf versions itself, and how a release is decided. The rule that
matters: **no human types a version, and no AI guesses one.** The Release
Engine computes every version from the code itself, and the owner only
approves the resulting plan.

## 1. Components and their own version lines

Each YamPdf component has its own SemVer line and changelog. The
[component registry](../releases/components.json) records every component,
source path, package registry, Git tag prefix and dependency. The
[release policy](../releases/policy.json) defines the rules, and the
[release ledger](../releases/state.json) records the versions already released.

Preview has its own component entry, tag and GitHub Release, linked to the
corresponding project release. Components with a null package registry use
Git release metadata and the distribution channels the component declares.

The local script runner lives in `apps/runner/` and depends on the TypeScript
SDK. Run `bun run yampdf -- render <script> <output.pdf>` from the checkout.
The script must be trusted because it runs with the current user's
permissions. The runner inspects the document before saving and refuses
to overwrite an existing destination.

Adding a language means: one registry entry + one analyzer rule. The engine
logic does not change.

## 2. What decides a version

The engine compares the **last release** (the recorded revision, or the last
git tag) with the target commit and computes fingerprints:

| Fingerprint | What it covers |
|---|---|
| implementation | the files the component ships (tests, docs and CI excluded) |
| publicApi | the normalized public API surface (symbols + signatures) |
| contract | the neutral contract + the worker protocol |
| dependencies | the production dependency set |
| package | the packaged artifact content |

From those it applies the ordered rules of `releases/policy.json`:

| Detected change | Bump |
|---|---|
| nothing distributed changed | `none` |
| the contract / worker protocol changed | breaking |
| a published symbol was removed | breaking |
| a published symbol's signature changed | breaking |
| a published symbol was deprecated (still works) | minor |
| a new published symbol was added | minor |
| only the implementation changed | patch |

Notes:

- **The public API is compared as text, normalized.** A pure reformat (extra
  spaces, a new comment, a different line break) is never an API change.
- **Accumulated bumps take the maximum, never the sum.** Three patches and a
  feature are one minor.
- **While a component is pre-1.0, a breaking change is published as the next
  minor** (0.x semantics), and it is recorded as breaking.
- **The first production release aligns the project and every component
  with a Git release tag prefix at 1.0.0.** Component versions are calculated
  individually for the other releases. The [release policy](../releases/policy.json)
  and its [planner](../tools/scripts/release/engine/planner.service.ts) define
  the transition. Registry publication follows each component's configured
  [distribution policy and authorization](distribution.md).

## 3. Propagation through the dependency graph

The core is the shared dependency. When the core changes:

- every binding that adopts it is published too, at least as a `patch`;
- a binding whose own public API did not change stays at `patch`, even when
  the core jumped a major;
- a binding that exposes the new capability goes to `minor`;
- a change exclusive to one language publishes **only** that language.

The engine blocks any plan where a component would ship against a dependency
version that is not being published in the same plan.

## 4. The commands

```bash
bun run release:plan              # compute the plan (deterministic)
bun tools/scripts/release/engine/prepare.script.ts      # write the computed versions
bun tools/scripts/release/engine/changelog.script.ts    # render the changelog entries
```

- `plan` prints what would change, why (the rule that fired), the validations
  each component needs and the publication order. It never asks anything.
- `prepare` writes the computed versions into the manifests and the ledger.
  It is mechanical and idempotent.
- `changelog` renders the per-component entries from the same plan.

Everything the engine does is reproducible: the same revisions always yield
the same plan.

### Qualifying the first alpha

The release ledger can pin the annotated pre-alpha project tag and its exact
commit as `alphaQualificationTarget`. While that release is being qualified,
the planner blocks a superseding pre-alpha release. Normal work and verified
receipts continue to land on `develop`. Once the public distribution gate accepts
the pinned release, prepare the first alpha through the usual promotion.

A package proof remains usable when its registry, package version, component
tag, source commit, verified artifact bytes and applicable documentation match.
A new project commit alone has no effect on that package identity. The alpha
gate still requires the complete matrix for the pinned release and checks the
candidate's current public documentation.

If the pinned release carries a recorded deferred Composer version, prepare
the next PHP version in an isolated checkout with
`bun tools/scripts/release/engine/prepare.script.ts --repair-alpha-qualification`.
The draft leaves the pin in place. The normal promotion plan accepts the
replacement only after exact installed default-render qualification. Finish
the repair with its numeric Composer alias enabled. Recording that certified
release advances the pin to its exact tag and commit, and ordinary pre-alpha
promotions are blocked again while public evidence accumulates.

## 4.1 What each component needs, and what you are running

`releases/compatibility.json` is GENERATED (never hand-edited) and states, for
every component: its version, the core version it was certified against, the
core range it requires and the contract / worker-protocol / ABI versions it
understands. The gate fails when it drifts from the repository.

Every binding also declares the core range it requires in its own manifest —
the file the user installs carries the requirement with it:

| Ecosystem | Where the requirement lives |
|---|---|
| npm | `package.json` → `"yampdfCore"` |
| PyPI | `pyproject.toml` → `[tool.yampdf] core` |
| Packagist | `composer.json` → `extra["yampdf-core"]` |

And every binding can report what it is running, offline and without side
effects:

```ts
import { version } from 'yampdf';
version();
// { binding: 'ts', bindingVersion: '0.2.1', coreVersion: '0.1.1',
//   coreVersionRange: '>=0.1.0 <0.2.0', contractVersion: 0,
//   workerProtocolVersion: 0, abiVersion: 0, platform: 'linux-x64' }
```

```python
import yampdf
yampdf.version()   # the same facts, as a dict
```

```php
use function YamPdf\version;
version();          // the same facts, as an array
```

The values come from generated constant files the Release Engine writes, so
they can never disagree with the ledger.

## 4.2 Each component's own changelog and tag

Every publishable component keeps its own changelog, written by the engine
from the plan's own classification — the public symbols added, changed,
deprecated or removed, and the core version a binding now adopts:

| Component | Changelog | Tag |
|---|---|---|
| core | `product/yampdf/core/CHANGELOG.md` | `core/v0.1.1` |
| ts | `product/yampdf/bindings/ts/CHANGELOG.md` | `ts/v0.2.1` |
| python | `product/yampdf/bindings/python/CHANGELOG.md` | `python/v0.2.1` |
| php | `product/yampdf/bindings/php/CHANGELOG.md` | `php/v0.1.1` |

The gate fails when a component's changelog is missing or does not document
the version the ledger records.

The per-component tags point at the same main merge commit as the project
tag and are created in dependency order. The tag script refuses to tag a
revision that is not on `main` (PROJECT-POLICY §2.4) and never tags a
version the ledger does not record — a tag always means exactly what the
ledger says.

## 5. What the owner does

Release Engine computes the versions and the protected promotion gates determine
whether a release can ship. The npm path automatically publishes certified SDK
versions after the one-time package bootstrap and Trusted Publisher setup.
Other registry uploads still require separate owner authorization. Follow the
[distribution guide](distribution.md#npm) for the npm setup.

To preview the release assets for a downloaded registry candidate, run
`bun run distribution -- COMPONENT VERSION MERGED_PR --candidate DIRECTORY --commit RELEASE_SHA`.
Use the full commit from the component release tag and the promotion PR that
produced the candidate. The command checks the provenance, consumer receipt
and archive bytes, then prints the asset names, sizes, digests and checksum
contents. For npm candidates, fetch the project release tag before running the
offline check so it can resolve the worker manifest's release identity.
The plan stays pending until an authorized
publisher verifies the exact bytes distributed by its registry.

### Fixed promotion design (not active)

The current release rule remains authoritative: promotion is a validated PR
from `develop` to `main`, and release tags point only at the validated main
merge. Existing release and package recorders require the exact merged
`develop` candidate, the same source tree at the main merge, successful PR
checks, and the original successful candidate certification. This section
records a design for avoiding moving-head replacement; it does not change the
workflow, branch protections, release policy, or publication permissions.

The December 29 rehearsal confirmed the failure mode and the fixture behavior.
Read-only `gh run view` showed cancelled `pr` workflow push runs on `develop`:
52484621968 at `4a21d8b43d241e9f2cb00c5867249f9ab09d60c6`, 52484716578 at
`2af335172b49f7ca1f202814e3747e960f3ee073`, and 52484902852 at
`7b61e0f1a722dcd4f25527366535063c3fad05ee`. A disposable local Git fixture
recorded that a fixed candidate ref stayed on its candidate while `develop`
moved; its merge parents matched the recorded base and candidate, the merge
tree equaled the candidate tree, and the temporary branch and scratch area
were removed. The fixture is at
`.cache/yampdf/checkpoints/release-0.58.0/fixed-promotion-rehearsal.json`;
it is rehearsal evidence, not a hosted promotion. DelendAI's existing
`shared-checkout-merge` work publication lands work on `develop`; no existing
DelendAI release-candidate promotion mechanism was found to reuse.

A future migration can use one fixed candidate ref per promotion, only after
separate review of workflow, Release Engine, branch-protection, and policy
changes. Its evidence record should bind these full identities before a PR is
opened: promotion identifier; candidate commit and tree; the successful
`develop` push certification run ID and attempt for that exact candidate;
the recorded `main` predecessor; the deterministic release plan and exact
component scope; and the planned artifact identities and digests. Preserve
the successful `develop`-push certification as the source certification.
Creating a candidate ref must not claim that a different run, a branch name,
or a later descendant certified that commit. The candidate ref must remain at
the recorded commit; any observed change invalidates the promotion.

The candidate must descend from the recorded `main` predecessor. At PR
creation and again immediately before merge, require that `main` is still at
that predecessor, the candidate ref still resolves to its recorded full SHA,
and only one open promotion uses that predecessor. A changed `main`, changed
candidate, missing or cancelled check, or duplicate open promotion stops the
attempt; do not rebase or move the candidate in place. Start a newly
identified promotion from a newly certified candidate instead. Require the
existing candidate certification plus all normal protected PR checks for the
exact merge result. The accepted merge must have the recorded predecessor as
its first parent, the exact candidate as its second parent, and a tree
identical to the candidate tree. Keep review, required status checks, and
merge protection at least as strict as today. If existing rules do not
protect the candidate ref equivalently, do not activate this design until a
separately approved ruleset change covers it; never bypass or weaken main
protection.

After the protected merge, tag only the exact main merge commit. Each
authorized registry workflow must keep the original promotion number and
candidate SHA, exact component scope, immutable archive digests, and its
certified run ID and attempt in the receipt. A cancelled, retried, or
replacement job must not silently switch source SHA or reuse a receipt for a
different archive. No direct registry write is part of candidate rehearsal.

Before migration, validate archived evidence for existing releases with the
current legacy rules: exact successful `develop` push run and candidate SHA;
merged `develop` to `main` PR with matching head and merge commit; identical
candidate and merge trees; exact main tag target; and any recorded registry
archive digest, receipt, run, and attempt. Missing, cancelled, conflicting,
or unverifiable historical fields fail closed and remain reported as such;
do not manufacture new proof for an old release. Keep an explicit legacy
evidence reader for already-issued receipts while introducing a separately
versioned fixed-promotion record. Do not reinterpret older evidence as the
new protocol.

On successful completion, first preserve the merged promotion record and
verified artifact receipts, then delete only that promotion's temporary
remote ref, local ref, and control worktree. On safe abort, require a closed,
unmerged PR, no tags, no publication, and completed or cancelled checks before
the same scoped cleanup. Keep the archived evidence. A failed cleanup leaves
the promotion visibly open for repair; never delete another promotion's refs,
release tags, or evidence. The current direct `develop` PR remains the
supported path until an independently reviewed migration changes the policy
and all consumers together.

The read-only evidence rehearsal in
`tools/scripts/release/engine/fixed-promotion-evidence.service.ts` checks the
pin against supplied ref observations before PR creation and before merging.
It checks the PR and binds separate artifacts to the run and attempt for the
original develop push and the PR test merge. The PR workflow run identifies
the head commit, while its certification artifact identifies the test merge. The protected merge can have a different commit ID, but must
have the same ordered parents and tree as the tested merge. Run the fixture
with `bun test tools/scripts/release/engine/tests/fixed-promotion-evidence.spec.ts`.
This function does not acquire authenticated observations, lock refs or
authorize a live merge. The existing direct promotion remains in effect.

### Numeric release identities

Use the ordinary plan, prepare and open commands for every lifecycle stage.
The first alpha and beta each advance the project minor version. The first
production release aligns tagged components at 1.0.0. The policy at the
tagged commit identifies the phase. The project tag remains numeric, for
example `v0.60.0`. The first release in a phase names it in the title,
recaps the previous phase and links to the next roadmap. Historical
suffixed versions remain readable. Live promotions reject suffixes.

### Enter alpha

Before changing the lifecycle from pre-alpha to alpha, qualify each required
SDK through its public distribution channel. Verify the exact installed
package, one real PDF operation in isolation, the published documentation and
the links back to the SDK source. A private candidate cannot satisfy a public
consumer requirement.

Use the [public distribution matrix](distribution.md) for the preceding
certified release. Check a fresh, complete report against the exact release and
its committed registry receipts with `bun tools/scripts/package/public-distribution-matrix.script.ts --verify-run=CHECKPOINT_JSON`.
The replay checks consistency with the reported timestamps and committed
receipts. Alpha admission requires fresh public installs and native attestation
verification from `--live`, along with the exact
documentation evidence in `alphaDistributionEvidence` in the release ledger.
Inspect the tagged packages' public documentation separately with
`bun tools/scripts/release/engine/record-alpha-distribution.script.ts --tag=vPROJECT_VERSION --inspect-documentation`.
This reads only public endpoints and validates documentation against the exact
archive or publication metadata. It reports absent releases and links without
running an install.

From an owned DelendAI worktree, use
`bun tools/scripts/release/engine/record-alpha-distribution.script.ts --tag=vPROJECT_VERSION --live --output=ABS_NEW_MATRIX_FILE --python-candidate=DIR --java-candidate=DIR --record`
to qualify the exact public documentation and consumer matrix, then record the
receipt. The live command checks registry documentation before installing any
SDK, retains those observations for the same ledger commit, and checks native
documentation against the freshly verified native archive. A documentation
preflight failure leaves the requested matrix output path free for a retry.
The path must be new and inside the worktree's ignored checkpoint directory.
With `--live` alone the same checks produce evidence for review. A missing registry
receipt, changed source documentation, or failed public link blocks recording.
Use the normal DelendAI delivery and independent review for the ledger change.

### Enter beta

While the project lifecycle is still alpha, run the same live distribution
command against the latest recorded alpha tag. The resulting
`betaDistributionEvidence` binds that exact alpha release, its required registry
channels and the documentation shipped by the beta candidate. An alpha admission receipt describes a different
transition and cannot satisfy this check. Release promotion and tagging both
require the beta distribution receipt. The
[alpha-to-beta roadmap](planning/ROADMAP.md#alpha-to-beta) also requires contract
and platform verification, measured budgets, defect closure and independent
review.

### Enter production

Before the first production release, use the same live command with the latest
recorded beta tag. It verifies the public installs and documentation of all
required channels and records `productionDistributionEvidence` independently
of the original alpha receipt. A changed registry channel or candidate SDK
README requires evidence from a beta that includes that change.

Both promotion and tag creation check the evidence against the exact Git
commit. The check is also available on its own.

```bash
bun tools/scripts/release/engine/alpha-distribution-check.script.ts EXACT_COMMIT
```

## 6. Protection against hand-edited versions

`bun run validate` fails when a manifest version differs from the ledger,
when a version is not plain SemVer, when a dependency is unknown, or when a
publishable component is missing from the ledger. The engine's own test
suite (`bun test tools/scripts/release/engine/tests/`) proves the rules are
applied consistently.

## 7. Record a public npm release

After the protected npm workflow publishes the SDK, run the recorder in the
owned release worktree that already contains the Git release ledger entry.
Pass the project tag, TypeScript tag, GitHub Actions run ID and attempt. The
first verified receipt was recorded with this command.

```sh
bun tools/scripts/release/engine/record-npm.script.ts v0.21.1 ts/v0.11.4 49195075915 1
```

The recorder uses read-only `gh` requests to verify the successful trusted
publish step on the annotated tags' main commit. It downloads the candidate
ZIP from that attempt, validates the ZIP digest and the consumer receipt, then
compares the public version metadata, SHA-512 SRI and streamed tarball bytes.
It checks the publication channel and `latest` independently. If the canonical
tarball request returns a cached 404, it retries the same registry path with a
fresh query value and still requires the certified bytes.

The command writes `published.ts`, `components.ts.publishedVersion` and
`publicationReceipts.ts` in `releases/state.json` after all checks pass. An
unchanged receipt leaves the ledger byte-identical. A concurrent write attempt,
failed check or stale observation leaves the previous receipt in place. If the
recorder was interrupted during a write, check the process ID in
`.cache/yampdf/locks/record-npm.lock`. Remove that lock only after confirming
that no recorder is active in the worktree. Docs uses the
existing publication fields in the English and Spanish distribution pages.
