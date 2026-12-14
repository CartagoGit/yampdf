# Verified benchmark refresh

The scheduled workflow refreshes the public TypeScript cold memory-merge smoke only. It reads the latest public `yampdf` npm metadata and requires it to match the certified `releases/state.json` receipt. The comparator and its full npm closure come from the SHA-256 and SHA-512 pinned `npm-packages.registry.json`. The Linux worker and manifest are taken from the exact published project GitHub release named by the npm receipt and checked against that release's `SHA256SUMS`. The actual benchmark runner then installs the inputs offline and checks each participant output with independent qpdf geometry, order, and text oracles.

Python 0.11.3 and PHP 0.10.3 currently have no public registry receipts. The refresh therefore does not present their unpublished package candidates as public installed-consumer benchmarks. Existing local render, Python, PHP, and JavaScript evidence remains a scoped S2 proof; it is not silently copied into the hosted dataset. This first automated dataset contains only the hosted measurement the workflow can re-admit from public immutable sources.

Each manifest record binds the exact workload and semantics digests, participant versions and archive hashes, platform, toolbox image ID, Dockerfile digest, and runner-source digest. The manifest contains the SHA-256 and byte count for every retained raw summary, attempt, oracle, and generated-input manifest. The offline verifier checks those file digests, current pointers, plan keys, participant identities, all six qpdf-validated invocations, and toolbox provenance before an artifact is uploaded.

The workflow keeps at most twelve verified records in the latest snapshot. GitHub Actions retains each successful `benchmark-evidence` artifact and each failed refresh marker for 90 days. An unchanged tuple skips execution and preserves its manifest record; the workflow may upload the same verified snapshot again to renew artifact retention. A failed or not-yet-certified npm version emits a separate attempt marker and leaves the prior successful artifact available. It cannot advance the current manifest. The `awaiting-verification` marker records the public npm version and the ledger version it could not admit.

The pipeline is read-only against npm and GitHub release metadata, and the workflow token has `actions:read` and `contents:read` only. It has no registry publishing or Pages deployment step. A future static Docs build can consume the retained `benchmark-evidence` artifact. The current workflow does not claim an extended workload tier or a comparative result for missing public package versions.

For an explicit local run, build the existing toolbox and run:

```text
bun run toolbox build
bun tools/scripts/benchmark-artifacts/refresh.script.ts --profile=smoke --output=.cache/yampdf/benchmark-refresh-local
bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke
```

A local record is partitioned as `local`; it cannot replace or be compared with the hosted dataset. Verification is offline and defaults to `.cache/yampdf/benchmark-refresh-local`. It can also validate a downloaded GitHub artifact:

```text
bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke --artifact=/path/to/benchmark-evidence
```
