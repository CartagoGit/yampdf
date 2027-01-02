// Managed worker provisioning uses Go's standard library to keep ordinary module consumers self-contained.
package yampdf

import (
	"context"
	"crypto/sha256"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
)

//go:embed worker-assets.json
var workerManifest []byte

// Bound concurrent downloads within one application; independent processes publish only verified atomic winners.
var workerDownloadSlot = make(chan struct{}, 1)

const workerReleaseBase = "https://github.com/CartagoGit/yampdf/releases/download/"
const maxWorkerBytes = 64 * 1024 * 1024

var versionPattern = regexp.MustCompile(`^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-(alpha|beta)\.(0|[1-9][0-9]*))?$`)
var targetPattern = regexp.MustCompile(`^(linux-(x64|arm64)-(glibc|musl)|(macos|windows)-(x64|arm64))$`)
var digestPattern = regexp.MustCompile(`^[a-f0-9]{64}$`)
var revisionPattern = regexp.MustCompile(`^[a-f0-9]{40}$`)

type workerAsset struct {
	Target   string `json:"target"`
	Filename string `json:"filename"`
	Bytes    int64  `json:"bytes"`
	SHA256   string `json:"sha256"`
}

type workerAssetManifest struct {
	SchemaVersion int           `json:"schemaVersion"`
	ReleaseTag    string        `json:"releaseTag"`
	Revision      string        `json:"revision"`
	CoreVersion   string        `json:"coreVersion"`
	Assets        []workerAsset `json:"assets"`
}

func selectWorker(raw []byte, target string) (string, workerAsset, error) {
	var manifest workerAssetManifest
	if len(raw) > 64*1024 || json.Unmarshal(raw, &manifest) != nil || manifest.SchemaVersion != 1 ||
		!strings.HasPrefix(manifest.ReleaseTag, "v") || !versionPattern.MatchString(strings.TrimPrefix(manifest.ReleaseTag, "v")) ||
		!revisionPattern.MatchString(manifest.Revision) || !versionPattern.MatchString(manifest.CoreVersion) || len(manifest.Assets) != 8 {
		return "", workerAsset{}, errors.New("invalid certified worker manifest")
	}
	seen := map[string]bool{}
	var selected workerAsset
	for _, asset := range manifest.Assets {
		filename := "yampdf-worker-" + asset.Target
		if strings.HasPrefix(asset.Target, "windows-") {
			filename += ".exe"
		}
		if !targetPattern.MatchString(asset.Target) || seen[asset.Target] || asset.Filename != filename ||
			asset.Bytes < 1 || asset.Bytes > maxWorkerBytes || !digestPattern.MatchString(asset.SHA256) {
			return "", workerAsset{}, errors.New("invalid certified worker asset")
		}
		seen[asset.Target] = true
		if asset.Target == target {
			selected = asset
		}
	}
	if selected.Target == "" {
		return "", workerAsset{}, errors.New("no certified worker for this platform")
	}
	return manifest.ReleaseTag, selected, nil
}

func workerTarget(goos, arch, libc string) (string, error) {
	platform, architecture := map[string]string{"linux": "linux", "darwin": "macos", "windows": "windows"}[goos], map[string]string{"amd64": "x64", "arm64": "arm64"}[arch]
	if platform == "" || architecture == "" {
		return "", errors.New("no certified worker for this platform")
	}
	target := platform + "-" + architecture
	if platform == "linux" {
		if libc != "glibc" && libc != "musl" {
			return "", errors.New("cannot establish the Linux libc for the certified worker")
		}
		target += "-" + libc
	}
	return target, nil
}

func linuxWorkerLibc() string {
	// Go binaries may be static. Use the actual runtime loaders, never PATH or ldd.
	architecture := map[string]string{"amd64": "x86_64", "arm64": "aarch64"}[runtime.GOARCH]
	if architecture == "" {
		return ""
	}
	musl := false
	glibc := false
	for _, directory := range []string{"/lib", "/lib64", "/usr/lib", "/usr/lib64", "/lib/" + architecture + "-linux-gnu"} {
		if info, err := os.Stat(filepath.Join(directory, "ld-musl-"+architecture+".so.1")); err == nil && info.Mode().IsRegular() {
			musl = true
		}
		loader := "ld-linux-aarch64.so.1"
		if architecture == "x86_64" {
			loader = "ld-linux-x86-64.so.2"
		}
		if info, err := os.Stat(filepath.Join(directory, loader)); err == nil && info.Mode().IsRegular() {
			glibc = true
		}
	}
	if musl == glibc {
		return ""
	}
	if musl {
		return "musl"
	}
	return "glibc"
}

func verifiedWorker(path string, asset workerAsset) bool {
	before, err := os.Lstat(path)
	if err != nil || !before.Mode().IsRegular() || before.Size() != asset.Bytes || !secureCacheObject(path, before, false) || (runtime.GOOS != "windows" && before.Mode().Perm()&0111 == 0) {
		return false
	}
	file, err := os.Open(path)
	if err != nil {
		return false
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !os.SameFile(before, info) || !secureCacheObject(path, info, false) {
		return false
	}
	hash := sha256.New()
	count, err := io.Copy(hash, io.LimitReader(file, asset.Bytes+1))
	return err == nil && count == asset.Bytes && hex.EncodeToString(hash.Sum(nil)) == asset.SHA256
}

func validateCacheAncestors(path string) error {
	for dir := path; ; dir = filepath.Dir(dir) {
		info, err := os.Lstat(dir)
		if err != nil && !os.IsNotExist(err) || err == nil && (!info.IsDir() || info.Mode()&os.ModeSymlink != 0 || !secureCacheObject(dir, info, true)) {
			return errors.New("unsafe worker cache ancestor")
		}
		if filepath.Dir(dir) == dir {
			return nil
		}
	}
}

func privateWorkerDirectory(root string, parts ...string) (string, error) {
	if !filepath.IsAbs(root) {
		return "", errors.New("worker cache root must be absolute")
	}
	if err := validateCacheAncestors(root); err != nil {
		return "", err
	}
	if err := os.MkdirAll(root, 0700); err != nil {
		return "", err
	}
	if info, err := os.Lstat(root); err != nil || !info.IsDir() || info.Mode()&os.ModeSymlink != 0 || !secureCacheObject(root, info, false) {
		return "", errors.New("unsafe worker cache root")
	}
	for _, part := range parts {
		root = filepath.Join(root, part)
		if err := os.Mkdir(root, 0700); err != nil && !os.IsExist(err) {
			return "", err
		}
		info, err := os.Lstat(root)
		if err != nil || !info.IsDir() || info.Mode()&os.ModeSymlink != 0 ||
			!secureCacheObject(root, info, false) {
			return "", errors.New("unsafe worker cache directory")
		}
	}
	return root, nil
}

func approvedWorkerRedirect(original *url.URL, request *http.Request, via []*http.Request) error {
	target := request.URL
	if len(via) > 5 || target.Scheme != "https" || target.User != nil || target.Fragment != "" ||
		!(target.Host == "github.com" && target.Path == original.Path ||
			target.Host == "release-assets.githubusercontent.com" || target.Host == "objects.githubusercontent.com") {
		return errors.New("worker download redirected outside certified release hosts")
	}
	return nil
}

func downloadWorker(ctx context.Context, address string, asset workerAsset, file io.Writer) error {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil {
		return err
	}
	request.Header.Set("Accept", "application/octet-stream")
	request.Header.Set("Accept-Encoding", "identity")
	client := &http.Client{CheckRedirect: func(next *http.Request, via []*http.Request) error {
		return approvedWorkerRedirect(request.URL, next, via)
	}}
	response, err := client.Do(request)
	if err != nil {
		return errors.New("could not download certified worker")
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK || response.ContentLength >= 0 && response.ContentLength != asset.Bytes {
		return errors.New("worker response differs from the certified manifest")
	}
	hash := sha256.New()
	count, err := io.Copy(io.MultiWriter(file, hash), io.LimitReader(response.Body, asset.Bytes+1))
	if err != nil || count != asset.Bytes || hex.EncodeToString(hash.Sum(nil)) != asset.SHA256 {
		return errors.New("worker download failed certified length or digest verification")
	}
	return nil
}

func managedWorker(ctx context.Context, allowDownload bool) (string, error) {
	target, err := workerTarget(runtime.GOOS, runtime.GOARCH, linuxWorkerLibc())
	if err != nil {
		return "", err
	}
	release, asset, err := selectWorker(workerManifest, target)
	if err != nil {
		return "", err
	}
	root, err := os.UserCacheDir()
	if err != nil {
		return "", err
	}
	if !filepath.IsAbs(root) {
		return "", errors.New("worker cache root must be absolute")
	}
	root = filepath.Clean(root)
	if err := validateCacheAncestors(root); err != nil {
		return "", err
	}
	path := filepath.Join(root, "yampdf", "workers", release, asset.SHA256, asset.Filename)
	// Never use a symlinked managed cache directory, even for warm use.
	for dir := filepath.Dir(path); dir != filepath.Dir(dir); dir = filepath.Dir(dir) {
		info, err := os.Lstat(dir)
		if err != nil && !os.IsNotExist(err) || err == nil && (!info.IsDir() || info.Mode()&os.ModeSymlink != 0 || !secureCacheObject(dir, info, false)) {
			return "", errors.New("unsafe worker cache directory")
		}
		if dir == root {
			break
		}
	}
	if verifiedWorker(path, asset) {
		return path, nil
	}
	offline := strings.ToLower(strings.TrimSpace(os.Getenv("YAMPDF_OFFLINE")))
	if !allowDownload || offline == "1" || offline == "true" || offline == "yes" {
		return "", fmt.Errorf("certified worker unavailable in cache; use an online operation or set YAMPDF_WORKER")
	}
	select {
	case workerDownloadSlot <- struct{}{}:
		defer func() { <-workerDownloadSlot }()
	case <-ctx.Done():
		return "", ctx.Err()
	}
	if verifiedWorker(path, asset) {
		return path, nil
	}
	dir, err := privateWorkerDirectory(root, "yampdf", "workers", release, asset.SHA256)
	if err != nil {
		return "", err
	}
	temp, err := os.CreateTemp(dir, ".worker-*.partial")
	if err != nil {
		return "", err
	}
	defer os.Remove(temp.Name())
	defer temp.Close()
	if err := downloadWorker(ctx, workerReleaseBase+release+"/"+asset.Filename, asset, temp); err != nil {
		return "", err
	}
	if err := temp.Sync(); err != nil {
		return "", err
	}
	if err := temp.Chmod(0700); err != nil {
		return "", err
	}
	if err := temp.Close(); err != nil {
		return "", err
	}
	if !verifiedWorker(path, asset) {
		if err := os.Rename(temp.Name(), path); err != nil && !verifiedWorker(path, asset) {
			return "", err
		}
	}
	if !verifiedWorker(path, asset) {
		return "", errors.New("worker activation failed verification")
	}
	return path, nil
}
