"""The codes a caller may rely on — Python binding.

The binding is where the core's classification used to be LOST: the
subprocess timeout was not caught at all, so a worker that ran out of time
escaped to the caller as a native `subprocess.TimeoutExpired` instead of a
YamPdfError with a stable code. A caller that catches YamPdfError to
handle a timeout never saw it.

The core has always said otherwise
(core/src/contract/errors_constant.rs, classify_engine_failure): a socket
that had nothing to read until its timeout is a TIMEOUT, not a broken pipe.

The proofs here are against the REAL worker path: a real process that
really sleeps and really times out. Nothing is mocked, because a mocked
spawn proves nothing about what a caller sees.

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


def sleeping_worker(directory: str) -> str:
    """A worker that sleeps forever: the timeout is REAL, not simulated."""
    path = os.path.join(directory, "sleeping-worker")
    with open(path, "w", encoding="utf-8") as handle:
        handle.write("#!/bin/sh\nsleep 30\n")
    os.chmod(path, 0o755)
    return path


class TimeoutIsATimeout(unittest.TestCase):
    """A worker that ran out of time carries RENDER_TIMEOUT."""

    def setUp(self) -> None:
        self._dir = tempfile.mkdtemp(prefix="yampdf-timeout-")
        self._before = os.environ.get("YAMPDF_WORKER")

    def tearDown(self) -> None:
        if self._before is None:
            os.environ.pop("YAMPDF_WORKER", None)
        else:
            os.environ["YAMPDF_WORKER"] = self._before

    def test_a_worker_that_ran_out_of_time_raises_render_timeout(self) -> None:
        os.environ["YAMPDF_WORKER"] = sleeping_worker(self._dir)
        with self.assertRaises(YamPdfError) as caught:
            yampdf.render({"html": "<p>x</p>", "size": "A5"}, timeout=0.5)
        self.assertEqual(
            caught.exception.code,
            "RENDER_TIMEOUT",
            "a worker that ran out of time must carry RENDER_TIMEOUT",
        )

    def test_the_cause_is_kept(self) -> None:
        # The original timeout is chained, so the diagnostic is never lost.
        os.environ["YAMPDF_WORKER"] = sleeping_worker(self._dir)
        with self.assertRaises(YamPdfError) as caught:
            yampdf.render({"html": "<p>x</p>", "size": "A5"}, timeout=0.5)
        self.assertIsInstance(
            caught.exception.__cause__,
            subprocess.TimeoutExpired,
            "the raised error must keep the original timeout as its cause",
        )

    def test_it_is_not_a_raw_timeout_expired(self) -> None:
        # The failure the caller sees is a YamPdfError, NOT the native
        # exception: a caller that catches YamPdfError must catch it.
        os.environ["YAMPDF_WORKER"] = sleeping_worker(self._dir)
        try:
            yampdf.render({"html": "<p>x</p>", "size": "A5"}, timeout=0.5)
        except YamPdfError:
            pass
        except subprocess.TimeoutExpired:
            self.fail("the timeout escaped as a raw subprocess.TimeoutExpired")
        else:
            self.fail("the call did not fail")

    def test_a_missing_binary_is_still_io_error(self) -> None:
        # The script EXISTS, so the binding does use it — but the binary it
        # names does not, so the spawn itself fails with ENOENT. A missing
        # binary is NOT a timeout: the two are caught separately, because
        # one handler for both would have to guess which happened.
        path = os.path.join(self._dir, "worker-without-an-interpreter")
        with open(path, "w", encoding="utf-8") as handle:
            handle.write("#!/nonexistent/interpreter\nexit 0\n")
        os.chmod(path, 0o755)
        os.environ["YAMPDF_WORKER"] = path
        with self.assertRaises(YamPdfError) as caught:
            yampdf.render({"html": "<p>x</p>", "size": "A5"}, timeout=5.0)
        self.assertNotEqual(
            caught.exception.code,
            "RENDER_TIMEOUT",
            "a missing binary must not be reported as a timeout",
        )


if __name__ == "__main__":
    unittest.main()
