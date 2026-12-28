"""Worker transport client — subprocess + framed protocol, stdlib only.

Never searches PATH for an engine; the worker uses the pinned provisioned
engine or an explicit engine_path. No downloads on import.
"""
from __future__ import annotations

from .inline_pdf_limits_constant import (
    FILE_MERGE_DEADLINE_MS,
    FILE_MERGE_TRANSPORT_GRACE_MS,
    MAX_AGGREGATE_DECODED_BYTES,
    MAX_DECODED_PDF_BYTES,
    MAX_INPUTS,
    MAX_INLINE_REPEAT_COUNT,
    MAX_SIGNATURE_TRUST_ANCHORS,
    MAX_SIGNATURE_TRUST_ANCHOR_PEM_BYTES,
    MAX_SIGNATURE_AGGREGATE_TRUST_ANCHOR_PEM_BYTES,
    MAX_SIGNATURE_PATH_BYTES,
    RENDER_OPERATIONS,
)
from .version_constant import (
    ABI_VERSION,
    BINDING,
    BINDING_VERSION,
    CONTRACT_VERSION,
    CORE_VERSION,
    CORE_VERSION_RANGE,
    WORKER_PROTOCOL_VERSION,
)

from .worker_environment_constant import DEVELOPMENT_KEYS, SIGNING_KEY, SIGNING_OPERATION, WORKER_KEYS

import base64
import json
import os
import signal
import struct
import subprocess
import sys
import tempfile
from contextlib import suppress
from copy import deepcopy
from pathlib import Path
from typing import Any, Callable, Iterable, Literal, Mapping, Optional, Sequence, TypedDict, Union


class _ImageOptimizationRequired(TypedDict):
    mode: Literal["none", "lossless", "lossy"]


class ImageOptimization(_ImageOptimizationRequired, total=False):
    qualityPercent: int


class VerifiedSignature(TypedDict):
    signedRevisionBytes: int
    coversCurrentRevision: bool
    cryptographicallyValid: bool
    trustedChain: Optional[bool]
    signerCertificateFingerprintsSha256: list[str]


class VerifySignaturesResult(TypedDict):
    signatures: list[VerifiedSignature]


_PageSelectionRequired = TypedDict(
    "_PageSelectionRequired", {"sourceIndex": int, "from": int}
)


class PageSelection(_PageSelectionRequired, total=False):
    to: int
    parity: Literal["all", "odd", "even"]
    reverse: bool
    rotation: Literal[0, 90, 180, 270]


# The cap on a frame header: JSON metadata, never a document.
HEADER_CAP = 64 * 1024

# Workspace layout: product/yampdf/bindings/python/src/yampdf/client.py -> product root.
# abspath, not resolve(): the toolbox mounts the repo at /work and the worker
# path must stay valid inside the container too.
_PACKAGE_DIRECTORY = Path(os.path.abspath(__file__)).parent
_SOURCE_LAYOUT = (
    _PACKAGE_DIRECTORY.parent.name == "src"
    and _PACKAGE_DIRECTORY.parent.parent.name == "python"
    and _PACKAGE_DIRECTORY.parent.parent.parent.name == "bindings"
)
_ROOT = _PACKAGE_DIRECTORY.parents[3] if _SOURCE_LAYOUT else _PACKAGE_DIRECTORY
_WORKING_DIRECTORY = (
    _ROOT.parents[1]
    if _ROOT.name == "yampdf"
    and _ROOT.parent.name == "product"
    and (_ROOT.parents[1] / "releases" / "components.json").is_file()
    else _ROOT
)
# The ONLY worker is the native Rust binary: packaged layout (yampdf-worker
# at the package root) or the repo build (core/target/release/yampdf-worker).
_WORKER_FILENAME = "yampdf-worker.exe" if os.name == "nt" else "yampdf-worker"
_COMPILED_WORKER = _ROOT / _WORKER_FILENAME
_NATIVE_WORKER = _ROOT / "core" / "target" / "release" / _WORKER_FILENAME


def version() -> dict:
    """What am I running? Binding version, certified core version, the
    contract / worker-protocol / ABI versions and the platform.

    Cheap, offline and side-effect free: it reads the GENERATED constants
    the Release Engine writes.
    """
    return {
        "binding": BINDING,
        "bindingVersion": BINDING_VERSION,
        "coreVersion": CORE_VERSION,
        "coreVersionRange": CORE_VERSION_RANGE,
        "contractVersion": CONTRACT_VERSION,
        "workerProtocolVersion": WORKER_PROTOCOL_VERSION,
        "abiVersion": ABI_VERSION,
        "platform": _platform_id(),
    }


def _platform_id() -> str:
    """The platform vocabulary the project uses everywhere ('linux-x64')."""
    import platform as _platform
    import sys as _sys

    os_name = {"linux": "linux", "darwin": "macos", "win32": "windows"}.get(_sys.platform, _sys.platform)
    machine = (_platform.machine() or "").lower()
    arch = {"x86_64": "x64", "amd64": "x64", "aarch64": "arm64", "arm64": "arm64"}.get(machine, machine or "unknown")
    return f"{os_name}-{arch}"


def _caller_absolute(path: str) -> str:
    # Preserve the final entry and POSIX parent components for the filesystem.
    # Windows resolves drive-relative paths against the caller's drive state.
    return os.path.abspath(path) if os.name == "nt" else str(Path(path).absolute())


def _worker_cmd() -> list:
    explicit = os.environ.get("YAMPDF_WORKER")
    if explicit:
        worker = Path(_caller_absolute(explicit))
        if worker.is_file():
            return [str(worker)]
        raise YamPdfError(
            "ENGINE_UNAVAILABLE", "worker",
            "the configured YAMPDF_WORKER is not a regular file; correct it or unset the override",
        )
    if not _SOURCE_LAYOUT:
        from .worker_assets import WorkerAssetError, provision_worker

        try:
            return [str(provision_worker(CORE_VERSION))]
        except (WorkerAssetError, OSError) as error:
            message = str(error) if isinstance(error, WorkerAssetError) else "Could not access the verified YamPdf worker cache"
            raise YamPdfError("ENGINE_UNAVAILABLE", "worker", message) from error
    if _COMPILED_WORKER.is_file():
        return [str(_COMPILED_WORKER)]
    if _NATIVE_WORKER.is_file():
        return [str(_NATIVE_WORKER)]
    raise YamPdfError(
        "ENGINE_UNAVAILABLE", "worker",
        "native yampdf-worker not built: run `cargo build --release` in core/ "
        "(or bun tools/scripts/rust/build.script.ts), or set YAMPDF_WORKER",
    )


class YamPdfError(Exception):
    """Stable diagnostic: code, operation, message (no sensitive data)."""

    def __init__(self, code: str, operation: str, message: str):
        super().__init__(f"[{code}] {operation}: {message}")
        self.code = code
        self.operation = operation
        self.message = message


def _reject_pdf_only_worker_options(job: dict) -> str:
    if not isinstance(job, dict):
        raise YamPdfError("INVALID_INPUT", "renderJob", "neutral render job must be an object")
    operation = job.get("operation")
    if not isinstance(operation, str) or operation not in RENDER_OPERATIONS:
        raise YamPdfError("INVALID_INPUT", "renderJob", "neutral render job requires a supported operation")
    if job.get("includeImageEvidence") is True:
        raise YamPdfError("INVALID_INPUT", operation, "PDF-only render helpers do not return image evidence")
    repeat = job.get("repeat")
    if operation == "repeat" and isinstance(repeat, dict):
        if repeat.get("allowLargeOutput") is True:
            raise YamPdfError("INVALID_INPUT", operation, "PDF-only repeat helpers do not return file receipts")
    return operation


def _pdf_result(result: object, operation: str) -> bytes:
    if not isinstance(result, bytes) or not result:
        raise YamPdfError("IO_ERROR", operation, "worker returned a non-PDF result")
    return result


def _execute_worker(command: list, payload: bytes, cwd: str, timeout: float,
                    env: dict) -> subprocess.CompletedProcess:
    if sys.platform != "linux":
        return subprocess.run(command, input=payload, cwd=cwd,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                              timeout=timeout, env=env)
    worker = subprocess.Popen(
        command, env=env, cwd=cwd, start_new_session=True,
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    try:
        stdout, stderr = worker.communicate(payload, timeout=timeout)
    except BaseException:
        # The private leader has not been reaped on a communicate timeout.
        # Signal the owned group before waiting so its PGID cannot be reused.
        if worker.returncode is None:
            with suppress(OSError):
                # A host that already reaped the leader no longer owns its PID.
                os.waitid(os.P_PID, worker.pid, os.WEXITED | os.WNOHANG | os.WNOWAIT)
                os.killpg(worker.pid, signal.SIGKILL)
            with suppress(subprocess.TimeoutExpired, OSError, ValueError):
                # Detached descendants may keep the pipes open. Keep this drain bounded.
                worker.communicate(timeout=0.05)
        raise
    finally:
        # A completed drain after a write timeout can still leave stdin open.
        # The caller may retain the exception and its reference to the worker.
        for pipe in (worker.stdin, worker.stdout, worker.stderr):
            if pipe is not None:
                with suppress(OSError):
                    pipe.close()
        if worker.returncode is None:
            with suppress(subprocess.TimeoutExpired, OSError):
                worker.wait(timeout=0)
    return subprocess.CompletedProcess(command, worker.returncode, stdout, stderr)


def _run(jobs: Sequence[dict], engine_path: Optional[str], timeout: float,
         expected: Optional[int] = None, *, working_directory: Optional[str] = None) -> list:
    keys = WORKER_KEYS + (DEVELOPMENT_KEYS if _WORKING_DIRECTORY != _ROOT else ())
    if any(job.get("operation") == SIGNING_OPERATION for job in jobs):
        keys += (SIGNING_KEY,)
    env = {key: os.environ[key] for key in keys if key in os.environ}
    default_directory = _WORKING_DIRECTORY if _SOURCE_LAYOUT else Path.cwd()
    if _WORKING_DIRECTORY != _ROOT and working_directory == "." and "YAMPDF_HOME" not in env:
        env["YAMPDF_HOME"] = str(default_directory)
    if engine_path:
        env["YAMPDF_CHROME"] = engine_path
    payload = "\n".join(json.dumps(j) for j in jobs).encode("utf-8")
    try:
        r = _execute_worker(_worker_cmd(), payload,
                            working_directory or str(default_directory), timeout, env)
    except subprocess.TimeoutExpired as e:
        # A worker that ran out of time is a TIMEOUT, not a broken transport:
        # the core has always classified it that way
        # (core/src/contract/errors_constant.rs, classify_engine_failure),
        # and the contract's whole point is that a caller can rely on the
        # code. Without this the timeout escaped as a native
        # subprocess.TimeoutExpired, so a caller catching YamPdfError to
        # handle a timeout never saw it.
        #
        # The original exception is chained, so the cause is never lost.
        raise YamPdfError(
            "RENDER_TIMEOUT",
            "worker",
            f"worker exceeded {timeout}s",
        ) from e
    except OSError as e:
        # Process creation can fail with other OS errors, including ENOEXEC.
        # Errors after a successful launch are handled using the exit code.
        raise YamPdfError(
            "ENGINE_UNAVAILABLE",
            "worker",
            f"native worker binary could not be started: {e}",
        ) from e
    if r.returncode != 0:
        raise YamPdfError("IO_ERROR", "worker",
                          f"worker exit {r.returncode}: {r.stderr[:300].decode('utf-8', 'replace')}")
    return parse_frames(r.stdout, expected if expected is not None else len(jobs))


def parse_frames(buf: bytes, expected: int) -> list:
    """Parse the worker's framed answer.

    Public so the corruption cases can be proven against the very bytes a
    hostile or broken transport would send.
    """
    results: list = []
    pos = 0
    while pos < len(buf):
        if len(buf) - pos < 4:
            raise YamPdfError("IO_ERROR", "worker", "truncated frame header")
        (hlen,) = struct.unpack(">I", buf[pos:pos + 4])
        # The header is JSON METADATA: a header that announces more than the
        # cap allows is a lie, and it is refused before anything is allocated
        # for it.
        if hlen > HEADER_CAP:
            raise YamPdfError("IO_ERROR", "worker",
                              f"frame header too large: {hlen} bytes announced "
                              f"(the cap is {HEADER_CAP})")
        # The header must be WHOLE: a header that announces more bytes than
        # arrived is a truncated frame, not a shorter one.
        if len(buf) - pos - 4 < hlen:
            raise YamPdfError("IO_ERROR", "worker",
                              f"truncated frame header: {hlen} bytes announced, "
                              f"{max(0, len(buf) - pos - 4)} available")
        # The header must be JSON: a raw parse error is the LANGUAGE's
        # exception, and the contract promises the binding's own stable
        # diagnostic.
        try:
            header = json.loads(buf[pos + 4:pos + 4 + hlen])
        except (ValueError, UnicodeDecodeError):
            raise YamPdfError("IO_ERROR", "worker", "frame header is not JSON")
        if not isinstance(header, dict):
            raise YamPdfError("IO_ERROR", "worker", "frame header is not an object")
        if header.get("ok") is False:
            # An error frame must CARRY its diagnostic: a frame that says
            # "not ok" and names no code is still a broken frame.
            code = header.get("code")
            operation = header.get("operation")
            message = header.get("message")
            if not (isinstance(code, str) and isinstance(operation, str)
                    and isinstance(message, str)):
                raise YamPdfError("IO_ERROR", "worker",
                                  "the error frame carries no diagnostic")
            raise YamPdfError(code, operation, message)
        if header.get("ok") is not True:
            raise YamPdfError("IO_ERROR", "worker", "the frame header has no ok flag")
        # The kind is WHITELISTED: an unknown kind is not a document and not
        # an answer, and parsing it as JSON would throw the language's own
        # exception.
        kind = header.get("kind")
        if kind not in ("pdf", "json"):
            raise YamPdfError("IO_ERROR", "worker", f"unknown frame kind: {kind}")
        # The payloadLength is a NON-NEGATIVE INTEGER: a string makes the
        # slice arithmetic throw, a fraction truncates it and a negative one
        # produces an empty payload where a document was announced.
        # A MISSING length is refused too: a frame that says "ok" and names
        # no length is a frame that lies about carrying a document, and
        # reading it as an empty payload hands the caller a document with no
        # pages.
        if "payloadLength" not in header:
            raise YamPdfError("IO_ERROR", "worker",
                              "the frame header announces no payload length")
        plen = header["payloadLength"]
        if isinstance(plen, bool) or not isinstance(plen, int) or plen < 0:
            raise YamPdfError("IO_ERROR", "worker",
                              "the frame header announces an invalid payload "
                              f"length: {header.get('payloadLength')}")
        # The payload must be EXACTLY as long as it announces: a shorter one is
        # a truncated document, and returning those bytes would hand the
        # caller half a PDF as if it were whole.
        available = len(buf) - pos - 4 - hlen
        if available < plen:
            raise YamPdfError("IO_ERROR", "worker",
                              f"truncated frame payload: {plen} bytes announced, "
                              f"{max(0, available)} available")
        payload = buf[pos + 4 + hlen:pos + 4 + hlen + plen]
        if kind == "pdf":
            results.append(payload)
        else:
            # A JSON answer is JSON: a payload that is not JSON is a broken
            # frame, answered with the stable code.
            try:
                results.append(json.loads(payload))
            except (ValueError, UnicodeDecodeError):
                raise YamPdfError("IO_ERROR", "worker", "the frame payload is not JSON")
        pos += 4 + hlen + plen
    # The count is EXACT: extra frames are as much a lie as missing ones.
    if len(results) != expected:
        raise YamPdfError("IO_ERROR", "worker",
                          f"expected {expected} results, got {len(results)}")
    return results


def render(job: dict, *, engine_path: Optional[str] = None, timeout: float = 120.0) -> bytes:
    """Render one resolved HTML document to PDF bytes."""
    neutral = {**job, "contractVersion": 0, "operation": "render"}
    _reject_pdf_only_worker_options(neutral)
    return _pdf_result(_run([neutral], engine_path, timeout, working_directory=".")[0], "render")


def render_job(job: dict, *, engine_path: Optional[str] = None, timeout: float = 120.0) -> bytes:
    """Send an already-formed neutral render job without normalizing its fields."""
    operation = _reject_pdf_only_worker_options(job)
    return _pdf_result(_run([job], engine_path, timeout, working_directory=".")[0], operation)


def render_batch(documents: Iterable[dict], *, engine_path: Optional[str] = None,
                 timeout: float = 120.0) -> bytes:
    docs = [{**d, "contractVersion": 0, "operation": "render"} for d in documents]
    job = {"contractVersion": 0, "operation": "renderBatch", "documents": docs}
    return _pdf_result(_run([job], engine_path, timeout, working_directory=".")[0], "renderBatch")


def repeat(*, count: Optional[int] = None, source: Optional[Mapping[str, Any]] = None,
           data: Optional[Iterable[Any]] = None,
           template: Optional[Callable[[Any, int], Mapping[str, Any]]] = None,
           engine_path: Optional[str] = None, timeout: float = 120.0) -> bytes:
    """Repeat an identical source, or render ordered data with a host callback.

    Each callback result is copied before the next item. Invalid repeat
    arguments raise INVALID_INPUT. A callback failure raises
    CANCELLED with the original exception as its cause.
    """
    if ((count is None) == (data is None)
            or (count is not None and template is not None)
            or (data is not None and source is not None)):
        raise YamPdfError("INVALID_INPUT", "repeat", "exactly one of count with source or data with template")

    if count is not None:
        if isinstance(count, bool) or not isinstance(count, int) or count < 1:
            raise YamPdfError("INVALID_INPUT", "repeat", "repeat count must be a positive integer")
        if count > MAX_INLINE_REPEAT_COUNT:
            raise YamPdfError("INVALID_INPUT", "repeat",
                              f"repeat count exceeds {MAX_INLINE_REPEAT_COUNT}; "
                              "use repeat.allowLargeOutput:true with outputPath for file-backed repeat")
        if not isinstance(source, Mapping) or not source:
            raise YamPdfError("INVALID_INPUT", "repeat", "count requires an identical source mapping")
        job = {**source, "contractVersion": 0, "operation": "repeat", "repeat": {"count": count}}
        _reject_pdf_only_worker_options(job)
        return _pdf_result(_run([job], engine_path, timeout, working_directory=".")[0], "repeat")

    if not callable(template):
        raise YamPdfError("INVALID_INPUT", "repeat", "data requires a template callback")
    if isinstance(data, (str, bytes, bytearray, memoryview, Mapping)):
        raise YamPdfError("INVALID_INPUT", "repeat", "repeat data must be an iterable of items")
    try:
        items = enumerate(data)
    except TypeError as error:
        raise YamPdfError("INVALID_INPUT", "repeat", "repeat data must be an iterable of items") from error

    docs = []
    for i, item in items:
        try:
            document = template(item, i)
        except Exception as error:
            raise YamPdfError("CANCELLED", "repeat",
                              f"host callback failed at item {i}: {str(error)[:200]}") from error
        if not isinstance(document, Mapping):
            raise YamPdfError("INVALID_INPUT", "repeat", f"template must return a render mapping at item {i}")
        docs.append(deepcopy(dict(document)))
    if not docs:
        raise YamPdfError("INVALID_INPUT", "repeat", "repeat data must contain at least one item")
    return render_batch(docs, engine_path=engine_path, timeout=timeout)


def merge(inputs: Sequence[str], *, engine_path: Optional[str] = None, timeout: float = 120.0) -> bytes:
    job = {"contractVersion": 0, "operation": "merge", "inputs": list(inputs)}
    return _pdf_result(_run([job], engine_path, timeout, working_directory=".")[0], "merge")


def merge_files(file_paths: Sequence[str], output_path: str, *, overwrite: bool = False,
                deadline_ms: int = FILE_MERGE_DEADLINE_MS, timeout: Optional[float] = None) -> str:
    """Merge ordered regular PDF files into an atomic destination."""
    if type(deadline_ms) is not int or not 1 <= deadline_ms <= FILE_MERGE_DEADLINE_MS:
        raise YamPdfError("INVALID_INPUT", "mergeFiles", "deadlineMs is outside the native file merge bounds")
    if not isinstance(file_paths, Sequence) or isinstance(file_paths, (str, bytes, bytearray)):
        raise YamPdfError("INVALID_INPUT", "mergeFiles", "filePaths must be an ordered sequence")

    job = {"contractVersion": CONTRACT_VERSION, "operation": "mergeFiles",
           "filePaths": list(file_paths), "outputPath": output_path,
           "overwrite": overwrite, "deadlineMs": deadline_ms}
    seconds = (deadline_ms + FILE_MERGE_TRANSPORT_GRACE_MS) / 1000 if timeout is None else timeout
    result = _run([job], None, seconds, working_directory=".")[0]
    path = result.get("path") if isinstance(result, dict) else None
    if not isinstance(path, str) or not path:
        raise YamPdfError("IO_ERROR", "mergeFiles", "worker returned no published path")
    return path


def merge_bytes(inputs: Sequence[Union[bytes, bytearray]], *,
                engine_path: Optional[str] = None, timeout: float = 120.0) -> bytes:
    """Concatenate in-memory PDFs in input order without temporary PDF files."""
    if not isinstance(inputs, Sequence) or isinstance(inputs, (bytes, bytearray, str)) or not inputs:
        raise YamPdfError("INVALID_INPUT", "merge", "inputsBase64 must be a non-empty sequence")
    if len(inputs) > MAX_INPUTS:
        raise YamPdfError("INVALID_INPUT", "merge", f"inputsBase64[{MAX_INPUTS}] exceeds the input limit")

    owned = []
    decoded_bytes = 0
    for index, value in enumerate(inputs):
        field = f"inputsBase64[{index}]"
        if index >= MAX_INPUTS:
            raise YamPdfError("INVALID_INPUT", "merge", f"{field} exceeds the input limit")
        if not isinstance(value, (bytes, bytearray)) or not value:
            raise YamPdfError("INVALID_INPUT", "merge", f"{field} requires non-empty bytes or bytearray")
        # A view pins mutable bytearray length until its immutable copy is made.
        with memoryview(value) as view:
            if view.nbytes > MAX_DECODED_PDF_BYTES:
                raise YamPdfError("INVALID_INPUT", "merge", f"{field} exceeds decodedPdfBytes ({MAX_DECODED_PDF_BYTES})")
            decoded_bytes += view.nbytes
            if decoded_bytes > MAX_AGGREGATE_DECODED_BYTES:
                raise YamPdfError("INVALID_INPUT", "merge", f"{field} exceeds aggregateDecodedBytes ({MAX_AGGREGATE_DECODED_BYTES})")
            owned.append(value if type(value) is bytes else view.tobytes())

    job = {"contractVersion": CONTRACT_VERSION, "operation": "merge",
           "inputsBase64": [base64.b64encode(value).decode("ascii") for value in owned]}
    return _pdf_result(_run([job], engine_path, timeout)[0], "merge")


def split(pdf_path: str, ranges: Sequence[str], *, engine_path: Optional[str] = None,
          timeout: float = 120.0) -> list:
    job = {"contractVersion": 0, "operation": "split", "inputs": [pdf_path], "ranges": list(ranges)}
    results = _run([job], engine_path, timeout, expected=len(ranges), working_directory=".")
    return [_pdf_result(result, "split") for result in results]


def arrange_pages(inputs: Sequence[str], selections: Sequence[PageSelection], *,
                  discard_tagged_structure: bool = False,
                  selection_order: Optional[Literal["sequential", "interleaved"]] = None,
                  engine_path: Optional[str] = None,
                  timeout: float = 120.0) -> bytes:
    """Select, reorder and rotate pages from local PDF files into one PDF."""
    job = {
        "contractVersion": CONTRACT_VERSION,
        "operation": "arrangePages",
        "inputs": list(inputs),
        "selections": [dict(selection) for selection in selections],
        "discardTaggedStructure": discard_tagged_structure,
    }
    if selection_order is not None:
        job["selectionOrder"] = selection_order
    return _pdf_result(_run([job], engine_path, timeout, working_directory=".")[0], "arrangePages")


class CatalogInspection(TypedDict):
    metadata: dict[str, str]
    formNames: list[str]
    formNamesTruncated: bool
    pageLabels: list[str]
    bookmarks: list[dict[str, Any]]
    attachments: list[str]


class InspectResult(TypedDict, total=False):
    pages: int
    boxesMm: list[dict[str, float]]
    encrypted: bool
    catalog: CatalogInspection


def _inspection_strings(value: object) -> bool:
    return isinstance(value, list) and all(isinstance(item, str) for item in value)


def _valid_inspection_catalog(value: object, pages: int) -> bool:
    if not isinstance(value, dict):
        return False
    metadata = value.get("metadata")
    bookmarks = value.get("bookmarks")
    return (
        isinstance(metadata, dict) and all(isinstance(item, str) for item in metadata.values())
        and isinstance(value.get("formNamesTruncated"), bool)
        and all(_inspection_strings(value.get(key)) for key in ("formNames", "pageLabels", "attachments"))
        and isinstance(bookmarks, list) and all(
            isinstance(bookmark, dict) and isinstance(bookmark.get("title"), str) and "page" in bookmark
            and (bookmark["page"] is None or (type(bookmark["page"]) is int and 1 <= bookmark["page"] <= pages))
            for bookmark in bookmarks
        )
    )


def _valid_inspection_result(value: object) -> bool:
    if not isinstance(value, dict):
        return False
    pages = value.get("pages")
    boxes = value.get("boxesMm")
    return (
        type(pages) is int and pages >= 0 and isinstance(value.get("encrypted"), bool)
        and isinstance(boxes, list) and len(boxes) == pages
        and all(
            isinstance(box, dict) and all(
                type(side) in (int, float) and 0 <= side <= sys.float_info.max
                for side in (box.get("w"), box.get("h"))
            )
            for box in boxes
        )
        and ("catalog" not in value or _valid_inspection_catalog(value["catalog"], pages))
    )


def inspect(pdf_path: str, *, include_catalog: bool = False,
            engine_path: Optional[str] = None, timeout: float = 120.0) -> InspectResult:
    if not isinstance(include_catalog, bool):
        raise YamPdfError("INVALID_INPUT", "inspect", "include_catalog must be a boolean")
    job = {"contractVersion": 0, "operation": "inspect", "inputs": [pdf_path]}
    if include_catalog:
        job["includeCatalog"] = True
    result = _run([job], engine_path, timeout, working_directory=".")[0]
    if not _valid_inspection_result(result):
        raise YamPdfError("IO_ERROR", "inspect", "worker returned an invalid inspection result")
    if include_catalog and "catalog" not in result:
        raise YamPdfError("UNSUPPORTED_CAPABILITY", "inspect", "the selected YamPdf worker does not return a catalog inventory; update the worker or use ordinary inspection")
    return result


def _signature_roots(trusted_roots_pem: Sequence[str]) -> list[str]:
    if isinstance(trusted_roots_pem, (str, bytes)) or not isinstance(trusted_roots_pem, Sequence):
        raise YamPdfError("INVALID_INPUT", "verifySignatures", "trusted_roots_pem must be a sequence of PEM strings")
    if len(trusted_roots_pem) > MAX_SIGNATURE_TRUST_ANCHORS:
        raise YamPdfError("INVALID_INPUT", "verifySignatures", f"trusted_roots_pem exceeds the {MAX_SIGNATURE_TRUST_ANCHORS}-anchor limit")
    roots: list[str] = []
    total = 0
    for index, pem in enumerate(trusted_roots_pem):
        if not isinstance(pem, str) or not pem:
            raise YamPdfError("INVALID_INPUT", "verifySignatures", f"trusted_roots_pem[{index}] must be a non-empty PEM string")
        size = len(pem.encode("utf-8"))
        if size > MAX_SIGNATURE_TRUST_ANCHOR_PEM_BYTES:
            raise YamPdfError("INVALID_INPUT", "verifySignatures", f"trusted_roots_pem[{index}] exceeds the {MAX_SIGNATURE_TRUST_ANCHOR_PEM_BYTES}-byte limit")
        total += size
        if total > MAX_SIGNATURE_AGGREGATE_TRUST_ANCHOR_PEM_BYTES:
            raise YamPdfError("INVALID_INPUT", "verifySignatures", f"trusted_roots_pem exceeds the {MAX_SIGNATURE_AGGREGATE_TRUST_ANCHOR_PEM_BYTES}-byte aggregate limit")
        roots.append(pem)
    return roots


def verify_signatures(pdf_path: str, *, trusted_roots_pem: Sequence[str] = (),
                      engine_path: Optional[str] = None,
                      timeout: float = 120.0) -> VerifySignaturesResult:
    if not isinstance(pdf_path, str) or not pdf_path or len(pdf_path.encode("utf-8")) > MAX_SIGNATURE_PATH_BYTES:
        raise YamPdfError("INVALID_INPUT", "verifySignatures", f"inputs[0] must be a non-empty path no longer than {MAX_SIGNATURE_PATH_BYTES} bytes")
    job = {"contractVersion": CONTRACT_VERSION, "operation": "verifySignatures",
           "inputs": [pdf_path], "trustedRootsPem": _signature_roots(trusted_roots_pem)}
    return _run([job], engine_path, timeout, working_directory=".")[0]


def verify_signatures_bytes(pdf: Union[bytes, bytearray], *, trusted_roots_pem: Sequence[str] = (),
                            engine_path: Optional[str] = None,
                            timeout: float = 120.0) -> VerifySignaturesResult:
    if not isinstance(pdf, (bytes, bytearray)) or not pdf:
        raise YamPdfError("INVALID_INPUT", "verifySignatures", "bytesBase64 requires non-empty bytes or bytearray")
    with memoryview(pdf) as view:
        if view.nbytes > MAX_DECODED_PDF_BYTES:
            raise YamPdfError("INVALID_INPUT", "verifySignatures", f"PDF exceeds the {MAX_DECODED_PDF_BYTES}-byte signature verification limit")
        owned = pdf if type(pdf) is bytes else view.tobytes()
    job = {"contractVersion": CONTRACT_VERSION, "operation": "verifySignatures",
           "bytesBase64": base64.b64encode(owned).decode("ascii"),
           "trustedRootsPem": _signature_roots(trusted_roots_pem)}
    return _run([job], engine_path, timeout)[0]


def _signing_options(operation: str, signer_alias: str, signature_kind: str,
                     certifier_alias: Optional[str], output_path: Optional[str], overwrite: bool) -> dict:
    if signature_kind not in ("certification", "approval"):
        raise YamPdfError("INVALID_INPUT", operation, "signature_kind must be certification or approval")
    if output_path is not None and (not isinstance(output_path, str) or not output_path):
        raise YamPdfError("INVALID_INPUT", operation, "output_path must be a non-empty path")
    if not isinstance(overwrite, bool):
        raise YamPdfError("INVALID_INPUT", operation, "overwrite must be boolean")
    if output_path is None and overwrite:
        raise YamPdfError("INVALID_INPUT", operation, "overwrite requires output_path")
    fields = {"signatureKind": signature_kind, "signerAlias": signer_alias}
    if certifier_alias is not None:
        fields["certifierAlias"] = certifier_alias
    if output_path is not None:
        fields.update(outputPath=output_path, overwrite=overwrite)
    return fields


def sign_pdf(pdf_path: str, signer_alias: str, *, signature_kind: str = "certification",
             certifier_alias: Optional[str] = None, output_path: Optional[str] = None,
             overwrite: bool = False, engine_path: Optional[str] = None,
             timeout: float = 120.0) -> bytes:
    if not isinstance(pdf_path, str) or not pdf_path or len(pdf_path.encode("utf-8")) > MAX_SIGNATURE_PATH_BYTES:
        raise YamPdfError("INVALID_INPUT", "signPdf", f"inputs[0] must be a non-empty path no longer than {MAX_SIGNATURE_PATH_BYTES} bytes")
    job = {"contractVersion": CONTRACT_VERSION, "operation": "signPdf", "inputs": [pdf_path]}
    job.update(_signing_options("signPdf", signer_alias, signature_kind, certifier_alias, output_path, overwrite))
    return _pdf_result(_run([job], engine_path, timeout, working_directory=".")[0], "signPdf")


def sign_pdf_bytes(pdf: Union[bytes, bytearray], signer_alias: str, *, signature_kind: str = "certification",
                   certifier_alias: Optional[str] = None, output_path: Optional[str] = None,
                   overwrite: bool = False, engine_path: Optional[str] = None,
                   timeout: float = 120.0) -> bytes:
    if not isinstance(pdf, (bytes, bytearray)) or not pdf:
        raise YamPdfError("INVALID_INPUT", "signPdf", "bytesBase64 requires non-empty bytes or bytearray")
    with memoryview(pdf) as view:
        if view.nbytes > MAX_DECODED_PDF_BYTES:
            raise YamPdfError("INVALID_INPUT", "signPdf", f"PDF exceeds decodedPdfBytes ({MAX_DECODED_PDF_BYTES})")
        owned = pdf if type(pdf) is bytes else view.tobytes()
    job = {"contractVersion": CONTRACT_VERSION, "operation": "signPdf",
           "bytesBase64": base64.b64encode(owned).decode("ascii")}
    job.update(_signing_options("signPdf", signer_alias, signature_kind, certifier_alias, output_path, overwrite))
    return _pdf_result(_run([job], engine_path, timeout, working_directory=".")[0], "signPdf")


def compose(inputs: Sequence[str], sheet: Union[str, Sequence[str]], *,
            margin: Optional[str] = None, gap: Optional[str] = None,
            engine_path: Optional[str] = None, timeout: float = 120.0) -> bytes:
    job: dict = {"contractVersion": 0, "operation": "compose",
                 "inputs": list(inputs), "sheet": sheet}
    if margin is not None:
        job["margin"] = margin
    if gap is not None:
        job["gap"] = gap
    return _pdf_result(_run([job], engine_path, timeout, working_directory=".")[0], "compose")


def save(pdf: bytes, path: str, *, overwrite: bool = False) -> str:
    """Explicit atomic write; refuses overwrite by default.

    The write happens in the CORE (the worker calls the core's save), so the
    guarantee is the core's: the target is created with an exclusive create,
    which never replaces an existing file and never leaves a partial one.
    This binding keeps no second implementation that could drift from it.
    """
    target = _caller_absolute(path)
    result = _run([{
        "operation": "save",
        "path": target,
        "bytesBase64": base64.b64encode(pdf).decode("ascii"),
        "overwrite": overwrite,
    }], None, 120.0, 1)[0]
    return str(result["path"])
