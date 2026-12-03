#!/usr/bin/env python3
# YamPdf imposition helper (roadmap S4) — documented necessity exception to the
# TS+Bun tools convention (PROJECT-POLICY §3.1): pypdf page placement runs in
# the ONE toolbox image; the Rust compose_service mirrors these semantics
# in-process (lopdf). Kept as the documented reference + toolbox exercise.
# Row-major shelf layout: pages placed left-to-right, top-to-bottom, new sheet
# when the row or the sheet is full. NO implicit scaling: a page larger than
# the usable sheet area exits 3 (OVERFLOW) with a machine-readable diagnostic.
# Usage: impose.script.py <sheet_w_pt> <sheet_h_pt> <margin_pt> <gap_pt>
#                         <out.pdf> <in1.pdf> [in2.pdf ...]
import json
import sys

from pypdf import PdfReader, PdfWriter
from pypdf.generic import RectangleObject


def fail(code: int, message: str) -> None:
    print(json.dumps({"error": message}), file=sys.stderr)
    sys.exit(code)


def main() -> None:
    if len(sys.argv) < 7:
        fail(2, "usage: impose.script.py sheet_w sheet_h margin gap out.pdf in1.pdf [in2.pdf ...]")
    sheet_w, sheet_h, margin, gap = map(float, sys.argv[1:5])
    out_path, inputs = sys.argv[5], sys.argv[6:]
    if sheet_w <= 0 or sheet_h <= 0 or margin < 0 or gap < 0:
        fail(2, "sheet dimensions must be positive; margin/gap non-negative")
    usable_w, usable_h = sheet_w - 2 * margin, sheet_h - 2 * margin
    if usable_w <= 0 or usable_h <= 0:
        fail(2, "margin leaves no usable sheet area")
    # Fit tolerance: 0.3mm absorbs pt<->mm rounding between declared sheet
    # sizes and engine-produced MediaBoxes (Chrome A4 = 210.23mm); NOT a
    # scaling allowance — content is never resized, at worst a sub-tolerance
    # edge clip at the sheet edge.
    tol = 0.3 * 72 / 25.4

    writer = PdfWriter()
    sheet = None
    x = margin
    y_top = sheet_h - margin  # top edge of the current row (PDF y grows up)
    row_h = 0.0
    placements = []

    for path in inputs:
        try:
            reader = PdfReader(path)
        except Exception as e:  # noqa: BLE001 - surfaced as PDF_INVALID upstream
            fail(4, f"not a readable PDF: {path}: {e}")
        for page_index, page in enumerate(reader.pages):
            box = page.mediabox
            w, h = float(box.width), float(box.height)
            if w > usable_w + tol or h > usable_h + tol:
                fail(3, f"OVERFLOW: page {page_index + 1} of {path} is {w:.2f}x{h:.2f}pt, "
                        f"usable sheet area is {usable_w:.2f}x{usable_h:.2f}pt; no implicit scaling")
            # New row when this page does not fit horizontally.
            if x > margin and x + w > sheet_w - margin + tol:
                y_top -= row_h + gap
                x = margin
                row_h = 0.0
            # New sheet when this page does not fit vertically.
            if sheet is None or y_top - h < margin - tol:
                sheet = writer.add_blank_page(width=sheet_w, height=sheet_h)
                x = margin
                y_top = sheet_h - margin
                row_h = 0.0
            y_bottom = y_top - h
            sheet.merge_translated_page(page, x - float(box.left), y_bottom - float(box.bottom))
            placements.append({"input": path, "page": page_index + 1,
                               "sheet": len(writer.pages),
                               "xPt": round(x, 3), "yPt": round(y_bottom, 3)})
            x += w + gap
            row_h = max(row_h, h)

    if sheet is None:
        fail(2, "no input pages")
    with open(out_path, "wb") as f:
        writer.write(f)
    print(json.dumps({"sheets": len(writer.pages), "placements": placements}))


if __name__ == "__main__":
    main()