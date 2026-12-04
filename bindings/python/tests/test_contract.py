"""Contract tests for the Python binding (run inside the toolbox: python3).

Real PDFs, common fixtures, host callbacks stay host-side, stable codes.
Stdlib unittest only — no pip dependencies.
"""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

# No resolve(): inside the toolbox the repo is mounted at /work (a path that
# must not be canonicalized through the container's root symlink).
ROOT = Path(os.path.abspath(__file__)).parents[3]
sys.path.insert(0, str(ROOT / "bindings" / "python" / "src"))
import yampdf  # noqa: E402

ENGINE = ROOT / ".cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell"
OPTS = {"engine_path": str(ENGINE)} if ENGINE.exists() else {}

LABEL = {
    "html": '<main style="width:100mm;height:50mm">P</main>',
    "styles": [{"type": "css", "content": "@page{size:100mm 50mm;margin:0}*{margin:0}"}],
    "size": ["100mm", "50mm"],
}


def orphans() -> str:
    r = subprocess.run(["bash", "-c", "pgrep -af 'chrome-headless-shell.*yampdf-' | grep -v pgrep || true"],
                       capture_output=True, text=True)
    return r.stdout.strip()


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
        self.assertEqual(orphans(), "")

    def test_render_a5(self):
        pdf = yampdf.render({"html": "<p>py</p>", "size": "A5"}, **OPTS)
        self.assertEqual(pdf[:5], b"%PDF-")
        p = str(Path(self.dir.name) / "a5.pdf")
        yampdf.save(pdf, p)
        self.assertAlmostEqual(yampdf.inspect(p, **OPTS)["boxesMm"][0]["w"], 148, delta=1)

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

    def test_version_information(self):
        v = yampdf.version()
        self.assertEqual(v["binding"], "python")
        self.assertEqual(v["contractVersion"], 0)
        self.assertEqual(v["workerProtocolVersion"], 0)
        self.assertEqual(v["abiVersion"], 0)
        self.assertRegex(v["bindingVersion"], r"^\d+\.\d+\.\d+$")
        self.assertRegex(v["coreVersion"], r"^\d+\.\d+\.\d+$")
        self.assertTrue(v["coreVersionRange"])
        self.assertRegex(v["platform"], r"^[a-z]+-[a-z0-9]+$")

    def test_zz_no_orphans(self):
        self.assertEqual(orphans(), "")


if __name__ == "__main__":
    unittest.main(verbosity=2)