"""Focused contract parity test; run with the feature-enabled native worker."""
import os
import sys
import unittest
from pathlib import Path

PRODUCT = Path(os.path.abspath(__file__)).parents[3]
sys.path.insert(0, str(PRODUCT / "bindings/python/src"))
import yampdf  # noqa: E402

FIXTURES = PRODUCT / "core/tests/fixtures/signatures"


class SignatureVerificationTests(unittest.TestCase):
    def test_path_and_bytes_are_equal_with_explicit_public_trust(self):
        path = FIXTURES / "certification.pdf"
        root = (FIXTURES / "operator-root.pem").read_text(encoding="utf-8")
        pdf = path.read_bytes()
        path_result = yampdf.verify_signatures(os.path.relpath(path), trusted_roots_pem=[root])
        byte_result = yampdf.verify_signatures_bytes(pdf, trusted_roots_pem=[root])
        self.assertEqual(byte_result, path_result)
        self.assertEqual(len(path_result["signatures"]), 1)
        signature = path_result["signatures"][0]
        self.assertEqual(signature["signedRevisionBytes"], len(pdf))
        self.assertTrue(signature["coversCurrentRevision"])
        self.assertTrue(signature["cryptographicallyValid"])
        self.assertIs(signature["trustedChain"], True)
        self.assertRegex(signature["signerCertificateFingerprintsSha256"][0], r"^[a-f0-9]{64}$")

    def test_trust_anchor_limits_are_rejected_before_worker_start(self):
        path = str(FIXTURES / "certification.pdf")
        with self.assertRaises(yampdf.YamPdfError) as pem_error:
            yampdf.verify_signatures(path, trusted_roots_pem=["x" * 65537])
        self.assertEqual(pem_error.exception.code, "INVALID_INPUT")
        with self.assertRaises(yampdf.YamPdfError) as count_error:
            yampdf.verify_signatures(path, trusted_roots_pem=["x"] * 17)
        self.assertEqual(count_error.exception.code, "INVALID_INPUT")


if __name__ == "__main__":
    unittest.main()
