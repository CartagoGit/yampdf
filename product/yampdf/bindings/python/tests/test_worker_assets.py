"""Portable wheel worker selection, cold/warm cache and supply-chain boundaries."""
import hashlib
import io
import json
import os
import struct
import subprocess
import sys
import tempfile
import unittest
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import patch

PRODUCT = Path(os.path.abspath(__file__)).parents[3]
sys.path.insert(0, str(PRODUCT / "bindings/python/src"))
from yampdf import client, worker_assets  # noqa: E402


_RELEASE = "v0.32.0"
_CORE = "0.12.2"
_TARGET = "linux-x64-glibc"
_BYTES = b"synthetic executable worker fixture\n"
_SHA = hashlib.sha256(_BYTES).hexdigest()


class _Response(io.BytesIO):
    status = 200

    def __init__(self, content, length=None):
        super().__init__(content)
        self.headers = {} if length is None else {"Content-Length": length}


class WorkerAssetsTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="yampdf-worker-assets-")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        package = self.root / "installed"
        package.mkdir()
        self.manifest_path = package / "worker-assets.json"
        self.manifest = {
            "schemaVersion": 1,
            "releaseTag": _RELEASE,
            "revision": "4" * 40,
            "coreVersion": _CORE,
            "assets": [
                {"target": _TARGET, "filename": f"yampdf-worker-{_TARGET}", "bytes": len(_BYTES), "sha256": _SHA},
                {"target": "macos-arm64", "filename": "yampdf-worker-macos-arm64", "bytes": 1, "sha256": "0" * 64},
            ],
        }
        self.write_manifest()
        self.cache = self.root / "cache"
        self.worker = self.cache / _RELEASE / _SHA / f"yampdf-worker-{_TARGET}"
        self.start(patch.object(worker_assets, "__file__", str(package / "worker_assets.py")))
        self.start(patch.object(worker_assets, "_runtime_target", return_value=_TARGET))
        self.start(patch.dict(os.environ, {"YAMPDF_WORKER_CACHE": str(self.cache), "PATH": ""}, clear=True))
        self.opener = self.start(patch.object(worker_assets.request, "build_opener")).return_value

    def start(self, patcher):
        self.addCleanup(patcher.stop)
        return patcher.start()

    def write_manifest(self):
        self.manifest_path.write_text(json.dumps(self.manifest), encoding="utf-8")

    def test_selects_current_target_and_reuses_verified_cache_offline(self):
        self.opener.open.return_value = _Response(_BYTES, str(len(_BYTES)))
        selected = worker_assets.provision_worker(_CORE)
        self.assertEqual(selected, self.worker)
        self.assertEqual(selected.read_bytes(), _BYTES)
        if os.name != "nt":
            self.assertTrue(os.access(selected, os.X_OK))
        self.assertEqual(self.opener.open.call_args.args[0].full_url,
                         f"https://github.com/CartagoGit/yampdf/releases/download/{_RELEASE}/{selected.name}")
        self.assertGreater(self.opener.open.call_args.kwargs["timeout"], 0)
        self.assertLessEqual(self.opener.open.call_args.kwargs["timeout"], 15)
        with patch.dict(os.environ, {"YAMPDF_OFFLINE": " YES "}):
            self.assertEqual(worker_assets.provision_worker(_CORE), selected)
        self.opener.open.assert_called_once()

    def test_refuses_missing_and_corrupt_offline_cache(self):
        for cached in (None, b"x" * len(_BYTES), _BYTES[:-1]):
            with self.subTest(cached=cached):
                if cached is not None:
                    self.worker.parent.mkdir(parents=True, exist_ok=True)
                    self.worker.write_bytes(cached)
                    self.worker.chmod(0o755)
                with patch.dict(os.environ, {"YAMPDF_OFFLINE": "true"}):
                    with self.assertRaisesRegex(worker_assets.WorkerAssetError, "offline cache"):
                        worker_assets.provision_worker(_CORE)
        self.opener.open.assert_not_called()

    def test_refuses_symlink_even_when_target_matches(self):
        if os.name == "nt":
            self.skipTest("symlink creation may require Windows privileges")
        external = self.root / "external"
        external.write_bytes(_BYTES)
        external.chmod(0o755)
        self.worker.parent.mkdir(parents=True)
        self.worker.symlink_to(external)
        with patch.dict(os.environ, {"YAMPDF_OFFLINE": "1"}):
            with self.assertRaisesRegex(worker_assets.WorkerAssetError, "offline cache"):
                worker_assets.provision_worker(_CORE)
        self.opener.open.assert_not_called()

    def test_bad_or_interrupted_download_never_becomes_executable_cache(self):
        class InterruptedResponse(_Response):
            def read1(self, size=-1):
                raise ConnectionResetError()

        interrupted = InterruptedResponse(_BYTES)
        cases = [
            _Response(_BYTES + b"extra"), _Response(_BYTES[:-1]),
            _Response(b"x" * len(_BYTES)), _Response(_BYTES, str(len(_BYTES) + 1)), interrupted,
        ]
        for response in cases:
            with self.subTest(response=response):
                self.opener.open.return_value = response
                with self.assertRaises(worker_assets.WorkerAssetError):
                    worker_assets.provision_worker(_CORE)
                self.assertEqual(list(self.worker.parent.iterdir()), [])

    def test_slow_download_never_becomes_executable_cache(self):
        self.opener.open.return_value = _Response(_BYTES)
        with patch.object(worker_assets.time, "monotonic", side_effect=[0, 0, 121]):
            with self.assertRaisesRegex(worker_assets.WorkerAssetError, "time limit"):
                worker_assets.provision_worker(_CORE)
        self.assertEqual(list(self.worker.parent.iterdir()), [])

    def test_rejects_bad_manifest_and_incompatible_core_before_network(self):
        for key, value in (("schemaVersion", True), ("coreVersion", "0.0.0"),
                           ("releaseTag", "../v0.32.0"), ("revision", "unverified")):
            with self.subTest(field=key), patch.dict(self.manifest, {key: value}):
                self.write_manifest()
                with self.assertRaises(worker_assets.WorkerAssetError):
                    worker_assets.provision_worker(_CORE)
        for key, value in (("filename", "../worker"), ("bytes", 64 * 1024 * 1024 + 1), ("sha256", "0" * 63)):
            with self.subTest(field=key), patch.dict(self.manifest["assets"][0], {key: value}):
                self.write_manifest()
                with self.assertRaises(worker_assets.WorkerAssetError):
                    worker_assets.provision_worker(_CORE)
        self.opener.open.assert_not_called()

    def test_installed_operation_ignores_path_and_preserves_explicit_override(self):
        self.opener.open.return_value = _Response(_BYTES)
        malicious_path = self.root / "bin"
        malicious_path.mkdir()
        unrelated = malicious_path / "yampdf-worker"
        unrelated.write_bytes(b"unrelated executable")
        unrelated.chmod(0o755)
        with ExitStack() as context:
            context.enter_context(patch.object(client, "_SOURCE_LAYOUT", False))
            context.enter_context(patch.object(client, "_COMPILED_WORKER", unrelated))
            context.enter_context(patch.object(client, "CORE_VERSION", _CORE))
            context.enter_context(patch.dict(os.environ, {"PATH": str(malicious_path)}))
            pdf = b"%PDF-"
            header = json.dumps({"ok": True, "kind": "pdf", "payloadLength": len(pdf)}).encode()
            fake = subprocess.CompletedProcess([], 0, struct.pack(">I", len(header)) + header + pdf, b"")
            with patch.object(client, "_execute_worker", return_value=fake) as execute:
                self.assertEqual(client.merge_bytes([pdf]), pdf)
                self.assertEqual(execute.call_args.args[0], [str(self.worker)])
                self.assertEqual(execute.call_args.args[2], os.getcwd())
            with patch.dict(os.environ, {"YAMPDF_WORKER": str(unrelated), "YAMPDF_OFFLINE": "1"}):
                self.assertEqual(client._worker_cmd(), [str(unrelated)])
            with patch.dict(os.environ, {"YAMPDF_WORKER": str(self.root / "missing")}):
                with self.assertRaises(client.YamPdfError) as caught:
                    client._worker_cmd()
                self.assertEqual(caught.exception.code, "ENGINE_UNAVAILABLE")
        self.opener.open.assert_called_once()

    def redirect(self, location):
        response = _Response(b"irrelevant redirect body")
        response.status = 308
        response.headers = {"Location": location}
        return response

    def test_follows_approved_release_asset_redirect_and_closes_its_body(self):
        target = "https://release-assets.githubusercontent.com/asset?request=synthetic"
        response = self.redirect(target)
        self.opener.open.side_effect = [response, _Response(_BYTES)]
        self.assertEqual(worker_assets.provision_worker(_CORE), self.worker)
        self.assertTrue(response.closed)
        self.assertEqual(self.opener.open.call_args.args[0].full_url, target)

    def test_redirects_outside_approved_release_hosts_fail_closed(self):
        for rejected in ("http://github.com/same", "https://github.com/other/project",
                         "https://release-assets.githubusercontent.com.example.org/",
                         "https://user@release-assets.githubusercontent.com/asset",
                         "https://release-assets.githubusercontent.com:443/asset"):
            with self.subTest(url=rejected):
                response = self.redirect(rejected)
                self.opener.open.return_value = response
                self.opener.open.reset_mock()
                with self.assertRaisesRegex(worker_assets.WorkerAssetError, "approved release hosts"):
                    worker_assets.provision_worker(_CORE)
                self.assertTrue(response.closed)
                self.opener.open.assert_called_once()


class PlatformTests(unittest.TestCase):
    def test_supported_targets_and_unknown_platform(self):
        cases = [
            ("linux", "x86_64", "glibc", _TARGET),
            ("linux", "aarch64", "musl", "linux-arm64-musl"),
            ("darwin", "arm64", None, "macos-arm64"),
            ("win32", "AMD64", None, "windows-x64"),
            ("win32", "ARM64", None, "windows-arm64"),
            ("linux", "x86_64", None, None),
            ("linux", "i686", "glibc", None),
            ("freebsd", "aarch64", None, None),
        ]
        for system, machine, libc, expected in cases:
            with self.subTest(system=system, machine=machine, libc=libc):
                with ExitStack() as context:
                    context.enter_context(patch.object(worker_assets.sys, "platform", system))
                    context.enter_context(patch.object(worker_assets.platform, "machine", return_value=machine))
                    context.enter_context(patch.object(worker_assets, "_linux_libc", return_value=libc))
                    if expected is None:
                        with self.assertRaises(worker_assets.WorkerAssetError):
                            worker_assets._runtime_target()
                    else:
                        self.assertEqual(worker_assets._runtime_target(), expected)

    def test_linux_libc_detection_uses_runtime_metadata_only(self):
        with patch.object(worker_assets.os, "confstr", return_value="glibc 2.36", create=True):
            self.assertEqual(worker_assets._linux_libc(), "glibc")
        with patch.object(worker_assets.os, "confstr", side_effect=ValueError, create=True):
            for abi, expected in (("aarch64-linux-musl", "musl"), ("x86_64-linux-gnu", None)):
                with patch.object(worker_assets.sysconfig, "get_config_var", return_value=abi):
                    self.assertEqual(worker_assets._linux_libc(), expected)
