package yampdf

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestManagedWorkerManifest(t *testing.T) {
	var embedded struct {
		ReleaseTag string `json:"releaseTag"`
	}
	if err := json.Unmarshal(workerManifest, &embedded); err != nil || embedded.ReleaseTag == "" {
		t.Fatalf("embedded release tag: %q, %v", embedded.ReleaseTag, err)
	}
	for _, target := range []string{"linux-x64-glibc", "linux-x64-musl", "linux-arm64-glibc", "linux-arm64-musl", "macos-x64", "macos-arm64", "windows-x64", "windows-arm64"} {
		release, asset, err := selectWorker(workerManifest, target)
		if err != nil || release != embedded.ReleaseTag || asset.Target != target {
			t.Fatalf("%s: %v", target, err)
		}
	}
	invalid := []byte(strings.Replace(string(workerManifest), "yampdf-worker-linux-x64-glibc", "../worker", 1))
	if _, _, err := selectWorker(invalid, "macos-x64"); err == nil {
		t.Fatal("accepted unsafe other target")
	}
	if _, err := workerTarget("linux", "amd64", ""); err == nil {
		t.Fatal("accepted ambiguous libc")
	}
	if target, err := workerTarget("darwin", "arm64", ""); err != nil || target != "macos-arm64" {
		t.Fatal(target, err)
	}
}

func TestManagedWorkerInertAndExplicitPrecedence(t *testing.T) {
	t.Setenv("YAMPDF_WORKER", "")
	t.Setenv("YAMPDF_OFFLINE", "true")
	root := t.TempDir()
	t.Setenv("XDG_CACHE_HOME", root)
	t.Setenv("HOME", root)
	t.Setenv("LOCALAPPDATA", root)
	client, err := New(Config{})
	if err != nil {
		t.Fatal(err)
	}
	if client.worker != "" {
		t.Skip("adjacent worker takes precedence")
	}
	ctx := context.Background()
	for _, invalid := range []Job{
		{},
		{"htmlFile": 42},
		{"html": "<p>inline</p>", "htmlFile": "entry.html"},
		{"html": "<p>inline</p>", "htmlFile": false},
	} {
		_, err = client.Render(ctx, invalid)
		requireCode(t, err, "INVALID_INPUT")
	}
	path := "entry.html"
	for _, valid := range []Job{
		{"html": "<p>offline</p>"},
		{"html": ""},
		{"htmlFile": path, "baseDir": root, "js": false},
		{"html": nil, "htmlFile": &path},
	} {
		_, err = client.Render(ctx, valid)
		requireCode(t, err, "ENGINE_UNAVAILABLE")
	}
	entries, err := os.ReadDir(root)
	if err != nil || len(entries) != 0 {
		t.Fatal(entries, err)
	}
	if _, err := New(Config{WorkerPath: filepath.Join(root, "missing")}); err == nil {
		t.Fatal("explicit missing worker fell back")
	}
	worker, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	explicit, err := New(Config{WorkerPath: worker})
	if err != nil || explicit.worker != worker {
		t.Fatal(explicit, err)
	}
}

func TestManagedWorkerIntegrityAndRedirect(t *testing.T) {
	root := t.TempDir()
	data := []byte("synthetic worker bytes")
	digest := sha256.Sum256(data)
	asset := workerAsset{Bytes: int64(len(data)), SHA256: hex.EncodeToString(digest[:])}
	path := filepath.Join(root, "worker")
	if err := os.WriteFile(path, data, 0700); err != nil {
		t.Fatal(err)
	}
	if !verifiedWorker(path, asset) {
		t.Fatal("verified fixture rejected")
	}
	if err := os.WriteFile(path, []byte("synthetic worker bytez"), 0700); err != nil {
		t.Fatal(err)
	}
	if verifiedWorker(path, asset) {
		t.Fatal("corrupt bytes accepted")
	}
	if runtime.GOOS != "windows" {
		if err := os.Symlink(root, filepath.Join(root, "link")); err != nil {
			t.Fatal(err)
		}
		if _, err := privateWorkerDirectory(root, "link", "child"); err == nil {
			t.Fatal("symlink accepted")
		}
	}
	original, _ := url.Parse(workerReleaseBase + "v0.37.0/worker")
	for _, address := range []string{"http://github.com/x", "https://example.com/x", "https://github.com/other", "https://release-assets.githubusercontent.com:444/x", "https://user@release-assets.githubusercontent.com/x"} {
		request, _ := http.NewRequest("GET", address, nil)
		if approvedWorkerRedirect(original, request, nil) == nil {
			t.Fatal("accepted", address)
		}
	}
	request, _ := http.NewRequest("GET", "https://release-assets.githubusercontent.com/x", nil)
	if err := approvedWorkerRedirect(original, request, nil); err != nil {
		t.Fatal(err)
	}
}

// TestManagedWorkerPublicAssets exercises the ordinary consumer path with the
// certified public worker. The external harness supplies a fresh isolated
// cache for cold mode and physically disables networking for warm mode.
func TestManagedWorkerPublicAssets(t *testing.T) {
	mode := os.Getenv("YAMPDF_GO_MANAGED_PROOF")
	if mode != "cold" && mode != "warm" {
		t.Skip("opt-in public asset proof")
	}
	if os.Getenv("YAMPDF_WORKER") != "" || os.Getenv("YAMPDF_ENGINE") != "" || os.Getenv("YAMPDF_CHROME") != "" {
		t.Fatal("unexpected override")
	}
	client, err := New(Config{})
	if err != nil || client.worker != "" {
		t.Fatal(client, err)
	}
	ctx := context.Background()
	if mode == "cold" {
		dir := t.TempDir()
		path := filepath.Join(dir, "fixture.pdf")
		if err := os.WriteFile(path, fixture(174), 0600); err != nil {
			t.Fatal(err)
		}
		inspection, err := client.InspectWithOptions(ctx, path, InspectOptions{})
		if err != nil || inspection.Pages != 1 {
			t.Fatal(inspection, err)
		}
		merged, err := client.MergeBytes(ctx, [][]byte{fixture(174), fixture(250)})
		if err != nil || !bytes.HasPrefix(merged, []byte("%PDF-")) {
			t.Fatal(err)
		}
		root, err := os.UserCacheDir()
		if err != nil {
			t.Fatal(err)
		}
		if _, err := os.Stat(filepath.Join(root, "yampdf", "engine")); !os.IsNotExist(err) {
			t.Fatal("PDF-only operations activated browser", err)
		}
		t.Log("cold inspect and merge succeeded without browser activation")
	}
	dir := t.TempDir()
	const html = "<p>YamPdf Go managed consumer</p>"
	fields := Job{"html": html, "size": "A5"}
	if mode == "warm" {
		if err := os.WriteFile(filepath.Join(dir, "entry.html"), []byte(html), 0600); err != nil {
			t.Fatal(err)
		}
		fields = Job{"htmlFile": "entry.html", "baseDir": dir, "size": "A5", "js": false}
		worker, err := managedWorker(ctx, false)
		if err != nil {
			t.Fatal(err)
		}
		explicit, err := New(Config{WorkerPath: worker})
		if err != nil {
			t.Fatal(err)
		}
		pdf, err := explicit.Render(ctx, fields)
		if err != nil || !bytes.HasPrefix(pdf, []byte("%PDF-")) {
			t.Fatal("explicit file render", err)
		}
	}
	pdf, err := client.Render(ctx, fields)
	if err != nil || !bytes.HasPrefix(pdf, []byte("%PDF-")) {
		t.Fatal("managed render", err)
	}
	output := filepath.Join(dir, "one.pdf")
	if _, err := client.Save(ctx, pdf, output, false); err != nil {
		t.Fatal(err)
	}
	inspection, err := client.InspectWithOptions(ctx, output, InspectOptions{})
	if err != nil || inspection.Pages != 1 {
		t.Fatal(inspection, err)
	}
	merged, err := client.MergeBytes(ctx, [][]byte{pdf, pdf})
	if err != nil {
		t.Fatal(err)
	}
	mergedPath := filepath.Join(dir, "merged.pdf")
	if _, err := client.Save(ctx, merged, mergedPath, false); err != nil {
		t.Fatal(err)
	}
	inspection, err = client.InspectWithOptions(ctx, mergedPath, InspectOptions{})
	if err != nil || inspection.Pages != 2 {
		t.Fatal(inspection, err)
	}
	if outputDir := os.Getenv("YAMPDF_GO_PROOF_OUTPUT"); outputDir != "" {
		if err := os.WriteFile(filepath.Join(outputDir, mode+".pdf"), pdf, 0600); err != nil {
			t.Fatal(err)
		}
	}
	t.Logf("managed %s: %d bytes, render/save/inspect/merge/save/inspect passed", mode, len(pdf))
	if mode == "cold" && runtime.GOOS == "linux" {
		// Distinct empty cache: race two first-use downloaders without launching two browsers.
		t.Setenv("XDG_CACHE_HOME", t.TempDir())
		results := make(chan string, 2)
		failures := make(chan error, 2)
		for i := 0; i < 2; i++ {
			go func() { path, err := managedWorker(ctx, true); results <- path; failures <- err }()
		}
		first, second := <-results, <-results
		if e1, e2 := <-failures, <-failures; e1 != nil || e2 != nil || first == "" || first != second {
			t.Fatal(first, second, e1, e2)
		}
		entries, err := os.ReadDir(filepath.Dir(first))
		if err != nil || len(entries) != 1 {
			t.Fatal(entries, err)
		}
		t.Log("concurrent activation selected one verified worker and removed temporary files")
	}
}

func TestManagedWorkerCacheProtection(t *testing.T) {
	if runtime.GOOS != "linux" && runtime.GOOS != "darwin" {
		t.Skip("Unix ownership and mode assertions")
	}
	base := t.TempDir()
	ancestor := filepath.Join(base, "shared")
	root := filepath.Join(ancestor, "cache")
	if err := os.MkdirAll(root, 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.Chmod(ancestor, 0777); err != nil {
		t.Fatal(err)
	}
	if _, err := privateWorkerDirectory(root, "workers"); err == nil {
		t.Fatal("accepted replaceable nonsticky ancestor")
	}
	if err := os.Chmod(ancestor, 0777|os.ModeSticky); err != nil {
		t.Fatal(err)
	}
	if _, err := privateWorkerDirectory(root, "workers"); err != nil {
		t.Fatal(err)
	}
	if err := os.Chmod(root, 0777|os.ModeSticky); err != nil {
		t.Fatal(err)
	}
	if _, err := privateWorkerDirectory(root, "workers"); err == nil {
		t.Fatal("accepted writable cache root")
	}
	if err := os.Chmod(root, 0700); err != nil {
		t.Fatal(err)
	}
	data := []byte("worker")
	digest := sha256.Sum256(data)
	asset := workerAsset{Bytes: int64(len(data)), SHA256: hex.EncodeToString(digest[:])}
	path := filepath.Join(root, "workers", "worker")
	if err := os.WriteFile(path, data, 0700); err != nil {
		t.Fatal(err)
	}
	if !verifiedWorker(path, asset) {
		t.Fatal("rejected harmless worker")
	}
	if err := os.Chmod(path, 0777); err != nil {
		t.Fatal(err)
	}
	if verifiedWorker(path, asset) {
		t.Fatal("accepted writable worker")
	}
	if os.Geteuid() == 0 {
		if err := os.Chmod(path, 0700); err != nil {
			t.Fatal(err)
		}
		if err := os.Chown(path, 65534, 65534); err != nil {
			t.Fatal(err)
		}
		if verifiedWorker(path, asset) {
			t.Fatal("accepted foreign owned worker")
		}
		if err := os.Chown(root, 65534, 65534); err != nil {
			t.Fatal(err)
		}
		if _, err := privateWorkerDirectory(root, "workers"); err == nil {
			t.Fatal("accepted foreign owned cache directory")
		}
	}
}
