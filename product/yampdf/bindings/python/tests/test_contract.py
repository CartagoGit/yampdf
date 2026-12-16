"""Contract tests for the Python binding (run inside the toolbox: python3).

Real PDFs, common fixtures, host callbacks stay host-side, stable codes.
Stdlib unittest only — no pip dependencies.
"""
import contextlib
import json
import os
import shutil
import shlex
import struct
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

# No resolve(): inside the toolbox the repo is mounted at /work (a path that
# must not be canonicalized through the container's root symlink).
PRODUCT_ROOT = Path(os.path.abspath(__file__)).parents[3]
ROOT = PRODUCT_ROOT.parents[1]
# This marker is inherited by the worker and any engine it starts. In worker
# parity it is supplied by the orchestration gate; standalone runs create a
# private suite scope before importing the SDK.
ENGINE_SCOPE = os.environ.get("YAMPDF_TEST_ENGINE_SCOPE") or f"python-contract-{os.getpid()}-{time.time_ns()}"
os.environ["YAMPDF_TEST_ENGINE_SCOPE"] = ENGINE_SCOPE
sys.path.insert(0, str(PRODUCT_ROOT / "bindings" / "python" / "src"))
import yampdf  # noqa: E402
from test_signature_signing import SignatureSigningAdapterTests  # noqa: E402,F401

ENGINE = os.environ.get("YAMPDF_ENGINE") or os.environ.get("YAMPDF_CHROME")
OPTS = {"engine_path": ENGINE} if ENGINE else {}

LABEL = {
    "html": '<main style="width:100mm;height:50mm">P</main>',
    "styles": [{"type": "css", "content": "@page{size:100mm 50mm;margin:0}*{margin:0}"}],
    "size": ["100mm", "50mm"],
}


def orphan_pids() -> list:
    # The processes whose EXECUTABLE is the engine — the leftover engines.
    # The check reads /proc/<pid>/exe, not the command line: a command that
    # merely MENTIONS the engine (a reviewer's own command, a grep, a log
    # line) is not an engine, and counting it would fail a healthy run.
    # `find -lname` resolves the TARGET of every symlink in ONE process: a
    # fork per PID costs seconds on a busy machine, and a gate that fails
    # because the machine is loaded teaches the reader to ignore it. A
    # process that is already DEAD (a zombie waiting for its parent to reap
    # it) has no readable executable, so it is not counted either: it holds
    # no memory and no CPU.
    # The same processes are found a second way, through the NAME of the
    # executable (`ps -eo comm`, which the kernel truncates to fifteen
    # characters), so a leftover engine is still found on a machine where the
    # exe symlink cannot be resolved. That second way also sees the ZOMBIES
    # a dead engine leaves behind, so the state is asked for and a zombie is
    # NOT a leftover engine.
    # The check REPORTS THE PIDS, one per line: an empty answer means there
    # is no leftover engine, and the PIDs are what a proof needs — a proof
    # that only counts can be satisfied by an engine that has nothing to do
    # with the one it started.
    r = subprocess.run(["bash", "-c",
                        "{ find /proc/[0-9]*/exe -lname '*chrome-headless-shell*' 2>/dev/null "
                        "| grep -o '/proc/[0-9][0-9]*' | sed 's|/proc/||'; "
                        "ps -eo pid=,stat=,comm= 2>/dev/null "
                        "| awk '$3 ~ /^chrome-headless/ && $2 !~ /^Z/ { print $1 }'; } | sort -u"],
                       capture_output=True, text=True)
    return [int(line) for line in r.stdout.split() if line.isdigit()]


def orphan_pids_for_scope(scope: str) -> list:
    """Use stdlib procfs only; worker-parity owns the authoritative aggregate scan."""
    if not scope or "\0" in scope or "\n" in scope:
        raise ValueError("engine process scope must be a non-empty single-line value")
    marker = f"YAMPDF_TEST_ENGINE_SCOPE={scope}".encode()
    owned = []
    for pid in orphan_pids():
        try:
            environment = Path(f"/proc/{pid}/environ").read_bytes()
        except OSError as error:
            try:
                uid = os.stat(f"/proc/{pid}").st_uid
            except OSError:
                continue  # The candidate exited between enumeration and inspection.
            if uid != os.getuid():
                continue
            raise RuntimeError(f"cannot read environment for same-user engine candidate {pid}: {error}") from error
        if marker in environment.split(b"\0"):
            owned.append(pid)
    return owned


class ContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.TemporaryDirectory(dir=str(ROOT / ".cache/yampdf"), prefix="py-binding-")
        cls.label_pdf = yampdf.render(LABEL, **OPTS)
        cls.label_path = str(Path(cls.dir.name) / "label.pdf")
        yampdf.save(cls.label_pdf, cls.label_path)

    @classmethod
    def tearDownClass(cls):
        cls.dir.cleanup()

    def test_import_inert(self):
        self.assertEqual(orphan_pids_for_scope(ENGINE_SCOPE), [])

    def test_orphan_check_counts_a_real_leftover(self):
        # The check is not vacuous: a REAL leftover engine — a process whose
        # EXECUTABLE is a copy of sleep named chrome-headless-shell — must be
        # counted. The leftover's OWN executable is read back first, so a
        # failure says whether the process never started or the check never
        # saw it.
        fake = str(Path(self.dir.name) / "chrome-headless-shell")
        # The leftover is a COPY OF THE WORKER: a YamPdf binary that waits
        # for a job on its stdin. It is not a system binary, so nothing
        # about it depends on how the machine's `sleep` or `cat` behaves,
        # and it does not end by itself.
        #
        # It gets a session of its OWN (start_new_session), so the shell's
        # SIGHUP — the one that ends a process group when the terminal goes
        # away — never reaches it, and it reads NOTHING: a process that
        # waits on its input ends when the runtime closes the input.
        worker = str(PRODUCT_ROOT / "core" / "target" / "release" / "yampdf-worker")
        if not os.path.exists(worker):
            self.skipTest(f"the proof needs the native worker: {worker} does not exist")
        shutil.copyfile(worker, fake)
        os.chmod(fake, 0o755)
        child = subprocess.Popen([fake], stdin=subprocess.PIPE,
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                 start_new_session=True)
        try:
            # The child is a FORK of Python until it execs, and until then its
            # own /proc/<pid>/exe still points at the Python binary. The
            # proof waits for the exec, so it never reads the executable of a
            # process that has not become the engine yet.
            exe = ""
            deadline = time.monotonic() + 2.0
            while time.monotonic() < deadline:
                try:
                    exe = os.readlink(f"/proc/{child.pid}/exe")
                except OSError:
                    exe = ""
                if "chrome-headless-shell" in exe:
                    break
                time.sleep(0.02)
            self.assertIn("chrome-headless-shell", exe)
            # The leftover must be ALIVE: a process that died is not a
            # leftover engine, and the proof must say so instead of
            # blaming the check.
            state = ""
            exit_status = "?"
            try:
                with open(f"/proc/{child.pid}/stat", encoding="utf8") as handle:
                    raw = handle.read()
                fields = raw[raw.rfind(")") + 2:].split(" ")
                state = fields[0]
                # The exit status of a process that is already dead: the
                # exit code, or the signal that killed it.
                exit_status = fields[49]
            except OSError:
                state = "gone"
            self.assertIn(state, ("R", "S", "D", "I", "T", "t", "W"),
                          f"the leftover engine is not running: state={state} exit={exit_status}")
            # The leftover's OWN pid must be among them: a count would also
            # be satisfied by an engine that has nothing to do with the one
            # this test started.
            pids = orphan_pids()
            if child.pid not in pids:
                # A leftover that ENDED is a fact about the machine, not
                # about the check: the authoritative proof — the check finds
                # the REAL engine while it renders — lives in the core's
                # engine_orphan_spec.
                with contextlib.suppress(OSError):
                    with open(f"/proc/{child.pid}/stat", encoding="utf8") as handle:
                        state = handle.read().rsplit(")", 1)[1].split(" ")[0]
                if state in ("Z", "gone"):
                    self.skipTest("the leftover engine ended before the check ran; the check is proved by core/tests/engine_orphan_spec.rs")
            self.assertIn(child.pid, pids)
            self.assertIn(child.pid, orphan_pids_for_scope(ENGINE_SCOPE))
        finally:
            child.kill()
            # The child is reaped: a killed child that nobody waits for
            # stays in the process table as a zombie.
            with contextlib.suppress(OSError):
                child.wait(timeout=5)
            if child.stdin is not None:
                child.stdin.close()
            with contextlib.suppress(OSError):
                os.unlink(fake)

    def test_render_a5(self):
        pdf = yampdf.render({"html": "<p>py</p>", "size": "A5"}, **OPTS)
        self.assertEqual(pdf[:5], b"%PDF-")
        p = str(Path(self.dir.name) / "a5.pdf")
        yampdf.save(pdf, p)
        self.assertAlmostEqual(yampdf.inspect(p, **OPTS)["boxesMm"][0]["w"], 148, delta=1)

    def test_pdf_only_render_helpers_reject_worker_results_before_launch(self):
        output = Path(self.dir.name) / "must-not-be-published.pdf"
        previous_worker = os.environ.get("YAMPDF_WORKER")
        os.environ["YAMPDF_WORKER"] = str(Path(self.dir.name) / "worker-does-not-exist")
        try:
            with self.assertRaises(yampdf.YamPdfError) as evidence:
                yampdf.render({"html": "<p>x</p>", "includeImageEvidence": True}, **OPTS)
            self.assertEqual(evidence.exception.code, "INVALID_INPUT")
            with self.assertRaises(yampdf.YamPdfError) as ordinary:
                yampdf.render_job({"contractVersion": 0, "operation": "render",
                                   "html": "<p>x</p>", "outputPath": str(output)}, **OPTS)
            self.assertEqual(ordinary.exception.code, "ENGINE_UNAVAILABLE")
            with self.assertRaises(yampdf.YamPdfError) as receipt:
                yampdf.render_job({"contractVersion": 0, "operation": "repeat",
                                   "repeat": {"count": 1, "allowLargeOutput": True},
                                   "outputPath": str(output)}, **OPTS)
            self.assertEqual(receipt.exception.code, "INVALID_INPUT")
            self.assertFalse(output.exists())
        finally:
            if previous_worker is None:
                os.environ.pop("YAMPDF_WORKER", None)
            else:
                os.environ["YAMPDF_WORKER"] = previous_worker

        try:
            self.mock_json_worker()({})
            with self.assertRaises(yampdf.YamPdfError) as non_pdf:
                yampdf.render_job({"contractVersion": 0, "operation": "render", "html": "<p>x</p>"}, **OPTS)
            self.assertEqual(non_pdf.exception.code, "IO_ERROR")
        finally:
            if previous_worker is None:
                os.environ.pop("YAMPDF_WORKER", None)
            else:
                os.environ["YAMPDF_WORKER"] = previous_worker

    def mock_json_worker(self):
        frame_path = Path(self.dir.name) / "json-frame.bin"
        worker_path = Path(self.dir.name) / "json-frame-worker"
        worker_path.write_text("#!/bin/sh\ncat " + shlex.quote(str(frame_path)) + "\n")
        worker_path.chmod(0o755)
        os.environ["YAMPDF_WORKER"] = str(worker_path)

        def reply(value):
            payload = json.dumps(value).encode()
            header = json.dumps({"ok": True, "kind": "json", "payloadLength": len(payload)}).encode()
            frame_path.write_bytes(struct.pack(">I", len(header)) + header + payload)

        return reply

    def test_inspect_validates_worker_result_shape_and_keeps_legacy_opt_in(self):
        base = {"pages": 1, "boxesMm": [{"w": 0, "h": 0}], "encrypted": False}
        catalog = {"metadata": {}, "formNames": [], "formNamesTruncated": True, "pageLabels": [],
                   "bookmarks": [{"title": "Unresolved", "page": None}], "attachments": []}
        previous = os.environ.get("YAMPDF_WORKER")
        try:
            reply = self.mock_json_worker()
            for bad in (None, [], {**base, "catalog": []}, {**base, "catalog": None}, {**base, "catalog": {}},
                        {**base, "catalog": {**catalog, "attachments": [17]}},
                        {**base, "catalog": {**catalog, "bookmarks": [{"title": "Missing page"}]}},
                        {**base, "boxesMm": [{"w": "148", "h": 210}]}, {**base, "pages": 2},
                        {**base, "pages": True}, {**base, "boxesMm": [{"w": False, "h": 0}]}):
                reply(bad)
                for requested in (True, False):
                    with self.subTest(value=bad, include_catalog=requested):
                        with self.assertRaises(yampdf.YamPdfError) as error:
                            yampdf.inspect("synthetic-only.pdf", include_catalog=requested, **OPTS)
                        self.assertEqual(error.exception.code, "IO_ERROR")
            reply({**base, "catalog": catalog})
            self.assertEqual(yampdf.inspect("synthetic-only.pdf", include_catalog=True, **OPTS), {**base, "catalog": catalog})
            reply(base)
            self.assertEqual(yampdf.inspect("synthetic-only.pdf", **OPTS), base)
            with self.assertRaises(yampdf.YamPdfError) as legacy:
                yampdf.inspect("synthetic-only.pdf", include_catalog=True, **OPTS)
            self.assertEqual(legacy.exception.code, "UNSUPPORTED_CAPABILITY")
        finally:
            if previous is None:
                os.environ.pop("YAMPDF_WORKER", None)
            else:
                os.environ["YAMPDF_WORKER"] = previous

    def test_inspect_catalog_is_opt_in(self):
        pdf = yampdf.render({"html": "<p>catalog</p>", "size": "A5"}, **OPTS)
        path = str(Path(self.dir.name) / "catalog.pdf")
        yampdf.save(pdf, path)
        default = yampdf.inspect(path, **OPTS)
        catalog = yampdf.inspect(path, include_catalog=True, **OPTS)
        self.assertNotIn("catalog", default)
        self.assertIn("catalog", catalog)
        self.assertIsInstance(catalog["catalog"]["metadata"], dict)

    def test_image_optimization_policies_cross_every_render_api(self):
        policies = [
            None,
            {"mode": "none"},
            {"mode": "lossless"},
            {"mode": "lossy", "qualityPercent": 1},
            {"mode": "lossy", "qualityPercent": 50},
            {"mode": "lossy", "qualityPercent": 100},
        ]
        for policy in policies:
            with self.subTest(policy=policy):
                source = {"html": "<p>optimized</p>", "size": "A5"}
                if policy is not None:
                    source["imageOptimization"] = policy
                self.assertEqual(yampdf.render(source, **OPTS)[:5], b"%PDF-")
                self.assertEqual(yampdf.render_batch([source], **OPTS)[:5], b"%PDF-")
                self.assertEqual(yampdf.repeat(count=1, source=source, **OPTS)[:5], b"%PDF-")
                callback = yampdf.repeat(
                    data=[1], template=lambda _item, _i: source, **OPTS,
                )
                self.assertEqual(callback[:5], b"%PDF-")

    def test_invalid_image_optimization_combinations_keep_the_error_api(self):
        invalid = [
            {"mode": "unknown"},
            {"mode": 7},
            {"mode": "none", "qualityPercent": 50},
            {"mode": "lossless", "qualityPercent": 50},
            {"mode": "lossy"},
            {"mode": "lossy", "qualityPercent": 0},
            {"mode": "lossy", "qualityPercent": 101},
            {"mode": "lossy", "qualityPercent": 50.5},
        ]
        for policy in invalid:
            source = {
                "html": "<p>invalid</p>",
                "size": "A5",
                "imageOptimization": policy,
            }
            calls = [
                lambda: yampdf.render(source, **OPTS),
                lambda: yampdf.render_batch([source], **OPTS),
                lambda: yampdf.repeat(count=1, source=source, **OPTS),
                lambda: yampdf.repeat(
                    data=[1], template=lambda _item, _i: source, **OPTS,
                ),
            ]
            for call in calls:
                with self.subTest(policy=policy, api=call):
                    with self.assertRaises(yampdf.YamPdfError) as ctx:
                        call()
                    self.assertEqual(ctx.exception.code, "INVALID_INPUT")

    def test_repeat_count(self):
        pdf = yampdf.repeat(count=30, source=LABEL, **OPTS)
        p = str(Path(self.dir.name) / "r30.pdf")
        yampdf.save(pdf, p)
        self.assertEqual(yampdf.inspect(p, **OPTS)["pages"], 30)

    def test_repeat_host_callback(self):
        seen = []

        def tpl(item, i):
            seen.append(item)
            return {"html": f"<p>{item}</p>", "size": "A5"}

        pdf = yampdf.repeat(data=[7, 8, 9], template=tpl, **OPTS)
        self.assertEqual(seen, [7, 8, 9])  # host-side order
        p = str(Path(self.dir.name) / "cb.pdf")
        yampdf.save(pdf, p)
        self.assertEqual(yampdf.inspect(p, **OPTS)["pages"], 3)

    def test_callback_error_cancelled(self):
        def boom(item, i):
            raise RuntimeError("hostboom")

        with self.assertRaises(yampdf.YamPdfError) as ctx:
            yampdf.repeat(data=[1], template=boom, **OPTS)
        self.assertEqual(ctx.exception.code, "CANCELLED")

    def test_merge_bytes(self):
        first = yampdf.render(LABEL, **OPTS)
        second = bytearray(yampdf.render({**LABEL, "size": ["60mm", "30mm"]}, **OPTS))
        paths = [Path(self.dir.name) / "inline-a.pdf", Path(self.dir.name) / "inline-b.pdf"]
        for path, data in zip(paths, (first, second)):
            path.write_bytes(data)
        expected = yampdf.merge([str(path) for path in paths])
        for path in paths:
            path.unlink()
        self.assertEqual(yampdf.merge_bytes([first, second]), expected)

        for invalid in (memoryview(first), list(first), "path.pdf"):
            with self.assertRaises(yampdf.YamPdfError) as caught:
                yampdf.merge_bytes([first, invalid])
            self.assertEqual(caught.exception.code, "INVALID_INPUT")
            self.assertIn("inputsBase64[1]", caught.exception.message)

        with self.assertRaises(yampdf.YamPdfError) as caught:
            yampdf.merge_bytes([first, b"synthetic invalid PDF"])
        self.assertEqual(caught.exception.code, "PDF_INVALID")
        self.assertIn("input 1", caught.exception.message)

    def test_merge_files_publishes_ordered_pages_atomically(self):
        paths = [str(Path(self.dir.name) / name) for name in ("first.pdf", "second.pdf")]
        for path, size in zip(paths, ("A5", "A4")):
            yampdf.save(yampdf.render({**LABEL, "size": size}, **OPTS), path)
        boxes = [yampdf.inspect(path)["boxesMm"][0] for path in paths]
        destination = Path(self.dir.name) / "merge-files.pdf"
        self.assertEqual(yampdf.merge_files(paths, str(destination)), str(destination))
        self.assertEqual(yampdf.inspect(str(destination))["boxesMm"], boxes)
        previous = destination.read_bytes()
        with self.assertRaises(yampdf.YamPdfError) as caught:
            yampdf.merge_files(paths[::-1], str(destination))
        self.assertEqual((caught.exception.code, caught.exception.operation), ("IO_ERROR", "mergeFiles"))
        self.assertEqual(destination.read_bytes(), previous)
        self.assertEqual(
            yampdf.merge_files(paths[::-1], str(destination), overwrite=True), str(destination)
        )
        self.assertEqual(yampdf.inspect(str(destination))["boxesMm"], boxes[::-1])

    def test_merge_bytes_limits_are_checked_before_the_worker(self):
        source = bytes(32 * 1024 * 1024)
        cases = [
            ([b"x"] * 65, "inputsBase64[64]"),
            ([bytes(len(source) + 1)], "decodedPdfBytes"),
            ([source] * 4 + [b"x"], "aggregateDecodedBytes"),
        ]
        for inputs, field in cases:
            with self.assertRaises(yampdf.YamPdfError) as caught:
                yampdf.merge_bytes(inputs)
            self.assertEqual(caught.exception.code, "INVALID_INPUT")
            self.assertIn(field, caught.exception.message)

    def test_merge_split(self):
        merged = yampdf.merge([self.label_path] * 3, **OPTS)
        mp = str(Path(self.dir.name) / "merged.pdf")
        yampdf.save(merged, mp)
        parts = yampdf.split(mp, ["1", "2-3"], **OPTS)
        self.assertEqual(len(parts), 2)
        p1 = str(Path(self.dir.name) / "s1.pdf")
        p2 = str(Path(self.dir.name) / "s2.pdf")
        yampdf.save(parts[0], p1)
        yampdf.save(parts[1], p2)
        self.assertEqual(yampdf.inspect(p1, **OPTS)["pages"], 1)
        self.assertEqual(yampdf.inspect(p2, **OPTS)["pages"], 2)

    def test_arrange_pages_shared_geometry_rotation_and_native_error(self):
        source = yampdf.render_batch([
            {"html": "<main>A</main>", "size": ["100mm", "60mm"], "styles": [{"type": "css", "content": "@page{size:100mm 60mm;margin:0}"}]},
            {"html": "<main>B</main>", "size": ["70mm", "120mm"], "styles": [{"type": "css", "content": "@page{size:70mm 120mm;margin:0}"}]},
            {"html": "<main>C</main>", "size": ["150mm", "80mm"], "styles": [{"type": "css", "content": "@page{size:150mm 80mm;margin:0}"}]},
        ], **OPTS)
        source_path = str(Path(self.dir.name) / "arrange-source.pdf")
        output_path = str(Path(self.dir.name) / "arrange-output.pdf")
        Path(source_path).write_bytes(source)
        plan: list[yampdf.PageSelection] = [
            {"sourceIndex": 0, "from": 1, "to": 3, "parity": "odd", "reverse": True, "rotation": 90},
            {"sourceIndex": 1, "from": 1},
        ]
        arranged = yampdf.arrange_pages([source_path, self.label_path], plan, discard_tagged_structure=True, **OPTS)
        yampdf.save(arranged, output_path)
        boxes = yampdf.inspect(output_path, **OPTS)["boxesMm"]
        expected = [(80, 150), (60, 100), (100, 50)]
        self.assertEqual(len(boxes), len(expected))
        for box, (width, height) in zip(boxes, expected):
            self.assertAlmostEqual(box["w"], width, delta=1)
            self.assertAlmostEqual(box["h"], height, delta=1)
        collated = yampdf.arrange_pages([source_path, self.label_path], plan, discard_tagged_structure=True,
                                        selection_order="interleaved", **OPTS)
        Path(output_path).write_bytes(collated)
        boxes = yampdf.inspect(output_path, **OPTS)["boxesMm"]
        self.assertEqual(len(boxes), len(expected))
        for box, index in zip(boxes, (0, 2, 1)):
            self.assertAlmostEqual(box["w"], expected[index][0], delta=1)
            self.assertAlmostEqual(box["h"], expected[index][1], delta=1)
        with self.assertRaises(yampdf.YamPdfError) as caught:
            yampdf.arrange_pages([source_path], [{"sourceIndex": 0, "from": 99}], **OPTS)
        self.assertEqual((caught.exception.code, caught.exception.operation), ("INVALID_INPUT", "arrangePages"))

    def test_relative_pdf_paths_use_the_callers_working_directory(self):
        consumer = Path(self.dir.name) / "relative-path-consumer"
        consumer.mkdir()
        shutil.copyfile(self.label_path, consumer / "input.pdf")
        (consumer / "source.html").write_text("<main>relative render input</main>")
        (consumer / "style.css").write_text("@page{size:80mm 40mm;margin:0}")
        assets = consumer / "assets"
        assets.mkdir()
        (assets / "source.html").write_text("<main>relative base directory</main>")
        (assets / "style.css").write_text("@page{size:80mm 40mm;margin:0}")
        previous = os.getcwd()
        try:
            os.chdir(consumer)
            source = {"htmlFile": "source.html", "styles": [{"type": "css", "file": "style.css"}]}
            self.assertTrue(yampdf.render(source, **OPTS).startswith(b"%PDF-"))
            self.assertTrue(yampdf.render_job({**source, "contractVersion": 0, "operation": "render"}, **OPTS).startswith(b"%PDF-"))
            self.assertTrue(yampdf.render_batch([source], **OPTS).startswith(b"%PDF-"))
            self.assertTrue(yampdf.repeat(count=1, source=source, **OPTS).startswith(b"%PDF-"))
            self.assertTrue(yampdf.repeat(data=[1], template=lambda _item, _index: source, **OPTS).startswith(b"%PDF-"))
            with_base_dir = {**source, "baseDir": "assets"}
            self.assertTrue(yampdf.render(with_base_dir, **OPTS).startswith(b"%PDF-"))
            absent = {key: os.environ.pop(key) for key in (
                "YAMPDF_HOME", "YAMPDF_ENGINE", "YAMPDF_CHROME", "CARGO_MANIFEST_DIR", "YAMPDF_WORKER"
            ) if key in os.environ}
            try:
                managed = {
                    "htmlFile": "source.html", "baseDir": "assets",
                    "styles": [{"type": "css", "file": "style.css"}],
                    "size": ["80mm", "40mm"],
                }
                self.assertTrue(yampdf.render(managed).startswith(b"%PDF-"))
            finally:
                os.environ.update(absent)
            merged = yampdf.merge(["input.pdf", "input.pdf"], **OPTS)
            Path("merged.pdf").write_bytes(merged)
            self.assertEqual(yampdf.inspect("merged.pdf", **OPTS)["pages"], 2)
            self.assertEqual(len(yampdf.split("merged.pdf", ["1", "2"], **OPTS)), 2)
            self.assertTrue(yampdf.compose(["input.pdf"], "A4", **OPTS).startswith(b"%PDF-"))
        finally:
            os.chdir(previous)

    def test_compose(self):
        pdf = yampdf.compose([self.label_path] * 8, "A4", margin="5mm", gap="2mm", **OPTS)
        self.assertEqual(pdf[:5], b"%PDF-")

    def test_invalid_input_code(self):
        with self.assertRaises(yampdf.YamPdfError) as ctx:
            yampdf.render({}, **OPTS)
        self.assertEqual(ctx.exception.code, "INVALID_INPUT")

    def test_save_no_overwrite(self):
        with self.assertRaises(yampdf.YamPdfError) as ctx:
            yampdf.save(b"x", self.label_path)
        self.assertEqual(ctx.exception.code, "IO_ERROR")

    def test_save_respects_the_final_link_entry(self):
        for live in (True, False):
            with self.subTest(live=live), tempfile.TemporaryDirectory(dir=self.dir.name) as directory:
                dest = Path(directory) / "destination.pdf"
                link = Path(directory) / "output [local].pdf"
                if live:
                    dest.write_bytes(b"untouched")
                try:
                    link.symlink_to(dest.name)
                except NotImplementedError:
                    self.skipTest("file symlinks are unavailable")
                except OSError as exc:
                    if getattr(exc, "winerror", None) == 1314:
                        self.skipTest("creating a file symlink requires a Windows privilege")
                    raise
                original = os.getcwd()
                try:
                    os.chdir(directory)
                    with self.assertRaises(yampdf.YamPdfError) as caught:
                        yampdf.save(b"first attempt", link.name)
                    self.assertEqual(caught.exception.code, "IO_ERROR")
                    self.assertTrue(link.is_symlink())
                    self.assertEqual(dest.exists(), live)
                    if live:
                        self.assertEqual(dest.read_bytes(), b"untouched")
                    saved = yampdf.save(b"replacement", link.name, overwrite=True)
                finally:
                    os.chdir(original)
                self.assertEqual(Path(saved), link)
                self.assertFalse(link.is_symlink())
                self.assertEqual(link.read_bytes(), b"replacement")
                self.assertEqual(dest.exists(), live)
                if live:
                    self.assertEqual(dest.read_bytes(), b"untouched")

    @unittest.skipUnless(os.name == "posix", "uses POSIX symlink navigation")
    def test_save_keeps_parent_components_across_a_directory_link(self):
        with tempfile.TemporaryDirectory(dir=self.dir.name) as directory:
            root = Path(directory)
            other = root / "other"
            (other / "child").mkdir(parents=True)
            (root / "shortcut").symlink_to(other / "child", target_is_directory=True)
            target = root / "shortcut" / ".." / "output.pdf"

            saved = yampdf.save(b"selected directory", str(target))

            self.assertEqual(Path(saved), other / "output.pdf")
            self.assertEqual((other / "output.pdf").read_bytes(), b"selected directory")
            self.assertFalse((root / "output.pdf").exists())

    def test_save_is_the_core_save_one_writer_wins(self):
        # The binding keeps no second implementation: the write goes through
        # the worker to the core's atomic save, so exactly ONE writer may
        # create the file and the others are refused with the stable code.
        import os
        import tempfile
        target = os.path.join(tempfile.mkdtemp(prefix="yampdf-race-"), "race.pdf")
        outcomes = []
        for i in range(6):
            try:
                yampdf.save(f"writer-{i}".encode(), target)
                outcomes.append("written")
            except yampdf.YamPdfError as e:
                self.assertEqual(e.code, "IO_ERROR")
                outcomes.append("refused")
        self.assertEqual(outcomes.count("written"), 1)
        self.assertEqual(outcomes.count("refused"), 5)
        with open(target, "rb") as fh:
            self.assertRegex(fh.read().decode(), r"^writer-\d$")


    def test_a_truncated_frame_is_refused(self):
        # The frame announces a payload that never arrived: returning the
        # short bytes would hand the caller half a PDF as if it were whole.
        here = os.path.dirname(os.path.abspath(__file__))
        with open(os.path.join(here, "fixtures", "truncated_payload.bin"), "rb") as fh:
            truncated = fh.read()
        with self.assertRaises(yampdf.YamPdfError) as ctx:
            yampdf.parse_frames(truncated, 1)
        self.assertEqual(ctx.exception.code, "IO_ERROR")

    def test_a_malformed_header_is_refused_with_the_stable_code(self):
        # The HEADER is validated too, not only the lengths. Every case below
        # must answer with the binding's own stable diagnostic: a caller that
        # catches the documented error type must not meet a raw exception.
        here = os.path.dirname(os.path.abspath(__file__))
        cases = [
            ("header_not_json.bin", "frame header is not JSON"),
            ("length_string.bin", "invalid payload length"),
            ("length_negative.bin", "invalid payload length"),
            ("length_fractional.bin", "invalid payload length"),
            ("length_missing.bin", "announces no payload length"),
            ("unknown_kind.bin", "unknown frame kind"),
            ("header_too_large.bin", "frame header too large"),
        ]
        for name, message in cases:
            with open(os.path.join(here, "fixtures", name), "rb") as fh:
                raw = fh.read()
            with self.assertRaises(yampdf.YamPdfError) as ctx:
                yampdf.parse_frames(raw, 1)
            self.assertEqual(ctx.exception.code, "IO_ERROR")
            self.assertIn(message, ctx.exception.message)

    def test_a_frame_with_a_short_header_is_refused(self):
        here = os.path.dirname(os.path.abspath(__file__))
        with open(os.path.join(here, "fixtures", "short_header.bin"), "rb") as fh:
            short = fh.read()
        with self.assertRaises(yampdf.YamPdfError) as ctx:
            yampdf.parse_frames(short, 1)
        self.assertEqual(ctx.exception.code, "IO_ERROR")

    def test_trailing_bytes_that_no_frame_claims_are_refused(self):
        here = os.path.dirname(os.path.abspath(__file__))
        with open(os.path.join(here, "fixtures", "trailing_bytes.bin"), "rb") as fh:
            trailing = fh.read()
        with self.assertRaises(yampdf.YamPdfError) as ctx:
            yampdf.parse_frames(trailing, 1)
        self.assertEqual(ctx.exception.code, "IO_ERROR")

    def test_a_frame_that_announces_more_results_than_it_delivers_is_refused(self):
        # Two whole frames where the caller asked for one: the extra frame is
        # as much a lie as a missing one, and the count is checked exactly.
        here = os.path.dirname(os.path.abspath(__file__))
        with open(os.path.join(here, "fixtures", "two_frames.bin"), "rb") as fh:
            two = fh.read()
        with self.assertRaises(yampdf.YamPdfError) as ctx:
            yampdf.parse_frames(two, 1)
        self.assertEqual(ctx.exception.code, "IO_ERROR")
        self.assertIn("expected 1 results, got 2", str(ctx.exception))

    def test_the_three_bindings_read_the_same_shared_corruption_fixtures(self):
        # The bytes are copied, never re-created: a drift here would mean one
        # binding is proven against different corruption than another.
        here = os.path.dirname(os.path.abspath(__file__))
        names = ["short_header.bin", "truncated_payload.bin", "trailing_bytes.bin", "two_frames.bin",
                 "header_not_json.bin", "length_string.bin", "length_negative.bin",
                 "length_fractional.bin", "length_missing.bin", "unknown_kind.bin", "header_too_large.bin"]
        dirs = [
            os.path.join(here, "fixtures"),
            os.path.join(PRODUCT_ROOT, "bindings", "ts", "test", "fixtures"),
            os.path.join(PRODUCT_ROOT, "bindings", "php", "tests", "fixtures"),
        ]
        for name in names:
            copies = []
            for d in dirs:
                with open(os.path.join(d, name), "rb") as fh:
                    copies.append(fh.read())
            for copy in copies:
                self.assertEqual(copy, copies[0])

    def test_version_information(self):
        v = yampdf.version()
        self.assertEqual(v["binding"], "python")
        self.assertEqual(v["contractVersion"], 0)
        self.assertEqual(v["workerProtocolVersion"], 0)
        self.assertEqual(v["abiVersion"], 0)
        manifest = PRODUCT_ROOT.parents[1] / "releases" / "compatibility.json"
        expected = json.loads(manifest.read_text(encoding="utf-8"))["components"]["python"]
        self.assertEqual(v["bindingVersion"], expected["version"])
        self.assertEqual(v["coreVersion"], expected["coreVersion"])
        self.assertTrue(v["coreVersionRange"])
        self.assertRegex(v["platform"], r"^[a-z]+-[a-z0-9]+$")

    def test_zz_no_orphans(self):
        self.assertEqual(orphan_pids_for_scope(ENGINE_SCOPE), [])


if __name__ == "__main__":
    unittest.main(verbosity=2)
