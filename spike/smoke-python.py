#!/usr/bin/env python3
"""YamPdf S0 spike — Python consumption smoke via the private worker.

NOT production: no PyPI package, no service. The host spawns the worker per
job with subprocess pipes; stdout carries only PDF bytes.
Run: python3 spike/smoke-python.py  (after node spike/render.mjs)
"""
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HTML = ROOT / ".cache/yampdf/spike/label.html"
if not HTML.exists():
    print("run node spike/render.mjs first", file=sys.stderr)
    sys.exit(2)

job = json.dumps({"htmlPath": str(HTML), "preferCssPageSize": True, "js": False})
t0 = time.perf_counter()
r = subprocess.run(
    ["node", str(ROOT / "spike/worker.mjs")],
    input=job.encode(),
    capture_output=True,
    timeout=60,
)
ms = round((time.perf_counter() - t0) * 1000)
if r.returncode != 0 or not r.stdout.startswith(b"%PDF-"):
    print(f"worker failed ({r.returncode}): {r.stderr.decode()}", file=sys.stderr)
    sys.exit(1)
out = ROOT / ".cache/yampdf/spike/python-smoke.pdf"
out.write_bytes(r.stdout)
print(json.dumps({"ok": True, "bytes": len(r.stdout), "ms": ms, "out": str(out), "python": sys.version.split()[0]}))