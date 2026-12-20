# npm 0.16.1 verified publication

The existing Release Engine recorder admitted the actual protected publication
for project `v0.38.0` and component `ts/v0.16.1`, both at
`feec4a1eaaaf559400cea4782e4422b7b7a8d599`. [Workflow 50663690281 attempt1](https://github.com/CartagoGit/yampdf/actions/runs/50663690281/attempts/1)
completed successfully, including trusted publishing and release-asset attachment.
The current public `latest` and `prealpha` tags were both `0.16.1` when recorded.

| Evidence | Actual identity |
| --- | --- |
| Certified/public npm archive | `yampdf-0.16.1.tgz`, 56516 bytes |
| Archive SHA-256 | `83394d9ea131ec6b6b63ce95b57cbd62929e17145cdb3c66c4ea245fa97bacc2` |
| npm integrity | `sha512-BQSEKLGcLViiP83rAZnJ+M+/e9m6WH91t9VM6hW+DsJrK2dXcXAqU1LbREujpRUzl3v2LmJvh+0PMNyfiX37fw==` |
| Workflow candidate artifact | `17382323207`, `sha256:adb78fcbd88364f8e4ee47b922fdd45cef591ab22553f0fad0b1ba6ea4e85926` |
| Promotion | PR #76, candidate `e528649ada2fad7f960af5941e819e190a2ae1ed` |
| Durable consumer receipt SHA-256 | `0c118210885679e599910afbc866c5e976bd0210a9e991d7c8da4b17ca0dcced` |

The recorder verified the exact workflow ZIP/provenance/checksums and certified
candidate receipt, then compared the actual public npm tarball bytes and integrity.
The downloaded [TypeScript release archive](https://github.com/CartagoGit/yampdf/releases/tag/ts%2Fv0.16.1)
matched that same archive SHA-256, GitHub asset digest and attached checksum file.
Archive and consumer-receipt digests above describe different artifacts.

The actual ordinary `npm install yampdf` proof is retained unchanged at
`.cache/yampdf/checkpoints/release-0.38.0/public-npm-0.16.1-default-durable.json`.
Its protocol is `public-installed-default-render-v1`. Import was inert; the cold
managed default render took 9710 ms and the warm render in a separate
network-disconnected container took 987 ms. Both produced one A5 page
with the expected text, passed qpdf, reported binding 0.16.1/core 0.15.0 and left
no native runtime processes. Official worker/browser digests were verified and
the owned scratch was removed. These are measurements of this consumer run.

`record-npm` currently admits workflow/registry evidence rather than arbitrary
consumer-proof JSON, so the verified workflow receipt remains in
`releases/state.json` and the durable consumer proof is retained separately.
PHP 0.13.1 publication/qualification, historical Packagist reservations, all prior
npm receipt versions and the recorded Git release were preserved. Recording
performed only public reads and local evidence writes; no registry was mutated.
