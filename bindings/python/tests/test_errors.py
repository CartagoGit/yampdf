"""The codes a caller may rely on — Python binding.

The contract (docs/planning/03-api-contract.md) states ONE table: the same
failure carries the same code in every language. This suite proves the
Python half of it against the REAL worker path — a real process that really
sleeps, really cannot be started, really fails. Nothing is mocked, because
a mocked spawn proves nothing about what a caller sees.

The three rows below are the SAME rows, with the SAME names, that
bindings/ts/test/errors.spec.ts and the PHP contract suite prove. The names
are the join: 'timeout', 'cannot-be-started' and 'failed-after-start' mean
the same failure in all three languages.

Run: python3 bindings/python/tests/test_errors.py
"""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(os.path.abspath(__file__)).parents[3]
sys.path.insert(0, str(ROOT / "bindings" / "python" / "src"))
import yampdf  # noqa: E402
from yampdf.client import YamPdfError  # noqa: E402

JOB = {"html": "<p>x</p>", "size": "A5"}


def _worker(path: str, body: str, mode: int = 0o755) -> str:
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(body)
    os.chmod(path, mode)
    return path


class SharedErrorTable(unittest.TestCase):
    """The same rows, with the same names, as the other two languages."""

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

    def test_timeout_is_render_timeout(self) -> None:
        # A worker that ran out of time is a TIMEOUT. Before the fix the
        # TimeoutExpired escaped as a raw subprocess.TimeoutExpired, so a
        # caller catching YamPdfError to handle a timeout never saw it.
        worker = _worker(os.path.join(self._dir, "sleeping"), "#!/bin/sh\nsleep 30\n")
        self.assertEqual(self._code_of(worker, 0.5), "RENDER_TIMEOUT")

    def test_cannot_be_started_is_engine_unavailable(self) -> None:
        # The worker is there but cannot be started: the binary is missing
        # (FileNotFoundError) or it cannot be executed (PermissionError).
        # The core's own rule maps a spawn failure to ENGINE_UNAVAILABLE,
        # and TypeScript and PHP already answered that way for this very
        # failure — so the code must be EXACTLY that one.
        missing = _worker(
            os.path.join(self._dir, "no-interpreter"),
            "#!/nonexistent/interpreter\nexit 0\n",
        )
        self.assertEqual(self._code_of(missing, 5.0), "ENGINE_UNAVAILABLE")

        unexecutable = _worker(
            os.path.join(self._dir, "not-executable"),
            "#!/bin/sh\nexit 0\n",
            mode=0o644,
        )
        self.assertEqual(self._code_of(unexecutable, 5.0), "ENGINE_UNAVAILABLE")

    def test_failed_after_start_is_io_error(self) -> None:
        # The worker started and then refused: the transport worked and the
        # job failed. That is a broken transport, not an unavailable engine
        # and not a timeout.
        worker = _worker(os.path.join(self._dir, "failing"), "#!/bin/sh\nexit 3\n")
        self.assertEqual(self._code_of(worker, 5.0), "IO_ERROR")

    def test_a_permission_error_is_never_a_raw_exception(self) -> None:
        # Before the fix a PermissionError escaped as a native Python
        # exception, so a caller catching YamPdfError never saw it. Every
        # failure the binding raises must be a YamPdfError.
        unexecutable = _worker(
            os.path.join(self._dir, "not-executable-2"),
            "#!/bin/sh\nexit 0\n",
            mode=0o644,
        )
        os.environ["YAMPDF_WORKER"] = unexecutable
        try:
            yampdf.render(JOB, timeout=5.0)
        except YamPdfError:
            pass
        except (OSError, subprocess.SubprocessError) as e:
            self.fail(f"the failure escaped as a raw {type(e).__name__}")
        else:
            self.fail("the call did not fail")

    def test_the_cause_and_the_operation_are_never_lost(self) -> None:
        os.environ["YAMPDF_WORKER"] = _worker(
            os.path.join(self._dir, "sleeping-2"), "#!/bin/sh\nsleep 30\n"
        )
        with self.assertRaises(YamPdfError) as caught:
            yampdf.render(JOB, timeout=0.5)
        self.assertIsInstance(
            caught.exception.__cause__,
            subprocess.TimeoutExpired,
            "the raised error must keep the original timeout as its cause",
        )
        self.assertEqual(caught.exception.operation, "worker")
        self.assertTrue(caught.exception.message)


if __name__ == "__main__":
    unittest.main()
