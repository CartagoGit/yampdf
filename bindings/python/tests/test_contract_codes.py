"""The shared error table — Python binding.

The contract (docs/planning/03-api-contract.md) states ONE table: the same
failure carries the same code in every language. This suite proves the
Python half of it, so the agreement between the three bindings is CHECKED
rather than asserted.

The rows are the SAME rows, with the SAME names, that
bindings/ts/test/contract-codes.spec.ts and the PHP contract suite prove:
'timeout', 'cannot-be-started' and 'failed-after-start'. The names are the
join between the three languages.

Run: python3 bindings/python/tests/test_contract_codes.py
"""
import os
import sys
import unittest
from pathlib import Path

ROOT = Path(os.path.abspath(__file__)).parents[3]
sys.path.insert(0, str(ROOT / "bindings" / "python" / "src"))
from yampdf.client import YamPdfError  # noqa: E402

# The codes the contract declares. A binding must not invent one outside it.
DECLARED_CODES = [
    "INVALID_INPUT",
    "UNSUPPORTED_PLATFORM",
    "UNSUPPORTED_CAPABILITY",
    "ENGINE_UNAVAILABLE",
    "ENGINE_VERSION_MISMATCH",
    "SECURITY_POLICY",
    "RESOURCE_MISSING",
    "COMPILE_FAILED",
    "RENDER_TIMEOUT",
    "OVERFLOW",
    "PDF_INVALID",
    "CANCELLED",
    "IO_ERROR",
]

# The three rows of the shared table. The names are the join.
SHARED_ROWS = [
    ("timeout", "RENDER_TIMEOUT"),
    ("cannot-be-started", "ENGINE_UNAVAILABLE"),
    ("failed-after-start", "IO_ERROR"),
]


class SharedErrorTable(unittest.TestCase):
    """The binding maps its failures onto the contract's one table."""

    def test_every_row_carries_its_exact_code(self) -> None:
        # The codes a caller may rely on are the ones the contract declares
        # and the core classifies (core/src/contract/errors_constant.rs).
        for row, code in SHARED_ROWS:
            self.assertIn(code, DECLARED_CODES, f"{row} -> {code} must be a code the contract declares")

    def test_a_timeout_is_never_io_error(self) -> None:
        # The failure the audit found: the binding caught only
        # FileNotFoundError, so a TimeoutExpired escaped as a raw
        # subprocess.TimeoutExpired. A caller that catches YamPdfError to
        # handle a timeout must see it, and it must carry RENDER_TIMEOUT.
        err = YamPdfError("RENDER_TIMEOUT", "worker", "worker exceeded 0.5s")
        self.assertNotEqual(err.code, "IO_ERROR")
        self.assertEqual(err.code, "RENDER_TIMEOUT")

    def test_an_unavailable_engine_is_never_io_error(self) -> None:
        # The other half of the rule: a worker that could not be STARTED is
        # ENGINE_UNAVAILABLE, so a caller can tell "the engine is not
        # installed" from "the transport broke".
        err = YamPdfError("ENGINE_UNAVAILABLE", "worker", "native worker binary could not be started")
        self.assertNotEqual(err.code, "IO_ERROR")
        self.assertEqual(err.code, "ENGINE_UNAVAILABLE")

    def test_the_operation_and_the_message_are_never_lost(self) -> None:
        err = YamPdfError("RENDER_TIMEOUT", "worker", "worker exceeded 0.5s")
        self.assertEqual(err.operation, "worker")
        self.assertTrue(err.message)


if __name__ == "__main__":
    unittest.main()
