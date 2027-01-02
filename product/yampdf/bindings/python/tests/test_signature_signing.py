"""Typed alias-only signing adapter contract; fake worker, no private keys."""
import base64
import json
import os
import struct
import sys
import tempfile
import unittest
from unittest.mock import patch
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
        self.env_capture = Path(self.temp.name) / "env.json"
        self.worker.write_text('''#!/usr/bin/env python3
import json, os, struct, sys
line = sys.stdin.readline()
open(__CAPTURE__, "w").write(line)
open(__CWD_CAPTURE__, "w").write(os.getcwd())
keys = ("YAMPDF_TEST_UNRELATED_PARENT", "NODE_OPTIONS", "GITHUB_TOKEN", "PATH", "YAMPDF_SIGNER_CONFIG", "YAMPDF_OFFLINE", "YAMPDF_HOME")
open(__ENV_CAPTURE__, "w").write(json.dumps({key: key in os.environ for key in keys}))
if json.loads(line).get("signerAlias") == "missing":
    header = {"ok": False, "code": "SECURITY_POLICY", "operation": "signPdf", "message": "signer alias is not authorized", "payloadLength": 0}
    payload = b""
else:
    payload = b"%PDF-signed"
    header = {"ok": True, "kind": "pdf", "payloadLength": len(payload)}
encoded = json.dumps(header, separators=(",", ":")).encode()
sys.stdout.buffer.write(struct.pack(">I", len(encoded)) + encoded + payload)
'''.replace("__CAPTURE__", repr(str(self.capture)))
                .replace("__CWD_CAPTURE__", repr(str(self.cwd_capture)))
                .replace("__ENV_CAPTURE__", repr(str(self.env_capture))), encoding="utf-8")
        self.worker.chmod(0o755)
        environment = {
            "YAMPDF_WORKER": str(self.worker),
            "YAMPDF_SIGNER_CONFIG": "/synthetic/config.json",
            "YAMPDF_TEST_UNRELATED_PARENT": "synthetic-marker",
            "NODE_OPTIONS": "synthetic-marker",
            "GITHUB_TOKEN": "synthetic-marker",
            "YAMPDF_OFFLINE": "1",
        }
        self.old = {name: os.environ.get(name) for name in environment}
        os.environ.update(environment)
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

    def test_worker_environment_follows_the_top_level_operation(self):
        yampdf.sign_pdf("source.pdf", "operator")
        self.assertEqual(json.loads(self.env_capture.read_text(encoding="utf-8")), {
            "YAMPDF_TEST_UNRELATED_PARENT": False, "NODE_OPTIONS": False, "GITHUB_TOKEN": False,
            "PATH": True, "YAMPDF_SIGNER_CONFIG": True, "YAMPDF_OFFLINE": True, "YAMPDF_HOME": True,
        })
        yampdf.render_job({"contractVersion": 0, "operation": "render", "content": {"operation": "signPdf"}})
        self.assertFalse(json.loads(self.env_capture.read_text(encoding="utf-8"))["YAMPDF_SIGNER_CONFIG"])

    def test_installed_binding_does_not_synthesize_a_source_engine_home(self):
        from yampdf import client
        with patch.object(client, "_SOURCE_LAYOUT", False), patch.object(client, "_WORKING_DIRECTORY", client._ROOT), patch.dict(os.environ):
            os.environ.pop("YAMPDF_HOME", None)
            yampdf.render_job({"contractVersion": 0, "operation": "render", "html": "<p>installed</p>"})
            self.assertFalse(json.loads(self.env_capture.read_text(encoding="utf-8"))["YAMPDF_HOME"])
            os.environ["YAMPDF_HOME"] = "/explicit/legacy/home"
            yampdf.render_job({"contractVersion": 0, "operation": "render", "html": "<p>explicit</p>"})
            self.assertTrue(json.loads(self.env_capture.read_text(encoding="utf-8"))["YAMPDF_HOME"])

    def test_render_job_operations_are_validated_before_worker_transport(self):
        fixture = PRODUCT / "core/contract/fixtures/render-job-operations.json"
        operations = json.loads(fixture.read_text(encoding="utf-8"))
        for job in operations["invalid"]:
            with self.subTest(job=job):
                with self.assertRaises(yampdf.YamPdfError) as caught:
                    yampdf.render_job(job)
                self.assertEqual(caught.exception.code, "INVALID_INPUT")
                self.assertFalse(self.capture.exists())
        for job in operations["valid"]:
            with self.subTest(job=job):
                self.assertEqual(yampdf.render_job(job), b"%PDF-signed")
                self.assertEqual(json.loads(self.capture.read_text(encoding="utf-8")), job)

    def test_worker_authorization_error_keeps_shared_diagnostic(self):
        with self.assertRaises(yampdf.YamPdfError) as caught:
            yampdf.sign_pdf("source.pdf", "missing")
        self.assertEqual((caught.exception.code, caught.exception.operation, caught.exception.message), ("SECURITY_POLICY", "signPdf", "signer alias is not authorized"))


if __name__ == "__main__":
    unittest.main()
