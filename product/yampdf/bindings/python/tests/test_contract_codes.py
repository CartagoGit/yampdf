"""The shared error table — Python binding.

The contract (docs/planning/03-api-contract.md) states ONE table: the same
failure carries the same code in every language. This suite proves the
Python half of it, so the agreement between the three bindings is CHECKED
rather than asserted.

The rows are the SAME rows, with the SAME names, that
bindings/ts/test/contract-codes.spec.ts and the PHP contract suite prove:
'timeout', 'cannot-be-started' and 'failed-after-start'. The names are the
join between the three languages.

Run: python3 product/yampdf/bindings/python/tests/test_contract_codes.py
"""
import errno
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(os.path.abspath(__file__)).parents[3]
sys.path.insert(0, str(ROOT / "bindings" / "python" / "src"))
import yampdf  # noqa: E402
from yampdf import client
from yampdf.client import YamPdfError  # noqa: E402

JOB = {"html": "<p>x</p>", "size": "A5"}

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


def _worker(path: Path, body: str, mode: int = 0o755) -> str:
    path.write_text(body, encoding="utf-8")
    path.chmod(mode)
    return str(path)


class SharedErrorTable(unittest.TestCase):
    """The binding maps real worker failures onto the contract table."""

    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory(prefix="yampdf-contract-codes-")
        self._dir = Path(self._temp_dir.name)
        self._before = os.environ.get("YAMPDF_WORKER")

    def tearDown(self) -> None:
        if self._before is None:
            os.environ.pop("YAMPDF_WORKER", None)
        else:
            os.environ["YAMPDF_WORKER"] = self._before
        self._temp_dir.cleanup()

    def _failure_from(self, worker: str, timeout: float) -> YamPdfError:
        os.environ["YAMPDF_WORKER"] = worker
        with self.assertRaises(YamPdfError) as caught:
            yampdf.render(JOB, timeout=timeout)
        return caught.exception

    def test_every_declared_row_has_the_exact_code(self) -> None:
        for row, code in SHARED_ROWS:
            self.assertIn(code, DECLARED_CODES, f"{row} -> {code} must be declared")

    def test_timeout_is_render_timeout(self) -> None:
        worker = _worker(self._dir / "sleeping", "#!/bin/sh\nsleep 30\n")
        error = self._failure_from(worker, 0.5)
        self.assertEqual(error.code, "RENDER_TIMEOUT")
        self.assertEqual(error.operation, "worker")
        self.assertIsInstance(error.__cause__, subprocess.TimeoutExpired)

    def test_cannot_be_started_is_engine_unavailable(self) -> None:
        worker = _worker(
            self._dir / "not-executable",
            "#!/bin/sh\nexit 0\n",
            mode=0o644,
        )
        error = self._failure_from(worker, 5.0)
        self.assertEqual(error.code, "ENGINE_UNAVAILABLE")
        self.assertIsInstance(error.__cause__, PermissionError)

    def test_relative_override_is_resolved_before_the_worker_cwd_changes(self) -> None:
        worker = _worker(self._dir / "native worker [local]", "#!/bin/sh\nexit 3\n")
        original = os.getcwd()
        try:
            os.chdir(self._dir)
            error = self._failure_from(Path(worker).name, 5.0)
        finally:
            os.chdir(original)
        self.assertEqual(error.code, "IO_ERROR")
        self.assertIn("worker exit 3", error.message)

    def test_invalid_override_never_falls_back_to_a_discovered_worker(self) -> None:
        fallback = self._dir / "discoverable"
        _worker(fallback, "#!/bin/sh\nexit 3\n")
        with patch.object(client, "_COMPILED_WORKER", fallback):
            error = self._failure_from(str(self._dir / "missing"), 5.0)
        self.assertEqual(error.code, "ENGINE_UNAVAILABLE")
        self.assertIn("YAMPDF_WORKER", error.message)

    def test_other_os_launch_errors_are_engine_unavailable(self) -> None:
        worker = _worker(self._dir / "native", "#!/bin/sh\nexit 0\n")
        operating_system_error = OSError(errno.ENOEXEC, "exec format error")
        with patch.object(client.subprocess, "run", side_effect=operating_system_error):
            error = self._failure_from(worker, 5.0)
        self.assertEqual(error.code, "ENGINE_UNAVAILABLE")
        self.assertIs(error.__cause__, operating_system_error)

    def test_failed_after_start_is_io_error(self) -> None:
        worker = _worker(self._dir / "failing", "#!/bin/sh\nexit 3\n")
        error = self._failure_from(worker, 5.0)
        self.assertEqual(error.code, "IO_ERROR")
        self.assertIn("worker exit 3", error.message)


if __name__ == "__main__":
    unittest.main()
