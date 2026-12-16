"""YamPdf Python binding (pre-alpha, contract v0).

Importing starts NOTHING: no engine, no downloads, no daemon. One worker
process per call; host callbacks (repeat data+template) run in THIS runtime
and expand to renderBatch before crossing the transport. Stdlib only.
"""
from .client import (
    YamPdfError,
    render,
    render_job,
    render_batch,
    repeat,
    merge,
    merge_files,
    merge_bytes,
    split,
    arrange_pages,
    PageSelection,
    inspect,
    verify_signatures,
    verify_signatures_bytes,
    sign_pdf,
    sign_pdf_bytes,
    VerifiedSignature,
    VerifySignaturesResult,
    compose,
    save,
    version,
    parse_frames,
)

__all__ = [
    "YamPdfError", "render", "render_job", "render_batch", "repeat",
    "merge", "merge_files", "merge_bytes", "split", "arrange_pages", "PageSelection", "inspect", "verify_signatures", "verify_signatures_bytes", "sign_pdf", "sign_pdf_bytes",
    "VerifiedSignature", "VerifySignaturesResult", "compose", "save", "version",
    "parse_frames",
]
