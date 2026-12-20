# Necessity: this independent structural oracle uses the locked pypdf parser
# inside the one toolbox to read large native PDF outputs.
"""Toolbox-only oracle: Python exposes bounded random access via the pinned pypdf parser."""

import argparse
from contextlib import nullcontext
import json
import re
import resource
import subprocess
import tempfile
import time
from pathlib import Path

from pypdf import PdfReader, __version__, get_configuration, overwrite_configuration
from pypdf.errors import LimitReachedError, PdfReadError
from pypdf.generic import ContentStream, IndirectObject

MARKER = re.compile(rb"\bYAMPDF-\d+-\d{6}\b")
CACHE_INTERVAL = 256
FULL_QPDF_CHECK_MAX_PAGES = 1_000
MAX_TEXT_PAGE_BYTES = 1 << 20


def require(condition, label):
    if not condition:
        raise ValueError(label)


def obj_ref(obj):
    require(isinstance(obj, IndirectObject), "expected an indirect object reference")
    return obj.idnum, obj.generation


def ordered_pages(page_ref, parent_ref, visited, stats, depth=0):
    """Independently verify and traverse the PDF tree, including legacy flat roots."""
    identity = obj_ref(page_ref)
    require(identity not in visited, "page tree contains a cycle or duplicate reference")
    require(depth <= 64, "page tree exceeds the oracle depth limit")
    visited.add(identity)
    node = page_ref.get_object()
    if parent_ref is None:
        require("/Parent" not in node, "root page tree has a parent")
    else:
        require(obj_ref(node.raw_get("/Parent")) == obj_ref(parent_ref), "page tree parent backlink differs")
    stats["depth"] = max(stats["depth"], depth)
    if node["/Type"] == "/Page":
        require(parent_ref is not None, "page tree root is a leaf")
        yield page_ref
        return
    require(node["/Type"] == "/Pages", "page tree contains an invalid node type")
    kids = node["/Kids"]
    require(len(kids) > 0, "page tree has an empty branch")
    stats["maxFanout"] = max(stats["maxFanout"], len(kids))
    stats["internalNodes"] += 1
    actual_count = 0
    for child in kids:
        for page in ordered_pages(child, page_ref, visited, stats, depth + 1):
            actual_count += 1
            yield page
    require(actual_count == int(node["/Count"]), "page tree subtree Count differs")


def page_text(stream):
    remaining = b""
    while chunk := stream.read(64 * 1024):
        *pages, remaining = (remaining + chunk).split(b"\f")
        for page in pages:
            require(len(page) <= MAX_TEXT_PAGE_BYTES, "text oracle page exceeds the byte limit")
            yield page
        require(len(remaining) <= MAX_TEXT_PAGE_BYTES, "text oracle page exceeds the byte limit")
    require(not remaining.strip(), "Poppler output lacks its final page boundary")


def draws_label(reader, stream, name, label):
    operations = ContentStream(stream, reader).operations
    operators = [operator for _, operator in operations]
    fonts = [operands[0] for operands, operator in operations if operator == b"Tf"]
    strings = [operands for operands, operator in operations if operator == b"Tj"]
    return b"BT" in operators and b"ET" in operators and fonts == [name] and strings == [[label]]


def inspect_page(reader, page_ref, registered_field, defaults, expected, poppler_text):
    page = page_ref.get_object()
    number = expected["pageNumber"]
    require(page["/Type"] == "/Page", f"page {number}: expected a leaf page")
    require(
        list(page["/MediaBox"]) == expected["media"]
        and list(page["/CropBox"]) == expected["crop"]
        and page["/Rotate"] == expected["rotation"],
        f"page {number}: geometry or rotation differs",
    )
    if poppler_text is not None:
        require(
            MARKER.findall(poppler_text) == [expected["marker"].encode("ascii")],
            f"page {number}: ordered Poppler marker differs",
        )
    annotations = [item.get_object() for item in page["/Annots"]]
    require(len(annotations) == 2, f"page {number}: expected a link and widget")
    links = [annotation for annotation in annotations if annotation["/Subtype"] == "/Link"]
    widgets = [annotation for annotation in annotations if annotation["/Subtype"] == "/Widget"]
    require(len(links) == len(widgets) == 1, f"page {number}: link or widget missing")
    destination = links[0]["/Dest"]
    require(
        len(destination) == 2 and obj_ref(destination[0]) == obj_ref(page_ref) and destination[1] == "/Fit",
        f"page {number}: explicit link points outside its copied page",
    )
    root_field = registered_field.get_object()
    widget = widgets[0]
    form = expected["field"]
    require(
        obj_ref(widget.raw_get("/P")) == obj_ref(page_ref)
        and obj_ref(widget.raw_get("/Parent")) == obj_ref(registered_field)
        and len(root_field["/Kids"]) == 1
        and obj_ref(root_field["/Kids"][0]) == obj_ref(widget.indirect_reference),
        f"page {number}: widget ownership or field registration differs",
    )
    require(
        root_field["/FT"] == "/Tx"
        and int(root_field.get("/Ff", 0)) == 0
        and root_field["/T"] == form["name"]
        and root_field["/V"] == form["value"]
        and root_field["/DV"] == form["defaultValue"]
        and defaults["/DA"] == form["appearance"]
        and defaults["/DR"]["/Font"][f"/{form['font']}"]["/BaseFont"] == "/Helvetica",
        f"page {number}: editable field, value, or default resources differ",
    )
    font = f"/{form['font']}"
    require(page["/Resources"]["/Font"][font]["/BaseFont"] == "/Helvetica", f"page {number}: page font differs")
    require(
        draws_label(reader, page["/Contents"], font, expected["marker"]),
        f"page {number}: ordered text drawing operations differ",
    )
    appearance = widget["/AP"]["/N"]
    require(
        appearance["/Subtype"] == "/Form"
        and appearance["/Resources"]["/Font"][font]["/BaseFont"] == "/Helvetica"
        and draws_label(reader, appearance, font, form["value"]),
        f"page {number}: widget appearance differs",
    )


def cgroup_peak_bytes():
    try:
        return int(Path("/sys/fs/cgroup/memory.peak").read_text().strip())
    except (OSError, ValueError):
        return None


def inspect(path, expectation_path, count):
    started = time.monotonic()
    qpdf_mode = "--check" if count <= FULL_QPDF_CHECK_MAX_PAGES else "--show-npages"
    checked = subprocess.run(["qpdf", qpdf_mode, path], capture_output=True, check=False, text=True)
    require(checked.returncode == 0, f"qpdf {qpdf_mode} failed ({checked.returncode}): {checked.stderr.strip()[:4096]}")
    if qpdf_mode == "--show-npages":
        require(checked.stdout.strip() == str(count), "qpdf page count differs")
    qpdf_ms = (time.monotonic() - started) * 1_000
    qpdf_peak_rss = resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss

    # Legacy flat Pages/Kids and the AcroForm/Fields array can contain every
    # page. Increase only this parser limit to the exact declared workload.
    array_limit = max(get_configuration().array_maximum_element_count, count)
    overwrite_configuration(array_maximum_element_count=array_limit)
    with open(path, "rb") as source, open(expectation_path, encoding="utf-8") as expectations:
        # Passing a seekable file avoids reading the entire output as a bytes
        # object. Traverse the tree in order and retain only references and
        # the active branch while verifying its leaves.
        reader = PdfReader(source, strict=True)
        catalog = reader.root_object
        page_tree_ref = catalog.raw_get("/Pages")
        page_tree = page_tree_ref.get_object()
        tree_stats = {"depth": 0, "maxFanout": 0, "internalNodes": 0}
        pages = ordered_pages(page_tree_ref, None, set(), tree_stats)
        require("/AcroForm" in catalog, "output has no registered AcroForm")
        form = catalog["/AcroForm"]
        fields = form["/Fields"]
        require(count == int(page_tree["/Count"]) == len(fields), "page or field count differs")
        text_check = subprocess.Popen(
            ["pdftotext", "-layout", path, "-"], stdout=subprocess.PIPE
        ) if qpdf_mode == "--check" else nullcontext()
        with text_check as poppler:
            try:
                texts = page_text(poppler.stdout) if poppler else None
                for number, (page, field) in enumerate(zip(pages, fields, strict=True), start=1):
                    line = expectations.readline()
                    require(bool(line), "expectations ended before the measured page count")
                    expected = json.loads(line)
                    require(expected["pageNumber"] == number, "expectations are out of order")
                    text = next(texts, None) if texts is not None else None
                    if texts is not None:
                        require(text is not None, f"page {number}: no text page from Poppler")
                    inspect_page(reader, page, field, form, expected, text)
                    if number % CACHE_INTERVAL == 0:
                        # Keep the parsed xref, tree references and field list.
                        # Parsed leaf objects are disposable after verification.
                        reader.resolved_objects.clear()
                require(not expectations.readline(), "expectations exceed the measured page count")
                if poppler:
                    require(next(texts, None) is None, "Poppler page count exceeds the measured page count")
                    require(poppler.wait() == 0, "Poppler text extraction failed")
            finally:
                if poppler and poppler.poll() is None:
                    poppler.kill()
    qpdf = subprocess.check_output(["qpdf", "--version"], text=True).splitlines()[0]
    poppler_version = None
    if qpdf_mode == "--check":
        poppler = subprocess.run(["pdftotext", "-v"], capture_output=True, check=True, text=True)
        poppler_version = poppler.stderr.splitlines()[0]
    return {
        "qpdf": qpdf,
        "poppler": poppler_version,
        "textMode": "pypdf-content-stream-and-poppler" if poppler_version else "pypdf-content-stream",
        "pypdf": __version__,
        "qpdfMode": qpdf_mode,
        "qpdfOutput": checked.stdout,
        "qpdfMs": qpdf_ms,
        "qpdfPeakRssKiB": qpdf_peak_rss,
        "pypdfArrayElementLimit": array_limit,
        "verificationMs": (time.monotonic() - started) * 1_000,
        "verificationPeakCgroupBytes": cgroup_peak_bytes(),
        "pagesVerified": count,
        "pageTree": tree_stats,
    }


def run_worker(executable, request_path, output_path, timeout):
    with open(request_path, "rb") as request, tempfile.TemporaryFile() as stdout, tempfile.TemporaryFile() as stderr:
        started = time.monotonic()
        result = subprocess.run(
            [executable], stdin=request, stdout=stdout, stderr=stderr, timeout=timeout, check=False
        )
        worker_ms = (time.monotonic() - started) * 1_000
        stdout.seek(0)
        stderr.seek(0)
        message = stderr.read(4096).decode("utf-8", errors="replace")
        frame = stdout.read(128 * 1024 + 1)
    require(4 <= len(frame) <= 128 * 1024, "worker frame exceeds its receipt bound or is missing")
    header_size = int.from_bytes(frame[:4], "big")
    require(0 < header_size <= 64 * 1024 and len(frame) >= 4 + header_size, "invalid worker frame header length")
    header = json.loads(frame[4:4 + header_size])
    require(result.returncode == 0 and header.get("ok") is True and header.get("kind") == "json",
            f"native worker failed: {header} {message}")
    payload = frame[4 + header_size:]
    require(len(payload) == header["payloadLength"], "worker frame payload length differs")
    require(json.loads(payload) == {"path": output_path}, "worker acknowledged a different output path")
    usage = resource.getrusage(resource.RUSAGE_CHILDREN)
    return {
        "workerMs": worker_ms,
        "workerPeakRssKiB": usage.ru_maxrss,
        "workerCpuMs": (usage.ru_utime + usage.ru_stime) * 1_000,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(dest="mode", required=True)
    oracle = modes.add_parser("verify")
    oracle.add_argument("pdf")
    oracle.add_argument("expectations")
    oracle.add_argument("count", type=int)
    worker = modes.add_parser("merge")
    worker.add_argument("executable")
    worker.add_argument("request")
    worker.add_argument("output")
    worker.add_argument("timeout", type=int)
    args = parser.parse_args()
    try:
        if args.mode == "merge":
            receipt = run_worker(args.executable, args.request, args.output, args.timeout)
        else:
            require(args.count > 0, "oracle count must match a positive admitted workload")
            receipt = inspect(args.pdf, args.expectations, args.count)
    except (OSError, KeyError, ValueError, PdfReadError, LimitReachedError, subprocess.SubprocessError) as error:
        parser.exit(1, f"{error}\n")
    print(json.dumps(receipt))
