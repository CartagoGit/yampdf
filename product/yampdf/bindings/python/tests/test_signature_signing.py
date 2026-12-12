"""Typed alias-only signing adapter contract; fake worker, no private keys."""
import base64
import json
import os
import struct
import sys
import tempfile
import unittest
from pathlib import Path

PRODUCT = Path(os.path.abspath(__file__)).parents[3]
sys.path.insert(0, str(PRODUCT / "bindings/python/src"))
import yampdf  # noqa: E402


class SignatureSigningAdapterTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="yampdf-sign-adapter-")
        self.addCleanup(self.temp.cleanup)
        self.worker = Path(self.temp.name) / "worker.py"
        self.capture = Path(self.temp.name) / "request.json"
        self.cwd_capture = Path(self.temp.name) / "cwd.txt"
        self.worker.write_text('''#!/usr/bin/env python3
import json, os, struct, sys
line = sys.stdin.readline()
open(os.environ["YAMPDF_CAPTURE"], "w").write(line)
open(os.environ["YAMPDF_CWD_CAPTURE"], "w").write(os.getcwd())
if os.environ.get("YAMPDF_FAKE_FAILURE") == "1":
    header = {"ok": False, "code": "SECURITY_POLICY", "operation": "signPdf", "message": "signer alias is not authorized", "payloadLength": 0}
    payload = b""
else:
    payload = b"%PDF-signed"
    header = {"ok": True, "kind": "pdf", "payloadLength": len(payload)}
encoded = json.dumps(header, separators=(",", ":")).encode()
sys.stdout.buffer.write(struct.pack(">I", len(encoded)) + encoded + payload)
''', encoding="utf-8")
        self.worker.chmod(0o755)
        self.old = {name: os.environ.get(name) for name in ("YAMPDF_WORKER", "YAMPDF_CAPTURE", "YAMPDF_FAKE_FAILURE", "YAMPDF_CWD_CAPTURE")}
        os.environ["YAMPDF_WORKER"] = str(self.worker)
        os.environ["YAMPDF_CAPTURE"] = str(self.capture)
        os.environ["YAMPDF_CWD_CAPTURE"] = str(self.cwd_capture)
        os.environ.pop("YAMPDF_FAKE_FAILURE", None)
        self.addCleanup(self._restore_env)

    def _restore_env(self):
        for name, value in self.old.items():
            if value is None:
                os.environ.pop(name, None)
            else:
                os.environ[name] = value

    def test_path_and_bytes_jobs_are_alias_only_and_return_pdf(self):
        self.assertEqual(yampdf.sign_pdf("source.pdf", "operator", signature_kind="approval", certifier_alias="product", output_path="signed.pdf", overwrite=True), b"%PDF-signed")
        path_job = json.loads(self.capture.read_text(encoding="utf-8"))
        self.assertEqual(path_job, {"contractVersion": 0, "operation": "signPdf", "inputs": ["source.pdf"], "signatureKind": "approval", "signerAlias": "operator", "certifierAlias": "product", "outputPath": "signed.pdf", "overwrite": True})

        self.assertEqual(yampdf.sign_pdf_bytes(bytearray(b"%PDF"), "operator", output_path="signed-bytes.pdf"), b"%PDF-signed")
        self.assertEqual(self.cwd_capture.read_text(encoding="utf-8"), os.getcwd())
        byte_job = json.loads(self.capture.read_text(encoding="utf-8"))
        self.assertEqual(byte_job["bytesBase64"], base64.b64encode(b"%PDF").decode("ascii"))
        self.assertEqual(byte_job["signerAlias"], "operator")
        self.assertEqual((byte_job["outputPath"], byte_job["overwrite"]), ("signed-bytes.pdf", False))
        self.assertFalse(any("private" in key.lower() or "config" in key.lower() for key in byte_job))

    def test_worker_authorization_error_keeps_shared_diagnostic(self):
        os.environ["YAMPDF_FAKE_FAILURE"] = "1"
        with self.assertRaises(yampdf.YamPdfError) as caught:
            yampdf.sign_pdf("source.pdf", "missing")
        self.assertEqual((caught.exception.code, caught.exception.operation, caught.exception.message), ("SECURITY_POLICY", "signPdf", "signer alias is not authorized"))


if __name__ == "__main__":
    unittest.main()
