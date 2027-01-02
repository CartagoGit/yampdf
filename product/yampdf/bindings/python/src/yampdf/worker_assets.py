"""Resolve a portable wheel's pinned worker on demand using only the stdlib."""
from __future__ import annotations

import hashlib
import http.client
import json
import os
import platform
import re
import stat
import struct
import sys
import sysconfig
import tempfile
import time
from contextlib import suppress
from pathlib import Path
from typing import BinaryIO, NamedTuple, Optional
from urllib import request
from urllib.parse import urljoin, urlsplit


_MANIFEST_LIMIT = 64 * 1024
_WORKER_LIMIT = 64 * 1024 * 1024
_CHUNK_BYTES = 256 * 1024
_DOWNLOAD_SECONDS = 120
_SOCKET_SECONDS = 15
_VERSION = r"(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-(?:alpha|beta)\.(?:0|[1-9][0-9]*))?"
_TARGET = r"(?:linux-(?:x64|arm64)-(?:glibc|musl)|(?:macos|windows)-(?:x64|arm64))"
_RELEASE_BASE = "https://github.com/CartagoGit/yampdf/releases/download/"
_ASSET_HOSTS = frozenset(("release-assets.githubusercontent.com", "objects.githubusercontent.com"))
_REDIRECT_STATUSES = frozenset((301, 302, 303, 307, 308))
_MAX_REDIRECTS = 5


class WorkerAssetError(Exception):
    """The wheel could not select, verify or provision its worker."""


class _Asset(NamedTuple):
    filename: str
    bytes: int
    sha256: str


def _linux_libc() -> Optional[str]:
    try:
        version = os.confstr("CS_GNU_LIBC_VERSION")
    except (AttributeError, OSError, ValueError):
        version = None
    if version and version.startswith("glibc "):
        return "glibc"
    # Alpine and musllinux builds expose the ABI without executing ldd or
    # searching PATH. Fail closed if there is no recognizable runtime ABI.
    for field in ("MULTIARCH", "SOABI"):
        if re.search(r"(?:^|-)musl(?:-|$)", sysconfig.get_config_var(field) or ""):
            return "musl"
    return None


def _runtime_target() -> str:
    architecture = {
        "x86_64": "x64", "amd64": "x64", "aarch64": "arm64", "arm64": "arm64",
    }.get(platform.machine().lower())
    operating_system = {"linux": "linux", "darwin": "macos", "win32": "windows"}.get(sys.platform)
    if architecture is None or operating_system is None or struct.calcsize("P") != 8:
        raise WorkerAssetError("No verified YamPdf worker for this operating system and CPU")
    target = f"{operating_system}-{architecture}"
    if operating_system == "linux":
        libc = _linux_libc()
        if libc is None:
            raise WorkerAssetError("Cannot determine the Linux libc for the verified YamPdf worker")
        target += f"-{libc}"
    return target


def _packaged_asset(target: str, core_version: str) -> tuple[str, _Asset]:
    try:
        with Path(__file__).with_name("worker-assets.json").open("rb") as file:
            raw = file.read(_MANIFEST_LIMIT + 1)
        if len(raw) > _MANIFEST_LIMIT:
            raise ValueError("manifest exceeds its size limit")
        manifest = json.loads(raw)
    except FileNotFoundError as error:
        raise WorkerAssetError("This Python distribution has no certified worker manifest. Set YAMPDF_WORKER or install a certified wheel") from error
    except (OSError, ValueError) as error:
        raise WorkerAssetError("Could not read the packaged YamPdf worker manifest") from error
    if not isinstance(manifest, dict):
        raise WorkerAssetError("Invalid packaged YamPdf worker manifest")
    schema = manifest.get("schemaVersion")
    release = manifest.get("releaseTag")
    revision = manifest.get("revision")
    assets = manifest.get("assets")
    if (type(schema) is not int or schema != 1
            or not isinstance(release, str) or not re.fullmatch("v" + _VERSION, release)
            or not isinstance(revision, str) or not re.fullmatch("[a-f0-9]{40}", revision)
            or not re.fullmatch(_VERSION, core_version) or manifest.get("coreVersion") != core_version
            or not isinstance(assets, list) or not 1 <= len(assets) <= 32):
        raise WorkerAssetError("Invalid packaged YamPdf worker manifest identity")

    by_target = {}
    for entry in assets:
        if not isinstance(entry, dict):
            raise WorkerAssetError("Invalid packaged YamPdf worker asset")
        name, filename, size, digest = (entry.get(key) for key in ("target", "filename", "bytes", "sha256"))
        if not isinstance(name, str) or not re.fullmatch(_TARGET, name) or name in by_target:
            raise WorkerAssetError("Invalid or duplicate packaged YamPdf worker target")
        expected_filename = f"yampdf-worker-{name}" + (".exe" if name.startswith("windows-") else "")
        if (filename != expected_filename or type(size) is not int or not 1 <= size <= _WORKER_LIMIT
                or not isinstance(digest, str) or not re.fullmatch("[a-f0-9]{64}", digest)):
            raise WorkerAssetError("Invalid packaged YamPdf worker size, digest or filename")
        by_target[name] = _Asset(filename, size, digest)
    if target not in by_target:
        raise WorkerAssetError(f"No verified YamPdf worker in this wheel for {target}")
    return release, by_target[target]


def _cache_root() -> Path:
    override = os.environ.get("YAMPDF_WORKER_CACHE")
    if override:
        return Path(override).absolute()
    local_app_data = os.environ.get("LOCALAPPDATA")
    if sys.platform == "win32" and local_app_data:
        return Path(local_app_data).absolute() / "YamPdf" / "worker-cache"
    return Path.home() / ".cache" / "yampdf" / "workers"


def _verified_cache(path: Path, asset: _Asset) -> bool:
    try:
        original = path.lstat()
        if not stat.S_ISREG(original.st_mode) or original.st_size != asset.bytes:
            return False
        flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0)
        with os.fdopen(os.open(path, flags), "rb") as file:
            actual = os.fstat(file.fileno())
            if (not stat.S_ISREG(actual.st_mode) or actual.st_size != asset.bytes
                    or not os.path.samestat(original, actual)
                    or (os.name != "nt" and not actual.st_mode & 0o111)):
                return False
            digest = hashlib.sha256()
            remaining = asset.bytes
            while remaining:
                chunk = file.read(min(remaining, _CHUNK_BYTES))
                if not chunk:
                    return False
                digest.update(chunk)
                remaining -= len(chunk)
            return not file.read(1) and digest.hexdigest() == asset.sha256
    except OSError:
        return False


class _ManualStatus(request.HTTPErrorProcessor):
    def http_response(self, req, response):
        return response

    https_response = http_response


def _release_response(url: str, deadline: float):
    opener = request.build_opener(_ManualStatus())
    release_path = urlsplit(url).path
    for hop in range(_MAX_REDIRECTS + 1):
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise WorkerAssetError("YamPdf worker download exceeded the time limit")
        download = request.Request(url, headers={"Accept": "application/octet-stream", "Accept-Encoding": "identity"})
        response = opener.open(download, timeout=min(_SOCKET_SECONDS, remaining))
        if response.status not in _REDIRECT_STATUSES:
            return response
        # Closing avoids reading an arbitrary redirect response body.
        with response:
            location = response.headers.get("Location")
        if not location or hop == _MAX_REDIRECTS:
            raise WorkerAssetError("YamPdf worker download received an invalid or excessive redirect")
        url = urljoin(url, location)
        target = urlsplit(url)
        canonical_path = target.netloc == "github.com" and target.path == release_path
        if target.scheme != "https" or target.fragment or not (canonical_path or target.netloc in _ASSET_HOSTS):
            raise WorkerAssetError("YamPdf worker download redirected outside the approved release hosts")


def _download_asset(url: str, asset: _Asset, destination: BinaryIO) -> None:
    deadline = time.monotonic() + _DOWNLOAD_SECONDS
    try:
        with _release_response(url, deadline) as response:
            if response.status != 200:
                raise WorkerAssetError("YamPdf worker release did not return a complete asset")
            content_length = response.headers.get("Content-Length")
            if content_length is not None and (
                    not re.fullmatch("[0-9]{1,8}", content_length) or int(content_length) != asset.bytes):
                raise WorkerAssetError("YamPdf worker Content-Length does not match the manifest")
            digest = hashlib.sha256()
            remaining = asset.bytes
            while True:
                if time.monotonic() >= deadline:
                    raise WorkerAssetError("YamPdf worker download exceeded the time limit")
                chunk = response.read1(min(_CHUNK_BYTES, remaining + 1))
                if not chunk:
                    break
                remaining -= len(chunk)
                if remaining < 0:
                    raise WorkerAssetError("YamPdf worker download exceeded the manifest size")
                digest.update(chunk)
                destination.write(chunk)
            if remaining or digest.hexdigest() != asset.sha256:
                raise WorkerAssetError("YamPdf worker download did not match the manifest size and SHA-256")
    except (OSError, http.client.HTTPException, ValueError) as error:
        raise WorkerAssetError("Could not download the verified YamPdf worker from its GitHub release") from error


def provision_worker(core_version: str) -> Path:
    """Return a verified, executable copy of this wheel's single platform worker."""
    release, asset = _packaged_asset(_runtime_target(), core_version)
    path = _cache_root() / release / asset.sha256 / asset.filename
    if _verified_cache(path, asset):
        return path
    if os.environ.get("YAMPDF_OFFLINE", "").strip().lower() in {"1", "true", "yes"}:
        raise WorkerAssetError(f"Verified worker {asset.filename} is unavailable in the offline cache")

    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    temporary: Optional[Path] = None
    try:
        with tempfile.NamedTemporaryFile(mode="wb", prefix=f".{asset.filename}.", suffix=".partial",
                                         dir=path.parent, delete=False) as file:
            temporary = Path(file.name)
            _download_asset(f"{_RELEASE_BASE}{release}/{asset.filename}", asset, file)
            file.flush()
            os.fsync(file.fileno())
        if os.name != "nt":
            temporary.chmod(0o755)
        if not _verified_cache(path, asset):
            os.replace(temporary, path)
        return path
    except OSError:
        # Windows can refuse to replace a worker a concurrent caller is
        # already executing. Accept that winner only after verifying it.
        if _verified_cache(path, asset):
            return path
        raise
    finally:
        if temporary is not None:
            with suppress(FileNotFoundError):
                temporary.unlink()
