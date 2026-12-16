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

To inspect catalog metadata, page labels, bookmarks, form names and attachment
names, pass the named argument `includeCatalog: true` to `YamPdf\inspect()`.
If the selected worker predates the catalog feature, YamPdf returns
`UNSUPPORTED_CAPABILITY`. Ordinary inspection remains available with that worker.
