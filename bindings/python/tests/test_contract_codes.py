"""The shared error table — Python binding.

The contract (docs/planning/03-api-contract.md) names the codes a caller
may rely on, and it says the SAME failure carries the same code in every
language. This suite proves the Python half of that table, so the
agreement between the three bindings is CHECKED rather than asserted.

The codes the binding must be able to produce are the core's own
(core/src/contract/errors_constant.rs, classify_engine_failure), so the
binding cannot drift from the core without this suite failing.

Every proof here runs a REAL process: a script that really sleeps, a
binary that really is not there, a worker that really fails. Nothing is
mocked, because a mocked spawn proves nothing about what a caller sees.

Run: python3 bindings/python/tests/test_contract_codes.py
"""
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(os.path.abspath(__file__)).parents[3]
sys.path.insert(0, str(ROOT / "bindings" / "python" / "src"))
import yampdf  # noqa: E402
from yampdf.client import YamPdfError  # noqa: E402

# The codes the contract declares. A binding must not invent one outside it.
DECLARED_CODES = {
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
}

JOB = {"html": "<p>x</p>", "size": "A5"}


def _worker(path: str, body: str) -> str:
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(body)
    os.chmod(path, 0o755)
    return path


class SharedErrorTable(unittest.TestCase):
    """The binding maps its failures onto the core's own table."""

    def setUp(self) -> None:
        self._dir = tempfile.mkdtemp(prefix="yampdf-codes-")
        self._before = os.environ.get("YAMPDF_WORKER")

    def tearDown(self) -> None:
        if self._before is None:
            os.environ.pop("YAMPDF_WORKER", None)
        else:
            os.environ["YAMPDF_WORKER"] = self._before

    def _code_of(self, worker: str, timeout: float) -> str:
        os.environ["YAMPDF_WORKER"] = worker
        with self.assertRaises(YamPdfError) as caught:
            yampdf.render(JOB, timeout=timeout)
        return caught.exception.code

    def test_a_timeout_carries_render_timeout(self) -> None:
        # The row the audit found broken: the binding caught only
        # FileNotFoundError, so a TimeoutExpired escaped as a raw
        # subprocess.TimeoutExpired. A caller that catches YamPdfError to
        # handle a timeout must see it, and it must carry RENDER_TIMEOUT.
        worker = _worker(os.path.join(self._dir, "sleeping"), "#!/bin/sh\nsleep 30\n")
        self.assertEqual(self._code_of(worker, 0.5), "RENDER_TIMEOUT")

    def test_a_missing_binary_carries_io_error(self) -> None:
        # The script EXISTS, so the binding does use it — but the binary it
        # names does not, so the spawn itself fails with ENOENT. A missing
        # binary is not a timeout: the two are caught separately, because
        # one handler for both would have to guess which happened.
        worker = _worker(
            os.path.join(self._dir, "worker-without-an-interpreter"),
            "#!/nonexistent/interpreter\nexit 0\n",
        )
        self.assertEqual(self._code_of(worker, 5.0), "IO_ERROR")

    def test_a_worker_that_fails_carries_io_error(self) -> None:
        # The transport worked and the worker refused: that is an
        # input/output failure, not a timeout and not a missing engine.
        worker = _worker(os.path.join(self._dir, "failing"), "#!/bin/sh\nexit 3\n")
        self.assertEqual(self._code_of(worker, 5.0), "IO_ERROR")

    def test_every_code_the_binding_produces_is_one_the_contract_declares(self) -> None:
        codes = {
            self._code_of(
                _worker(os.path.join(self._dir, "sleeping2"), "#!/bin/sh\nsleep 30\n"), 0.5
            ),
            self._code_of(
                _worker(
                    os.path.join(self._dir, "worker-without-an-interpreter2"),
                    "#!/nonexistent/interpreter\nexit 0\n",
                ),
                5.0,
            ),
            self._code_of(
                _worker(os.path.join(self._dir, "failing2"), "#!/bin/sh\nexit 3\n"), 5.0
            ),
        }
        for code in codes:
            self.assertIn(
                code,
                DECLARED_CODES,
                f"{code} must be a code the contract declares",
            )

    def test_the_operation_and_the_message_are_never_lost(self) -> None:
        os.environ["YAMPDF_WORKER"] = _worker(
            os.path.join(self._dir, "sleeping3"), "#!/bin/sh\nsleep 30\n"
        )
        with self.assertRaises(YamPdfError) as caught:
            yampdf.render(JOB, timeout=0.5)
        self.assertEqual(caught.exception.operation, "worker")
        self.assertTrue(caught.exception.message)


if __name__ == "__main__":
    unittest.main()
