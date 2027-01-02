# YamPdf Python SDK

Generate, merge and inspect PDFs in Python with the YamPdf native worker.

## Install

```sh
python -m pip install yampdf
```

Requires Python 3.8 or later.

Save this as `report.py` and run `python report.py`.

```python
from yampdf import render, save

pdf = render({"html": "<h1>Invoice</h1>", "size": "A5"})
save(pdf, "invoice.pdf")
```

## Use

The Python SDK is a standard-library wrapper around the native YamPdf worker.
Importing it starts no processes and makes no network requests.

A certified wheel pins the exact project release and carries no executables.
The first PDF operation selects the worker for your OS, CPU and, on Linux,
libc. It downloads that single asset from the project's GitHub Release if it
is absent from the local cache. YamPdf verifies the byte count and SHA-256
before caching a worker and verifies cached files before use. Installed-wheel
rehearsal covers Linux x64 glibc. The release manifest identifies the other
native targets.

Set `YAMPDF_WORKER_CACHE` to share a verified cache with another installation.
For offline use, preserve the warmed cache and set `YAMPDF_OFFLINE=1`. A cold
offline installation returns `ENGINE_UNAVAILABLE`. You can also set
`YAMPDF_WORKER` to an explicitly approved local executable, including for a
source installation that has no release manifest.

An operation's `timeout` is measured in seconds and covers communication with
the worker while it performs the PDF operation. The SDK locates and verifies
the worker before that timeout starts. A cold installation can also download
the worker within a separate time budget. Warm the verified cache in advance
or set `YAMPDF_WORKER` to avoid first-operation download latency.

Merging and inspecting PDFs work without a browser. The selected native worker
owns browser provisioning. With a current managed-default worker on a supported
managed target, the first valid HTML render downloads its exact verified browser
and later calls reuse the verified cache. Older adopted workers retain their
own policy; this does not change an already published wheel. Source checkouts
keep their pinned default. Explicit `pinned`/`offline` render policies and
`YAMPDF_OFFLINE=1` prevent browser downloads. An approved `YAMPDF_ENGINE` is
optional operator configuration and the fallback for targets without a managed
browser pin. See [engine management](https://github.com/CartagoGit/yampdf/blob/main/docs/engine-management.md).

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

## Project and distribution

[YamPdf project](https://github.com/CartagoGit/yampdf#readme) · [Python SDK source](https://github.com/CartagoGit/yampdf/tree/main/product/yampdf/bindings/python) · [SDK distribution and compatibility](https://cartagogit.github.io/yampdf/downloads/python/) · [PyPI](https://pypi.org/project/yampdf/)
