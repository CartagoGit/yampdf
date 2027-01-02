package yampdf

import (
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestMain(m *testing.M) {
	switch os.Getenv("YAMPDF_OFFLINE") {
	case "__yampdf_environment_fixture__":
		home := os.Getenv("YAMPDF_HOME")
		dotnetCasing := runtime.GOOS == "windows" && home == "__yampdf_dotnet_windows_casing__"
		if (home != "synthetic-home" && !dotnetCasing) || os.Getenv("TEMP") == "" ||
			os.Getenv("YAMPDF_SIGNER_CONFIG") != "" || os.Getenv("YAMPDF_UNRELATED_TEST_MARKER") != "" {
			os.Exit(20)
		}
		if runtime.GOOS == "windows" && os.Getenv("SystemRoot") == "" {
			os.Exit(22)
		}
		if dotnetCasing {
			systemRoot := false
			for _, entry := range os.Environ() {
				if strings.HasPrefix(entry, "SystemRoot=") {
					systemRoot = true
				}
				if strings.HasPrefix(entry, "SYSTEMROOT=") || strings.HasPrefix(entry, "systemroot=") {
					os.Exit(23)
				}
			}
			if !systemRoot {
				os.Exit(24)
			}
		}
		_, _ = io.Copy(io.Discard, os.Stdin)
		if _, err := os.Stdout.Write(frame(`{"ok":true,"kind":"pdf","payloadLength":0}`, nil)); err != nil {
			os.Exit(21)
		}
		os.Exit(0)
	case "__yampdf_legacy_catalog_fixture__":
		var job struct {
			Operation string `json:"operation"`
		}
		if err := json.NewDecoder(os.Stdin).Decode(&job); err != nil || job.Operation != "inspect" {
			os.Exit(20)
		}
		body := []byte(`{"pages":1,"boxesMm":[{"w":148,"h":210}],"encrypted":false}`)
		header := fmt.Sprintf(`{"ok":true,"kind":"json","payloadLength":%d}`, len(body))
		if _, err := os.Stdout.Write(frame(header, body)); err != nil {
			os.Exit(21)
		}
		os.Exit(0)
	}
	os.Exit(m.Run())
}

func TestInspectWithOptionsRejectsLegacyCatalogResponse(t *testing.T) {
	worker, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("YAMPDF_OFFLINE", "__yampdf_legacy_catalog_fixture__")
	client, err := New(Config{WorkerPath: worker})
	if err != nil {
		t.Fatal(err)
	}
	_, err = client.InspectWithOptions(context.Background(), "legacy.pdf", InspectOptions{IncludeCatalog: true})
	requireCode(t, err, "UNSUPPORTED_CAPABILITY")

	result, err := client.InspectWithOptions(context.Background(), "legacy.pdf", InspectOptions{})
	if err != nil || result.Pages != 1 || result.Catalog != nil {
		t.Fatalf("legacy ordinary inspect changed shape: %+v, %v", result, err)
	}
}

func frame(header string, data []byte) []byte {
	buffer := binary.BigEndian.AppendUint32(nil, uint32(len(header)))
	return append(append(buffer, header...), data...)
}

func requireCode(t *testing.T, err error, code string) {
	t.Helper()
	var diagnostic *Diagnostic
	if !errors.As(err, &diagnostic) || diagnostic.Code != code {
		t.Fatalf("wanted %s, got %v", code, err)
	}
}

func TestFrames(t *testing.T) {
	data := []byte{0x25, 0x00, 0xff}
	raw := frame(`{"ok":true,"kind":"pdf","payloadLength":3}`, data)
	got, err := decodeFrame(raw, "merge", "pdf")
	if err != nil || !bytes.Equal(data, got) {
		t.Fatalf("payload mismatch: %v, %v", got, err)
	}
	for _, broken := range [][]byte{
		raw[:3], raw[:len(raw)-1], append(raw, 0), frame(`{"ok":true,"kind":"pdf"}`, nil),
		frame(`{"ok":true,"kind":"pdf","payloadLength":1.5}`, data),
		frame(`{"ok":true,"kind":"json","payloadLength":3}`, data),
	} {
		_, err := decodeFrame(broken, "merge", "pdf")
		requireCode(t, err, "IO_ERROR")
	}
	_, err = decodeFrame(frame(`{"ok":false,"code":"PDF_INVALID","operation":"merge","message":"bad source"}`, nil), "merge", "pdf")
	requireCode(t, err, "PDF_INVALID")
}

func TestOutputLimitCannotBeBypassedByIOCopy(t *testing.T) {
	output := &boundedOutput{limit: 3}
	if _, err := io.Copy(output, bytes.NewReader([]byte("1234"))); err == nil {
		t.Fatal("oversized output was not refused")
	}
}

func TestMergeBytePreflight(t *testing.T) {
	var client Client
	for _, inputs := range [][][]byte{nil, {nil}, make([][]byte, maxInputs+1), {make([]byte, maxPdfBytes+1)}} {
		_, err := client.MergeBytes(context.Background(), inputs)
		requireCode(t, err, "INVALID_INPUT")
	}
}

func TestWorkerEnvironmentProjection(t *testing.T) {
	source := []string{"YAMPDF_OFFLINE=1", "YAMPDF_SIGNER_CONFIG=secret", "UNRELATED_TEST_MARKER=secret", "SystemRoot=C:\\Windows", "TMP=last"}
	filtered := filteredWorkerEnvironmentFrom(source)
	if !slices.Contains(filtered, "YAMPDF_OFFLINE=1") || !slices.Contains(filtered, "SystemRoot=C:\\Windows") || !slices.Contains(filtered, "TMP=last") || slices.Contains(filtered, "YAMPDF_SIGNER_CONFIG=secret") || slices.Contains(filtered, "UNRELATED_TEST_MARKER=secret") {
		t.Fatalf("worker environment is not allowlisted: %#v", filtered)
	}
}

func TestWorkerLaunchUsesAllowlistedEnvironment(t *testing.T) {
	executable, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("YAMPDF_OFFLINE", "__yampdf_environment_fixture__")
	t.Setenv("YAMPDF_HOME", "synthetic-home")
	t.Setenv("TEMP", "synthetic-temp")
	t.Setenv("YAMPDF_SIGNER_CONFIG", "synthetic-signer-secret")
	t.Setenv("YAMPDF_UNRELATED_TEST_MARKER", "synthetic-unrelated-secret")
	client, err := New(Config{WorkerPath: executable})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := client.MergeBytes(context.Background(), [][]byte{{1}}); err != nil {
		t.Fatalf("synthetic worker did not receive the expected projected environment: %v", err)
	}
}

func TestTimeoutUsesStableCode(t *testing.T) {
	if runtime.GOOS != "linux" {
		t.Skip("native Linux execution test")
	}
	dir := t.TempDir()
	file := filepath.Join(dir, "worker")
	pidFile := filepath.Join(dir, "pid")
	t.Setenv("TMPDIR", dir)
	if err := os.WriteFile(file, []byte("#!/bin/sh\nsleep 30 &\nprintf '%s' \"$!\" > \"$TMPDIR/pid\"\nwait\n"), 0700); err != nil {
		t.Fatal(err)
	}
	client, err := New(Config{WorkerPath: file, Timeout: 200 * time.Millisecond})
	if err != nil {
		t.Fatal(err)
	}
	_, err = client.Merge(context.Background(), []string{"unused.pdf"})
	requireCode(t, err, "RENDER_TIMEOUT")
	marker, err := os.ReadFile(pidFile)
	if err != nil {
		t.Fatalf("worker never started its child: %v", err)
	}
	pid, err := strconv.Atoi(strings.TrimSpace(string(marker)))
	if err != nil || pid < 2 {
		t.Fatalf("invalid child marker: %s", marker)
	}
	state, err := os.ReadFile(fmt.Sprintf("/proc/%d/status", pid))
	if err == nil && !bytes.Contains(state, []byte("	Z (zombie)")) {
		t.Fatalf("worker child %d still running after cancellation", pid)
	}
}

func fixture(width int) []byte {
	var pdf bytes.Buffer
	pdf.WriteString("%PDF-1.7\n")
	objects := []string{
		"<< /Type /Catalog /Pages 2 0 R >>",
		"<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
		fmt.Sprintf("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d 200] /Resources <<>> >>", width),
	}
	var offsets []int
	for n, object := range objects {
		offsets = append(offsets, pdf.Len())
		fmt.Fprintf(&pdf, "%d 0 obj\n%s\nendobj\n", n+1, object)
	}
	xref := pdf.Len()
	pdf.WriteString("xref\n0 4\n0000000000 65535 f \n")
	for _, offset := range offsets {
		fmt.Fprintf(&pdf, "%010d 00000 n \n", offset)
	}
	fmt.Fprintf(&pdf, "trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n", xref)
	return pdf.Bytes()
}

func TestActualWorkerByteAndPathParity(t *testing.T) {
	worker := os.Getenv("YAMPDF_GO_TEST_WORKER")
	if worker == "" {
		t.Skip("explicit native worker path required")
	}
	client, err := New(Config{WorkerPath: worker})
	if err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	input := [][]byte{fixture(174), fixture(250)}
	paths := []string{filepath.Join(dir, "first.pdf"), filepath.Join(dir, "second.pdf")}
	for i, path := range paths {
		if err := os.WriteFile(path, input[i], 0600); err != nil {
			t.Fatal(err)
		}
	}
	ctx, cancel := context.WithCancel(context.Background())
	t.Cleanup(cancel)
	if os.Getenv("YAMPDF_GO_TEST_RENDER") == "1" {
		rendered, err := client.Render(ctx, Job{"html": "<p>Packaged Go SDK</p>", "size": "A5"})
		if err != nil || !bytes.HasPrefix(rendered, []byte("%PDF-")) {
			t.Fatalf("native render did not return a PDF: %v", err)
		}
	}
	fromPath, err := client.Merge(ctx, paths)
	if err != nil {
		t.Fatal(err)
	}
	fromBytes, err := client.MergeBytes(ctx, input)
	if err != nil || !bytes.Equal(fromPath, fromBytes) {
		t.Fatalf("byte/path parity failure: %v", err)
	}
	output := filepath.Join(dir, "merged.pdf")
	if _, err := client.Save(ctx, fromBytes, output, false); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Save(ctx, fromBytes, output, false); err == nil {
		t.Fatal("save replaced the previous output")
	}
	info, err := client.Inspect(ctx, output)
	if err != nil {
		t.Fatal(err)
	}
	var report struct {
		Pages int `json:"pages"`
		Boxes []struct {
			Width float64 `json:"w"`
		} `json:"boxesMm"`
	}
	if err := json.Unmarshal(info, &report); err != nil || report.Pages != 2 || len(report.Boxes) != 2 || report.Boxes[0].Width >= report.Boxes[1].Width {
		t.Fatalf("ordered page metadata mismatch: %s, %v", info, err)
	}
	defaultResult, err := client.InspectWithOptions(ctx, output, InspectOptions{})
	if err != nil || defaultResult.Catalog != nil || defaultResult.Pages != 2 {
		t.Fatalf("default typed inspect changed shape: %+v, %v", defaultResult, err)
	}
	optInResult, err := client.InspectWithOptions(ctx, output, InspectOptions{IncludeCatalog: true})
	if err != nil || optInResult.Catalog == nil {
		t.Fatalf("catalog opt-in was not projected: %+v, %v", optInResult, err)
	}
	fileOutput := filepath.Join(dir, "file-merged.pdf")
	published, err := client.MergeFiles(ctx, paths, fileOutput, FileMergeOptions{})
	if err != nil || published != fileOutput {
		t.Fatalf("invalid file publication: %s, %v", published, err)
	}
	firstInfo, err := client.Inspect(ctx, fileOutput)
	if err != nil || !bytes.Equal(firstInfo, info) {
		t.Fatalf("file and byte merge geometry differ: %s, %v", firstInfo, err)
	}
	first, err := os.ReadFile(fileOutput)
	if err != nil {
		t.Fatal(err)
	}
	reverse := []string{paths[1], paths[0]}
	_, err = client.MergeFiles(ctx, reverse, fileOutput, FileMergeOptions{})
	requireCode(t, err, "IO_ERROR")
	unchanged, err := os.ReadFile(fileOutput)
	if err != nil || !bytes.Equal(unchanged, first) {
		t.Fatalf("no-clobber changed the prior PDF: %v", err)
	}
	if _, err := client.MergeFiles(ctx, reverse, fileOutput, FileMergeOptions{Overwrite: true}); err != nil {
		t.Fatal(err)
	}
	finalInfo, err := client.Inspect(ctx, fileOutput)
	if err != nil {
		t.Fatal(err)
	}
	var reversed = report
	if err := json.Unmarshal(finalInfo, &reversed); err != nil || reversed.Pages != 2 || len(reversed.Boxes) != 2 || reversed.Boxes[0].Width <= reversed.Boxes[1].Width {
		t.Fatalf("explicit overwrite did not reverse page order: %s, %v", finalInfo, err)
	}
}
