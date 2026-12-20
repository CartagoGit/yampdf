# YamPdf 0.39.0 public npm and Composer evidence

Promotion PR #77 merged the certified candidate into main at
`75a28ef216dfe14af221ae86ee2b6b30ecda2943`. The project remains pre-alpha.
The annotated project and independently versioned component tags resolve to
that commit.

- npm `yampdf@0.16.2`: OIDC workflow [50680590308](https://github.com/CartagoGit/yampdf/actions/runs/50680590308), attempt 1, succeeded. The existing recorder admitted the certified archive and public bytes. Both `latest` and `prealpha` resolve to 0.16.2. Tarball SHA-256 `4fce31e32b432b5a44a0dbaf421e82fd891b3fa4020a274652755da4d26b85b4`.
- Composer `yampdf/yampdf@0.14.0`: the public p2 source and distribution references resolve to the main commit. The advertised PHP requirement is `>=7.4`. Public p2 document SHA-256 `0a0b2ba12676fae56806d7e1f7c7888e30187b1ec68202657736a929efbeb778`.

## Independent installed consumer proof

The canonical `tools/scripts/package/public-consumer-proof.script.ts`
produced protocol `public-installed-default-render-v1` from ordinary public
registry installations in isolated Linux x64 toolbox consumers. Both selected the
expected package version, imported without side effects, downloaded the
approved worker and browser on the cold path, generated one A5 PDF with the
expected text and passed qpdf, then rendered again with the container network
physically disconnected. Both receipts report process and scratch cleanup.

| Binding | Cold render | Warm offline render | Receipt SHA-256 |
| --- | ---: | ---: | --- |
| npm 0.16.2 | 8964 ms | 1800 ms | `a4057b9341973b9b3c67b18b4f451e4d8f61b9921fbf2971e57476d13e0b9c83` |
| PHP 0.14.0 | 13101 ms | 4550 ms | `0523d3e7968efa0798d5eaf53a9135c849065c01df13c83c768613e588193a05` |

Both receipts identify producer SHA-256
`f71c2818a1fc479c9d7a245ece4872836d38274142605bdf5b1f535eed00406c`.
They are retained locally under the ignored release-0.39.0 checkpoint as
`npm-0.16.2-public-default-consumer.json` and
`php-0.14.0-public-default-consumer.json`. These single-host elapsed
measurements are consumer verification evidence, not comparative benchmarks.

The separate PHP runtime matrix on the exact prepared candidate completed all
14 Linux, macOS and Windows lanes successfully, including PHP 7.4. The
subsequent promotion candidate differed only by proposal metadata.
