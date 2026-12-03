#!/usr/bin/env python3
"""YamPdf Python consumption smoke via the private worker.

NECESSITY EXCEPTION (policy §3.1): this file is Python on purpose — it
exercises the Python runtime as a consumer, which TypeScript cannot do.
NOT production: no PyPI package, no service. The host spawns the worker per
job with subprocess pipes; stdout carries only PDF bytes.
Run: python3 tools/scripts/spike/smoke-python.py  (after render.script.ts)
"""
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent.parent
HTML = ROOT / ".cache/yampdf/spike/label.html"
if not HTML.exists():
    print("run bun tools/scripts/spike/render.script.ts first", file=sys.stderr)
    sys.exit(2)

job = json.dumps({"htmlPath": str(HTML), "preferCssPageSize": True, "js": False})
t0 = time.perf_counter()
# Bun runs the TS worker natively (owner toolchain).
r = subprocess.run(
    ["bun", str(ROOT / "tools/scripts/spike/worker.script.ts")],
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