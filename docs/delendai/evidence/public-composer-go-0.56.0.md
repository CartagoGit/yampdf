# Public Composer and Go distribution in YamPdf 0.56.0

The certified product release [v0.56.0](https://github.com/CartagoGit/yampdf/releases/tag/v0.56.0) points to `df526d1c6727a533f7cf857d016b438c41f05f39`. The promotion candidate was `eb7ca5af48843de54c320c2b804725aeecd22919` in [PR 103](https://github.com/CartagoGit/yampdf/pull/103).

- [Composer 0.16.3](https://packagist.org/packages/yampdf/yampdf#0.16.3) was selected by a fresh unpinned `composer require yampdf/yampdf`. Packagist returned the release commit for source and dist. The installed binding rendered an A5 searchable PDF and merged two pages using the admitted Core 0.17.4 worker. A second render passed with networking disabled.
- [Go 0.2.13](https://pkg.go.dev/github.com/CartagoGit/yampdf/product/yampdf/bindings/go@v0.2.13) was installed from the public Go proxy with the public checksum database. The archive matched the promoted source and the expected module tag. The installed binding rendered an A5 searchable PDF and merged two pages. A second render passed with networking disabled.

The consumer checks ran in fresh Linux x64 glibc containers. The release ledger carries both registry receipts. The release identities and the receipts for the other components were preserved.
