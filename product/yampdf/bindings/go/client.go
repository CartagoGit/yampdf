// Package yampdf renders HTML and CSS and merges and inspects PDF files with
// the native YamPdf worker.
//
// See https://cartagogit.github.io/yampdf/downloads/go/ for releases and
// https://github.com/CartagoGit/yampdf#readme for the project documentation.
package yampdf

import (
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

const (
	defaultTimeout = 2 * time.Minute
	maxOutputBytes = 512 * 1024 * 1024
	maxHeaderBytes = 64 * 1024
)

// Diagnostic is the stable error returned by the worker or its transport.
type Diagnostic struct {
	Code      string `json:"code"`
	Operation string `json:"operation"`
	Message   string `json:"message"`
}

func (d *Diagnostic) Error() string {
	return fmt.Sprintf("[%s] %s: %s", d.Code, d.Operation, d.Message)
}

// Config optionally selects an approved local worker. A zero timeout uses the default.
type Config struct {
	WorkerPath string
	Timeout    time.Duration
}

// Client can run independent worker jobs concurrently. Its configuration is immutable.
type Client struct {
	worker  string
	timeout time.Duration
}

// New resolves explicit or adjacent workers without starting or downloading anything.
func New(config Config) (*Client, error) {
	worker := config.WorkerPath
	if worker == "" {
		worker = os.Getenv("YAMPDF_WORKER")
	}
	explicit := worker != ""
	if worker == "" {
		executable, err := os.Executable()
		if err != nil {
			return nil, &Diagnostic{"ENGINE_UNAVAILABLE", "worker", "cannot locate the application executable"}
		}
		name := "yampdf-worker"
		if runtime.GOOS == "windows" {
			name += ".exe"
		}
		worker = filepath.Join(filepath.Dir(executable), name)
	}
	worker, err := filepath.Abs(worker)
	if err != nil {
		return nil, &Diagnostic{"ENGINE_UNAVAILABLE", "worker", "cannot resolve the configured worker path"}
	}
	file, err := os.Stat(worker)
	if err != nil || !file.Mode().IsRegular() {
		if explicit || !os.IsNotExist(err) {
			return nil, &Diagnostic{"ENGINE_UNAVAILABLE", "worker", "native worker missing or not a regular file"}
		}
		worker = ""
	}
	if config.Timeout < 0 {
		return nil, &Diagnostic{"INVALID_INPUT", "worker", "timeout must be positive"}
	}
	return &Client{worker: worker, timeout: config.Timeout}, nil
}

// Job contains fields from the neutral YamPdf contract.
type Job map[string]any

// CatalogInspection is the bounded, opt-in catalog projection returned by inspect.
type CatalogInspection struct {
	Metadata           map[string]string `json:"metadata"`
	FormNames          []string          `json:"formNames"`
	FormNamesTruncated bool              `json:"formNamesTruncated"`
	PageLabels         []string          `json:"pageLabels"`
	Bookmarks          []Bookmark        `json:"bookmarks"`
	Attachments        []string          `json:"attachments"`
}

type Bookmark struct {
	Title string `json:"title"`
	Page  *int   `json:"page"`
}

type InspectResult struct {
	Pages     int                `json:"pages"`
	BoxesMM   []map[string]any   `json:"boxesMm"`
	Encrypted bool               `json:"encrypted"`
	Catalog   *CatalogInspection `json:"catalog,omitempty"`
}

type InspectOptions struct{ IncludeCatalog bool }

// Render produces a PDF from neutral render fields.
func (c *Client) Render(ctx context.Context, fields Job) ([]byte, error) {
	return c.execute(ctx, "render", "pdf", fields)
}

// Merge joins PDFs addressed by filesystem path, in the supplied order.
func (c *Client) Merge(ctx context.Context, paths []string) ([]byte, error) {
	return c.execute(ctx, "merge", "pdf", Job{"inputs": paths})
}

// MergeBytes joins in-memory PDFs in the supplied order without staging them to disk.
func (c *Client) MergeBytes(ctx context.Context, inputs [][]byte) ([]byte, error) {
	if len(inputs) == 0 || len(inputs) > maxInputs {
		return nil, &Diagnostic{"INVALID_INPUT", "merge", fmt.Sprintf("inputsBase64 must hold 1 to %d PDFs", maxInputs)}
	}
	total := 0
	for index, pdf := range inputs {
		if len(pdf) == 0 || len(pdf) > maxPdfBytes {
			return nil, &Diagnostic{"INVALID_INPUT", "merge", fmt.Sprintf("inputsBase64[%d] must hold 1 to %d decoded bytes", index, maxPdfBytes)}
		}
		total += len(pdf)
		if total > maxMergeBytes {
			return nil, &Diagnostic{"INVALID_INPUT", "merge", fmt.Sprintf("inputsBase64[%d] exceeds the %d-byte aggregate limit", index, maxMergeBytes)}
		}
	}
	return c.execute(ctx, "merge", "pdf", Job{"inputsBase64": inputs})
}

// FileMergeOptions controls the destination and native cooperative deadline.
// A zero DeadlineMS uses the native default.
type FileMergeOptions struct {
	Overwrite  bool
	DeadlineMS int
}

// MergeFiles combines ordered regular PDF files into one atomic destination.
func (c *Client) MergeFiles(ctx context.Context, paths []string, outputPath string, options FileMergeOptions) (string, error) {
	const operation = "mergeFiles"
	deadline := options.DeadlineMS
	if deadline == 0 {
		deadline = fileMergeDeadlineMs
	}
	if deadline < 1 || deadline > fileMergeDeadlineMs {
		return "", &Diagnostic{"INVALID_INPUT", operation, "deadlineMs is outside the native file merge bounds"}
	}
	worker := *c
	if worker.timeout == 0 {
		worker.timeout = time.Duration(deadline+fileMergeTransportGraceMs) * time.Millisecond
	}
	payload, err := worker.execute(ctx, operation, "json", Job{
		"filePaths": paths, "outputPath": outputPath, "overwrite": options.Overwrite, "deadlineMs": deadline,
	})
	if err != nil {
		return "", err
	}
	var result struct {
		Path string `json:"path"`
	}
	if err := json.Unmarshal(payload, &result); err != nil || result.Path == "" {
		return "", &Diagnostic{"IO_ERROR", operation, "worker returned no published path"}
	}
	return result.Path, nil
}

// Inspect returns the native inspection response for a filesystem PDF.
func (c *Client) Inspect(ctx context.Context, path string) (json.RawMessage, error) {
	return c.execute(ctx, "inspect", "json", Job{"inputs": []string{path}})
}

// InspectWithOptions preserves Inspect's default JSON shape while allowing the
// bounded catalog projection to be requested explicitly.
func (c *Client) InspectWithOptions(ctx context.Context, path string, options InspectOptions) (InspectResult, error) {
	fields := Job{"inputs": []string{path}}
	if options.IncludeCatalog {
		fields["includeCatalog"] = true
	}
	payload, err := c.execute(ctx, "inspect", "json", fields)
	if err != nil {
		return InspectResult{}, err
	}
	var result InspectResult
	if err := json.Unmarshal(payload, &result); err != nil {
		return InspectResult{}, &Diagnostic{"IO_ERROR", "inspect", "worker returned invalid inspection JSON"}
	}
	if options.IncludeCatalog && result.Catalog == nil {
		return InspectResult{}, &Diagnostic{"UNSUPPORTED_CAPABILITY", "inspect", "the selected YamPdf worker does not return a catalog inventory; update the worker or use ordinary inspection"}
	}
	return result, nil
}

// Save publishes a PDF through the worker's atomic save implementation.
func (c *Client) Save(ctx context.Context, pdf []byte, path string, overwrite bool) (json.RawMessage, error) {
	return c.execute(ctx, "save", "json", Job{"bytesBase64": pdf, "path": path, "overwrite": overwrite})
}

// On cold use, check only the source choice in the neutral contract before provisioning.
// The worker still validates the full job and reads file sources using its own limits.
func validRenderSource(fields Job) bool {
	html, file := fields["html"], fields["htmlFile"]
	_, inlineString := html.(string)
	_, fileString := file.(string)
	if (inlineString && file == nil) || (fileString && html == nil) {
		return true
	}
	// Other Go values can also encode to a JSON string or null (for example *string).
	raw, err := json.Marshal([2]any{html, file})
	if err != nil {
		return false
	}
	var sources [2]*string
	return json.Unmarshal(raw, &sources) == nil && (sources[0] != nil) != (sources[1] != nil)
}

func (c *Client) execute(ctx context.Context, operation, kind string, fields Job) ([]byte, error) {
	job := make(Job, len(fields)+2)
	maps.Copy(job, fields)
	job["operation"], job["contractVersion"] = operation, contractVersion
	request, err := json.Marshal(job)
	if err != nil {
		return nil, &Diagnostic{"INVALID_INPUT", operation, err.Error()}
	}
	if len(request) > maxRequestBytes {
		return nil, &Diagnostic{"INVALID_INPUT", operation, "the worker request exceeds its byte limit"}
	}
	timeout := c.timeout
	if timeout == 0 {
		timeout = defaultTimeout
	}
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	worker := c.worker
	if worker == "" {
		if operation == "render" && !validRenderSource(job) {
			return nil, &Diagnostic{"INVALID_INPUT", operation, "exactly one string source (html or htmlFile) is required"}
		}
		worker, err = managedWorker(ctx, true)
		if err != nil {
			return nil, &Diagnostic{"ENGINE_UNAVAILABLE", operation, err.Error()}
		}
	}
	cmd := exec.CommandContext(ctx, worker)
	cmd.Env = filteredWorkerEnvironment()
	configureCancellation(cmd)
	cmd.WaitDelay = time.Second
	cmd.Stdin = bytes.NewReader(request)
	stdout := &boundedOutput{limit: maxOutputBytes}
	stderr := &boundedOutput{limit: 4096, truncate: true}
	cmd.Stdout, cmd.Stderr = stdout, stderr
	if err := cmd.Run(); err != nil {
		code := "IO_ERROR"
		switch {
		case errors.Is(ctx.Err(), context.Canceled):
			code = "CANCELLED"
		case errors.Is(ctx.Err(), context.DeadlineExceeded):
			code = "RENDER_TIMEOUT"
		case cmd.Process == nil:
			code = "ENGINE_UNAVAILABLE"
		}
		return nil, &Diagnostic{code, operation, fmt.Sprintf("%v: %s", err, stderr.buffer.String())}
	}
	return decodeFrame(stdout.buffer.Bytes(), operation, kind)
}

func filteredWorkerEnvironment() []string {
	return filteredWorkerEnvironmentFrom(os.Environ())
}

func filteredWorkerEnvironmentFrom(source []string) []string {
	allowed := make(map[string]struct{}, len(workerEnvironmentKeys))
	for _, key := range workerEnvironmentKeys {
		allowed[key] = struct{}{}
		if runtime.GOOS == "windows" {
			allowed[strings.ToLower(key)] = struct{}{}
		}
	}
	result := make([]string, 0, len(allowed))
	for _, entry := range source {
		name, _, ok := strings.Cut(entry, "=")
		if !ok {
			continue
		}
		if _, ok := allowed[name]; ok || (runtime.GOOS == "windows" && func() bool { _, found := allowed[strings.ToLower(name)]; return found }()) {
			result = append(result, entry)
		}
	}
	return result
}

type boundedOutput struct {
	buffer   bytes.Buffer
	limit    int
	truncate bool
}

func (output *boundedOutput) Write(value []byte) (int, error) {
	size := len(value)
	remaining := output.limit - output.buffer.Len()
	if size > remaining {
		if !output.truncate {
			return 0, errors.New("worker output exceeds its byte limit")
		}
		value = value[:remaining]
	}
	_, err := output.buffer.Write(value)
	return size, err
}

func decodeFrame(buffer []byte, operation, kind string) ([]byte, error) {
	invalid := func(message string) ([]byte, error) { return nil, &Diagnostic{"IO_ERROR", operation, message} }
	if len(buffer) < 4 {
		return invalid("truncated frame header length")
	}
	size := uint64(binary.BigEndian.Uint32(buffer[:4]))
	if size > maxHeaderBytes || size > uint64(len(buffer)-4) {
		return invalid("invalid frame header size")
	}
	headerEnd := 4 + int(size)
	var frame struct {
		Diagnostic
		OK            *bool  `json:"ok"`
		Kind          string `json:"kind"`
		PayloadLength *int64 `json:"payloadLength"`
	}
	if err := json.Unmarshal(buffer[4:headerEnd], &frame); err != nil || frame.OK == nil {
		return invalid("invalid frame header")
	}
	payload := buffer[headerEnd:]
	if !*frame.OK {
		if len(payload) != 0 || frame.Code == "" || frame.Operation == "" || frame.Message == "" {
			return invalid("invalid worker diagnostic")
		}
		return nil, &frame.Diagnostic
	}
	if frame.Kind != kind || frame.PayloadLength == nil || *frame.PayloadLength != int64(len(payload)) {
		return invalid("unexpected frame kind or payload size")
	}
	if kind == "json" && !json.Valid(payload) {
		return invalid("invalid frame JSON payload")
	}
	return payload, nil
}
