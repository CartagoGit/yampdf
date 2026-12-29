# Recovery of retained work after v0.59.0

The comparison baseline was `89dbd241ca3f144a77ed23aefe81337f81496f7c`. Reachability alone did not identify duplicate patches. The retired references contained both superseded experiments and independent changes.

| Source commit | Evidence and disposition |
| --- | --- |
| `6cb9ee0c7` | Restored the original independent approval for x-70dc352c. Delivery `7051549e1` is an ancestor. |
| `784943a16` | Restored the original independent approval and attribution for x-c8a6dd68. Delivery `0adb7c235` is an ancestor. |
| `5b4669444` | Restored the proposal reporter and tests for implementation stamps on merged side branches. |
| `a5ab07c60` | Restored proposal f-536afda6 for additional channels. It remains a proposal and grants no publishing authority. |
| `4ccb5cd32` | The replacement probe at `df3b9617f` retains packed leases and memory sampling. The newer quality report covers the 150,000-input run. Retain the current implementation. |
| `6bc1ee196` | The replacements at `4166ed3b8` and `9443caa7a` validate each batch document. Independent replay of the retained schema fixtures accepted all three valid cases and rejected all sixteen invalid cases. Retain the newer contract and tests. |

The combined reporter, CI certification and release gate tests passed 187 cases. Git ancestry checks, repository validation and whitespace checks passed. The review records preserve their original authors and evidence. This reconciliation introduces no new peer verdicts.
