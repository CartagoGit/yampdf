# YamPdf PHP SDK

The PHP adapter uses the native YamPdf worker. Including it does not start
any processes or download a rendering engine.

```php
use function YamPdf\mergeBytes;
use function YamPdf\save;

$combined = mergeBytes([$firstPdf, $secondPdf]);
save($combined, 'combined.pdf');
```

`mergeBytes` accepts an ordered array of non-empty PDF strings. Strings can
contain arbitrary bytes, including NUL. The result is a PDF string, and the
operation creates no temporary PDFs. The worker allows 64 inputs, 32 MiB per
PDF and 128 MiB of decoded input in total. Use `merge` for existing file paths.

`YamPdfException` exposes the stable `errorCode` and `operation`. Malformed or
encrypted PDFs return `PDF_INVALID` with the zero-based input index.
