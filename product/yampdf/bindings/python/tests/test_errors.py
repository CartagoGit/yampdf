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

Run: python3 product/yampdf/bindings/python/tests/test_errors.py
"""
import json
import os
import shutil
import signal
import struct
import subprocess
import sys
import tempfile
import time
import unittest
from collections import UserDict
from pathlib import Path
from unittest.mock import patch

ROOT = Path(os.path.abspath(__file__)).parents[3]
sys.path.insert(0, str(ROOT / "bindings" / "python" / "src"))
import yampdf  # noqa: E402
from yampdf.client import _NATIVE_WORKER, _ROOT, YamPdfError  # noqa: E402
from yampdf.inline_pdf_limits_constant import MAX_INLINE_REPEAT_COUNT  # noqa: E402

JOB = {"html": "<p>x</p>", "size": "A5"}


def _worker(path: str, body: str, mode: int = 0o755) -> str:
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(body)
    os.chmod(path, mode)
    return path


class SharedErrorTable(unittest.TestCase):
    """The same rows, with the same names, as the other two languages."""

    def test_source_checkout_worker_paths_follow_product_directory(self):
        self.assertEqual(_ROOT, ROOT)
        self.assertEqual(_NATIVE_WORKER, ROOT / "core" / "target" / "release" / "yampdf-worker")

    def setUp(self) -> None:
        self._dir = tempfile.mkdtemp(prefix="yampdf-codes-")
        self.addCleanup(shutil.rmtree, self._dir, ignore_errors=True)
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

    def test_missing_interpreter_is_engine_unavailable(self) -> None:
        missing = _worker(
            os.path.join(self._dir, "no-interpreter"),
            "#!/nonexistent/interpreter\nexit 0\n",
        )
        self.assertEqual(self._code_of(missing, 5.0), "ENGINE_UNAVAILABLE")

    def test_unexecutable_worker_is_engine_unavailable(self) -> None:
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

    def test_inspect_catalog_opt_in_rejects_legacy_worker(self) -> None:
        request = Path(self._dir) / "request.json"
        inspection = {"pages": 1, "boxesMm": [{"w": 148, "h": 210}], "encrypted": False}
        script = f"""#!/usr/bin/env python3
import json
import struct
import sys
from collections import UserDict
from pathlib import Path
from unittest.mock import patch

Path({str(request)!r}).write_bytes(sys.stdin.buffer.read())
payload = json.dumps({inspection!r}).encode()
header = json.dumps({{"ok": True, "kind": "json", "payloadLength": len(payload)}}).encode()
sys.stdout.buffer.write(struct.pack(">I", len(header)) + header + payload)
"""
        os.environ["YAMPDF_WORKER"] = _worker(os.path.join(self._dir, "legacy-inspection"), script)

        with self.assertRaises(YamPdfError) as error:
            yampdf.inspect("legacy.pdf", include_catalog=True)
        self.assertEqual(error.exception.code, "UNSUPPORTED_CAPABILITY", error.exception.message)
        self.assertIs(json.loads(request.read_bytes())["includeCatalog"], True)

        self.assertEqual(yampdf.inspect("legacy.pdf"), inspection)
        self.assertNotIn("includeCatalog", json.loads(request.read_bytes()))

    def test_pdf_only_operations_enforce_the_worker_result_contract(self) -> None:
        worker = _worker(os.path.join(self._dir, "worker"),
                         '#!/bin/sh\ncat >/dev/null\ncat "$0.response"\n')
        os.environ["YAMPDF_WORKER"] = worker
        response = Path(worker + ".response")
        pdf = (ROOT / "core/tests/fixtures/signatures/certification.pdf").read_bytes()
        inspection = {"pages": 1, "boxesMm": [{"w": 148, "h": 210}], "encrypted": False}

        def frame(payload=b"", **header):
            encoded = json.dumps({**header, "payloadLength": len(payload)}).encode()
            return struct.pack(">I", len(encoded)) + encoded + payload

        pdf_frame = frame(pdf, ok=True, kind="pdf")
        json_frame = frame(json.dumps(inspection).encode(), ok=True, kind="json")
        empty_pdf_frame = frame(ok=True, kind="pdf")
        calls = (
            ("render", lambda: yampdf.render(JOB)),
            ("merge", lambda: yampdf.merge(["one.pdf"])),
            ("merge", lambda: yampdf.merge_bytes([pdf])),
            ("arrangePages", lambda: yampdf.arrange_pages(["one.pdf"], [{"sourceIndex": 1, "from": 1}])),
            ("compose", lambda: yampdf.compose(["one.pdf"], "A4")),
            ("signPdf", lambda: yampdf.sign_pdf("one.pdf", "test")),
            ("signPdf", lambda: yampdf.sign_pdf_bytes(pdf, "test")),
        )
        for case, (operation, call) in enumerate(calls):
            with self.subTest(operation=operation, case=case):
                for invalid_frame in (json_frame, empty_pdf_frame):
                    response.write_bytes(invalid_frame)
                    with self.assertRaises(YamPdfError) as error:
                        call()
                    self.assertEqual((error.exception.code, error.exception.operation), ("IO_ERROR", operation))
                response.write_bytes(pdf_frame)
                self.assertEqual(call(), pdf)

        for invalid_frame in (json_frame, empty_pdf_frame):
            response.write_bytes(pdf_frame + invalid_frame)
            with self.assertRaises(YamPdfError) as error:
                yampdf.split("one.pdf", ["1", "2"])
            self.assertEqual((error.exception.code, error.exception.operation), ("IO_ERROR", "split"))

        response.write_bytes(pdf_frame + pdf_frame)
        self.assertEqual(yampdf.split("one.pdf", ["1", "2"]), [pdf, pdf])
        response.write_bytes(pdf_frame)
        with self.assertRaises(YamPdfError) as error:
            yampdf.split("one.pdf", ["1", "2"])
        self.assertEqual((error.exception.code, error.exception.operation), ("IO_ERROR", "worker"))
        response.write_bytes(json_frame)
        self.assertEqual(yampdf.inspect("one.pdf"), inspection)
        diagnostic = {"code": "PDF_INVALID", "operation": "merge", "message": "Fixture diagnostic"}
        response.write_bytes(frame(ok=False, **diagnostic))
        with self.assertRaises(YamPdfError) as error:
            yampdf.merge(["one.pdf"])
        self.assertEqual((error.exception.code, error.exception.operation, error.exception.message),
                         (diagnostic["code"], diagnostic["operation"], diagnostic["message"]))

    def test_repeat_rejects_invalid_modes_and_shapes_before_worker_resolution(self) -> None:
        def template(item, index):
            return JOB

        cases = {
            "missing mode": {},
            "both modes": {"count": 1, "source": JOB, "data": [1], "template": template},
            "count plus template": {"count": 1, "source": JOB, "template": template},
            "data plus source": {"data": [1], "template": template, "source": JOB},
            "missing source": {"count": 1},
            "empty source": {"count": 1, "source": {}},
            "source shape": {"count": 1, "source": ["one"]},
            "zero count": {"count": 0, "source": JOB},
            "negative count": {"count": -1, "source": JOB},
            "boolean count": {"count": True, "source": JOB},
            "string count": {"count": "1", "source": JOB},
            "fractional count": {"count": 1.5, "source": JOB},
            "missing callback": {"data": [1]},
            "non-callable template": {"data": [1], "template": "not callable"},
            "non-iterable data": {"data": 1, "template": template},
            "scalar text": {"data": "one", "template": template},
            "scalar bytes": {"data": b"one", "template": template},
            "byte view": {"data": memoryview(b"one"), "template": template},
            "mapping data": {"data": UserDict(item=1), "template": template},
            "empty data": {"data": iter(()), "template": template},
            "invalid callback result": {"data": [1], "template": lambda item, index: None},
        }
        with patch("yampdf.client._run") as run:
            for label, kwargs in cases.items():
                with self.subTest(case=label):
                    with self.assertRaises(YamPdfError) as error:
                        yampdf.repeat(**kwargs)
                    self.assertEqual((error.exception.code, error.exception.operation), ("INVALID_INPUT", "repeat"))
            with self.assertRaises(YamPdfError) as error:
                yampdf.repeat(count=MAX_INLINE_REPEAT_COUNT + 1, source=JOB)
            self.assertEqual((error.exception.code, error.exception.operation), ("INVALID_INPUT", "repeat"))
            self.assertIn("repeat.allowLargeOutput:true with outputPath", error.exception.message)
            run.assert_not_called()

    def test_repeat_preserves_the_callback_failure_and_stops_before_transport(self) -> None:
        failure = TypeError("callback failed")
        visited = []

        def template(item, index):
            visited.append((item, index))
            if index == 1:
                raise failure
            return JOB

        with patch("yampdf.client._run") as run:
            with self.assertRaises(YamPdfError) as error:
                yampdf.repeat(data=iter(["first", "second", "third"]), template=template)
            run.assert_not_called()
        self.assertEqual(visited, [("first", 0), ("second", 1)])
        self.assertEqual((error.exception.code, error.exception.operation), ("CANCELLED", "repeat"))
        self.assertIs(error.exception.__cause__, failure)
        self.assertIn("item 1", error.exception.message)

    def test_repeat_sends_the_exact_count_and_preserves_ordered_callback_documents(self) -> None:
        worker = _worker(os.path.join(self._dir, "repeat-worker"),
                         '#!/bin/sh\ncat >"$0.request"\ncat "$0.response"\n')
        os.environ["YAMPDF_WORKER"] = worker
        request = Path(worker + ".request")
        pdf = (ROOT / "core/tests/fixtures/signatures/certification.pdf").read_bytes()
        header = json.dumps({"ok": True, "kind": "pdf", "payloadLength": len(pdf)}).encode()
        Path(worker + ".response").write_bytes(struct.pack(">I", len(header)) + header + pdf)

        for count in (1, MAX_INLINE_REPEAT_COUNT):
            with self.subTest(count=count):
                self.assertEqual(yampdf.repeat(count=count, source=UserDict(JOB)), pdf)
                self.assertEqual(json.loads(request.read_bytes()), {
                    **JOB, "contractVersion": 0, "operation": "repeat", "repeat": {"count": count},
                })

        document = UserDict(html="", size="A5", styles=[{"type": "css", "content": ""}])

        def template(item, index):
            document["html"] = f"<p>{index}:{item}</p>"
            document["styles"][0]["content"] = f"/* row {index} */"
            return document

        for data in (["third", "first", "second"], (label for label in ["third", "first", "second"])):
            self.assertEqual(yampdf.repeat(data=data, template=template), pdf)
            self.assertEqual(json.loads(request.read_bytes()), {
                "contractVersion": 0,
                "operation": "renderBatch",
                "documents": [
                    {"contractVersion": 0, "operation": "render", "html": f"<p>{index}:{item}</p>",
                     "size": "A5", "styles": [{"type": "css", "content": f"/* row {index} */"}]}
                    for index, item in enumerate(["third", "first", "second"])
                ],
            })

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

    @unittest.skipUnless(sys.platform == "linux", "descriptor counting uses Linux procfs")
    def test_retained_timeouts_do_not_keep_worker_pipes_open(self) -> None:
        os.environ["YAMPDF_WORKER"] = _worker(
            os.path.join(self._dir, "idle-worker"), "#!/bin/sh\nexec sleep 30\n",
        )
        job = {**JOB, "html": "<p>" + "x" * (256 * 1024) + "</p>"}
        timeout = 0.2
        baseline = len(os.listdir("/proc/self/fd"))
        errors = []
        for _ in range(10):
            try:
                yampdf.render(job, timeout=timeout)
            except YamPdfError as error:
                self.assertEqual((error.code, error.operation), ("RENDER_TIMEOUT", "worker"))
                self.assertIsInstance(error.__cause__, subprocess.TimeoutExpired)
                self.assertEqual(error.__cause__.timeout, timeout)
                errors.append(error)
            else:
                self.fail("an idle worker must hit the render deadline")
        self.assertEqual(len(errors), 10)
        self.assertEqual(len(os.listdir("/proc/self/fd")), baseline)

    @unittest.skipUnless(sys.platform == "linux", "ordinary worker ownership is qualified on Linux")
    def test_timeout_terminates_only_the_owned_worker_group(self) -> None:
        def identity(pid):
            try:
                fields = Path(f"/proc/{pid}/stat").read_text().rsplit(") ", 1)[1].split()
            except FileNotFoundError:
                return None
            return fields[0], fields[2], fields[19]

        def still_running(pid, start):
            current = identity(pid)
            return current is not None and current[0] != "Z" and current[2] == start

        report = Path(self._dir) / "owned.json"
        worker = _worker(os.path.join(self._dir, "owned"), f"""#!{sys.executable}
import json, os, subprocess, sys, time
from collections import UserDict
from pathlib import Path
from unittest.mock import patch
child = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(8)"])
records = []
for pid in (os.getpid(), child.pid):
    fields = Path(f"/proc/{{pid}}/stat").read_text().rsplit(") ", 1)[1].split()
    records.append((pid, fields[2], fields[19]))
report = Path({str(report)!r})
pending = report.with_suffix(".tmp")
pending.write_text(json.dumps(records))
pending.replace(report)
time.sleep(8)
""")
        control = subprocess.Popen(["sleep", "8"], start_new_session=True)
        records = []
        try:
            os.environ["YAMPDF_WORKER"] = worker
            started = time.monotonic()
            with self.assertRaises(YamPdfError) as caught:
                yampdf.render({**JOB, "html": "<p>" + "x" * (256 * 1024) + "</p>"}, timeout=0.6)
            self.assertLess(time.monotonic() - started, 3.0)
            self.assertEqual((caught.exception.code, caught.exception.operation), ("RENDER_TIMEOUT", "worker"))
            self.assertIsInstance(caught.exception.__cause__, subprocess.TimeoutExpired)
            records = json.loads(report.read_text())
            self.assertEqual(len(records), 2)
            self.assertEqual(records[0][1], str(records[0][0]))
            self.assertEqual(records[0][1], records[1][1])
            deadline = time.monotonic() + 0.2
            while any(still_running(pid, start) for pid, _, start in records) and time.monotonic() < deadline:
                time.sleep(0.005)
            self.assertTrue(all(not still_running(pid, start) for pid, _, start in records))
            self.assertIsNone(control.poll())
        finally:
            control.kill()
            control.wait(timeout=1)
            if not records and report.is_file():
                records = json.loads(report.read_text())
            for pid, _, start in records:
                if still_running(pid, start):
                    try:
                        os.kill(pid, signal.SIGKILL)
                    except ProcessLookupError:
                        pass



if __name__ == "__main__":
    unittest.main()
