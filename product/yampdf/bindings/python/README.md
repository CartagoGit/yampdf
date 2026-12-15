# YamPdf Python SDK

The Python adapter uses the native YamPdf worker. Importing it does not start
any processes or download a rendering engine.

```python
from yampdf import merge_bytes, render_job, save

combined = merge_bytes([first_pdf, second_pdf])
save(combined, "combined.pdf")

pdf = render_job({
    "contractVersion": 0,
    "operation": "renderBatch",
    "repeatOrder": "interleaved",
    "documents": [{"contractVersion": 0, "operation": "render", "html": "<p>One</p>"}],
})
```

`render_job` sends an already-formed neutral render job through the same worker
transport and keeps its contract fields unchanged. Use it when top-level batch
options such as `repeatOrder` must reach the worker exactly as supplied.

`merge_bytes` accepts a sequence of non-empty `bytes` or `bytearray` PDFs in
output order. It copies mutable values and returns `bytes` without creating
temporary PDFs. The worker allows 64 inputs, 32 MiB per PDF and 128 MiB of
decoded input in total. Use `merge` for existing file paths.

`YamPdfError` exposes the stable `code`, `operation` and `message`. Malformed or
encrypted PDFs return `PDF_INVALID` with the zero-based input index.
