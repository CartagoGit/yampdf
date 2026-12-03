"""YamPdf Python binding (PROVISIONAL v0, pre-alpha).

Importing starts NOTHING: no engine, no downloads, no daemon. One worker
process per call; host callbacks (repeat data+template) run in THIS runtime
and expand to renderBatch before crossing the transport. Stdlib only.
"""
from .client import (
    YamPdfError,
    render,
    render_batch,
    repeat,
    merge,
    split,
    inspect,
    compose,
    save,
)

__all__ = [
    "YamPdfError", "render", "render_batch", "repeat",
    "merge", "split", "inspect", "compose", "save",
]