# Necessity: this independent structural oracle uses the locked pypdf parser
# inside the one toolbox to read large native PDF outputs.
"""Toolbox-only oracle: Python exposes bounded random access via the pinned pypdf parser."""

import argparse
import json
import re
import subprocess

from pypdf import PdfReader, __version__
from pypdf.generic import IndirectObject

MARKER = re.compile(rb"\bYAMPDF-\d+-\d{6}\b")
CACHE_INTERVAL = 256
MAX_TEXT_PAGE_BYTES = 1 << 20


def require(condition, label):
    if not condition:
        raise ValueError(label)


def obj_ref(obj):
    require(isinstance(obj, IndirectObject), "expected an indirect object reference")
    return obj.idnum, obj.generation


def page_text(stream):
    remaining = b""
    while chunk := stream.read(64 * 1024):
        *pages, remaining = (remaining + chunk).split(b"\f")
        for page in pages:
            require(len(page) <= MAX_TEXT_PAGE_BYTES, "text oracle page exceeds the byte limit")
            yield page
        require(len(remaining) <= MAX_TEXT_PAGE_BYTES, "text oracle page exceeds the byte limit")
    require(not remaining.strip(), "Poppler output lacks its final page boundary")


def inspect_page(page_ref, registered_field, defaults, expected, text):
    page = page_ref.get_object()
    number = expected["pageNumber"]
    require(page["/Type"] == "/Page", f"page {number}: expected a leaf page")
    require(
        list(page["/MediaBox"]) == expected["media"]
        and list(page["/CropBox"]) == expected["crop"]
        and page["/Rotate"] == expected["rotation"],
        f"page {number}: geometry or rotation differs",
    )
    require(
        MARKER.findall(text) == [expected["marker"].encode("ascii")],
        f"page {number}: ordered text marker differs",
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
    appearance = widget["/AP"]["/N"]
    require(
        appearance["/Subtype"] == "/Form"
        and f"({form['value']}) Tj".encode("ascii") in appearance.get_data(),
        f"page {number}: widget appearance differs",
    )


def inspect(path, expectation_path, count):
    checked = subprocess.run(
        ["qpdf", "--check", path], capture_output=True, check=True, text=True
    )
    with open(path, "rb") as source, open(expectation_path, encoding="utf-8") as expectations:
        # Passing a seekable file avoids reading the entire output as a bytes
        # object. The index and both flat reference arrays are count-bounded.
        reader = PdfReader(source, strict=True)
        page_tree = reader.root_object["/Pages"]
        pages = page_tree["/Kids"]
        form = reader.root_object["/AcroForm"]
        fields = form["/Fields"]
        require(count == int(page_tree["/Count"]) == len(pages) == len(fields), "page or field count differs")
        with subprocess.Popen(["pdftotext", "-layout", path, "-"], stdout=subprocess.PIPE) as poppler:
            try:
                texts = page_text(poppler.stdout)
                for number, (page, field) in enumerate(zip(pages, fields), start=1):
                    line = expectations.readline()
                    require(bool(line), "expectations ended before the measured page count")
                    expected = json.loads(line)
                    require(expected["pageNumber"] == number, "expectations are out of order")
                    text = next(texts, None)
                    require(text is not None, f"page {number}: no text page from Poppler")
                    inspect_page(page, field, form, expected, text)
                    if number % CACHE_INTERVAL == 0:
                        # Keep the parsed xref and independent page/field lists.
                        # Parsed leaf objects are disposable after verification.
                        reader.resolved_objects.clear()
                require(not expectations.readline(), "expectations exceed the measured page count")
                require(next(texts, None) is None, "Poppler page count exceeds the measured page count")
                require(poppler.wait() == 0, "Poppler text extraction failed")
            finally:
                if poppler.poll() is None:
                    poppler.kill()
    qpdf = subprocess.check_output(["qpdf", "--version"], text=True).splitlines()[0]
    poppler = subprocess.run(["pdftotext", "-v"], capture_output=True, check=True, text=True)
    return {
        "qpdf": qpdf,
        "poppler": poppler.stderr.splitlines()[0],
        "pypdf": __version__,
        "qpdfCheck": checked.stdout,
        "pagesVerified": count,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf")
    parser.add_argument("expectations")
    parser.add_argument("count", type=int)
    args = parser.parse_args()
    require(0 < args.count <= 150_000, "oracle count is outside the declared stress range")
    print(json.dumps(inspect(args.pdf, args.expectations, args.count)))
