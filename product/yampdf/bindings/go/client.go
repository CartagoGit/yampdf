// Package yampdf executes neutral jobs with the native YamPdf worker.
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

// Config selects an already installed native worker. A zero timeout uses the default.
type Config struct {
	WorkerPath string
	Timeout    time.Duration
}

// Client can run independent worker jobs concurrently. Its configuration is immutable.
type Client struct {
	worker  string
	timeout time.Duration
}

// New resolves a worker once, without starting it or downloading anything.
func New(config Config) (*Client, error) {
	worker := config.WorkerPath
	if worker == "" {
		worker = os.Getenv("YAMPDF_WORKER")
	}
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
		return nil, &Diagnostic{"ENGINE_UNAVAILABLE", "worker", "native worker missing or not a regular file"}
	}
	if config.Timeout < 0 {
		return nil, &Diagnostic{"INVALID_INPUT", "worker", "timeout must be positive"}
	}
	return &Client{worker: worker, timeout: config.Timeout}, nil
}

// Job contains fields from the neutral YamPdf contract.
type Job map[string]any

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

// Save publishes a PDF through the worker's atomic save implementation.
func (c *Client) Save(ctx context.Context, pdf []byte, path string, overwrite bool) (json.RawMessage, error) {
	return c.execute(ctx, "save", "json", Job{"bytesBase64": pdf, "path": path, "overwrite": overwrite})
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
	cmd := exec.CommandContext(ctx, c.worker)
	cmd.Env = projectWorkerEnvironment(os.Environ(), runtime.GOOS == "windows")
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

func projectWorkerEnvironment(source []string, windows bool) []string {
	values := make(map[string]string, len(source))
	for _, entry := range source {
		key, value, found := strings.Cut(entry, "=")
		if !found || key == "" {
			continue
		}
		canonical := key
		if windows {
			for _, allowed := range workerEnvironmentKeys {
				if strings.EqualFold(key, allowed) {
					canonical = allowed
					break
				}
			}
		}
		if _, exists := values[canonical]; !exists || key == canonical {
			values[canonical] = value
		}
	}
	result := make([]string, 0, len(workerEnvironmentKeys))
	for _, key := range workerEnvironmentKeys {
		if value, exists := values[key]; exists {
			result = append(result, key+"="+value)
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
