# npm 0.17.1 publication evidence

The protected npm OIDC job published `yampdf@0.17.1` from project tag `v0.44.0` and component tag `ts/v0.17.1` at commit `0bbbb9a783b7b5e2f691d6c95b1934a3fc7be035`. The public registry reports `latest` and `prealpha` at `0.17.1`. The TypeScript release attachment matches the registry integrity and the candidate archive SHA-256 `5176d4759da4bb399a313203a1f80696efe831d94637cf000a455b24043a2d98`. [Promotion PR](https://github.com/CartagoGit/yampdf/pull/87), [publication run](https://github.com/CartagoGit/yampdf/actions/runs/52155225864), [component release](https://github.com/CartagoGit/yampdf/releases/tag/ts/v0.17.1)

The packaged Preview proof ran 91 tests with zero failures and zero skips. The first independent install encountered a cached HTTP 404 on the canonical archive URL after the package metadata became public. The archive returned the certified bytes when the negative cache entry expired.

On Linux x64 glibc, a fresh toolbox installed the ordinary default package with npm and ran Node v22.24.0. The install took 3690 ms. Cold rendering took 9222 ms and warm rendering without a network took 1330 ms. Both produced one A5 page with the expected text and passed qpdf. No worker remained and the owned consumer directory was removed. Consumer proof SHA-256 `cf8f1daf1dfae98c145f9396c3fbd839e57fa0dbe1bb7715bd628fe44ed873a9`.

The anonymous signature audit with npm 12.2.3 verified the package and its SLSA provenance. The verified statement bound the public archive digest to the exact GitHub repository, main ref, workflow, source commit and run attempt. Signature audit SHA-256 `cb0c8781012c1c2fba248572b3feae06ff268a61c2309e044387a95104f273b6`.
