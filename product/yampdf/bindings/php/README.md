# YamPdf PHP SDK

The PHP adapter uses the native YamPdf worker. Including it does not start
any processes or download a rendering engine.

```php
use function YamPdf\mergeBytes;
use function YamPdf\renderJob;
use function YamPdf\save;

$combined = mergeBytes([$firstPdf, $secondPdf]);
save($combined, 'combined.pdf');

$pdf = renderJob([
    'contractVersion' => 0,
    'operation' => 'renderBatch',
    'repeatOrder' => 'interleaved',
    'documents' => [['contractVersion' => 0, 'operation' => 'render', 'html' => '<p>One</p>']],
]);
```

`renderJob` sends an already-formed neutral render job through the same worker
transport and keeps its contract fields unchanged. Use it when top-level batch
options such as `repeatOrder` must reach the worker exactly as supplied.

`mergeBytes` accepts an ordered array of non-empty PDF strings. Strings can
contain arbitrary bytes, including NUL. The result is a PDF string, and the
operation creates no temporary PDFs. The worker allows 64 inputs, 32 MiB per
PDF and 128 MiB of decoded input in total. Use `merge` for existing file paths.

`YamPdfException` exposes the stable `errorCode` and `operation`. Malformed or
encrypted PDFs return `PDF_INVALID` with the zero-based input index.

## Runtime compatibility

The SDK declares PHP `>=7.4` with no artificial upper bound. Its source avoids
PHP 8-only syntax and calls while retaining argv-array `proc_open`, worker
validation, and SHA-256 activation checks. The compatibility target is PHP 7.4
through current PHP 8.x (including PHP 8.6 where the host or CI provides it).

PHP 7.4, 8.0, and 8.1 are upstream end-of-life releases; this declaration is a
syntax and SDK-contract floor, not a promise of upstream security updates or
platform certification. Windows support additionally depends on the PHP build's
`proc_open` and process-group behavior. PHP 7.3 and older are not declared
supported because the SDK has not established an equivalent compatibility shim
and runtime proof for them.

To inspect catalog metadata, page labels, bookmarks, form names and attachment
names, pass the named argument `includeCatalog: true` to `YamPdf\inspect()`.
If the selected worker predates the catalog feature, YamPdf returns
`UNSUPPORTED_CAPABILITY`. Ordinary inspection remains available with that worker.
