# YamPdf PHP 0.16.1 public consumer evidence

[Packagist](https://packagist.org/packages/yampdf/yampdf#0.16.1) reported PHP package 0.16.1 with the certified source and distribution reference `c46c504f4eea9a9ed8dfa873420b91b5d715290f`. The [PHP component release](https://github.com/CartagoGit/yampdf/releases/tag/php/v0.16.1) and the [Composer resolver release](https://github.com/CartagoGit/yampdf/releases/tag/0.16.1) agree on the source.

Fresh PHP 8.2.37 Linux containers installed the public package both with `composer require yampdf/yampdf:0.16.1` and with `composer require yampdf/yampdf`. Both resolved 0.16.1, used the managed worker and browser, rendered one A5 page with the expected text, passed qpdf verification, and left no worker process. Warm invocations ran with networking disabled. The release ledger records the default consumer evidence and preserves earlier registry receipts.
