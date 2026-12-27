# YamPdf Go SDK

Generate, merge and inspect PDFs in Go with the YamPdf native worker.

## Install

Install using Go modules from the public module proxy and checksum database:

```sh
go get github.com/CartagoGit/yampdf/product/yampdf/bindings/go
```

Import `github.com/CartagoGit/yampdf/product/yampdf/bindings/go` as `yampdf`. The module has an independent version; pin an exact managed SDK release with `@vVERSION`. The native worker is selected automatically for the consumer platform.

## Use

Create a client with `yampdf.Config{}`. Importing and creating a client are inert. The first valid operation downloads the single certified worker for the current supported platform. A user-local verified cache supports subsequent operations and offline use. The cache rejects unsafe ownership, writable ancestors and symbolic links. Independent processes may download concurrently and activate only a complete verified worker. Explicit WorkerPath, YAMPDF_WORKER and an adjacent worker retain priority.

```go
client, err := yampdf.New(yampdf.Config{})
if err != nil {
    return err
}
rendered, err := client.Render(ctx, yampdf.Job{"html": "<p>Hello YamPdf</p>", "size": "A5"})
if err != nil {
    return err
}
_, err = client.Save(ctx, rendered, "/absolute/path/output.pdf", false)
return err
```

`Merge` also accepts ordered paths. `Inspect` returns the neutral JSON
metadata. With a current native worker on a managed target, the first valid
HTML render provisions the exact verified browser and reuses its cache.
An explicit approved browser is optional. Offline use of the managed browser
needs a warmed verified cache. Recognized source checkouts and older workers
retain their own policy.
PDF-only operations provision only the native worker; the core provisions the browser separately when HTML rendering is needed.
Use `errors.As` with `*yampdf.Diagnostic` for a stable error code.

The current native distribution and cancellation checks target Linux x64.
The prototype has a process-group stop on Linux, macOS and FreeBSD. Other
platforms use the runtime's worker-only cancellation until native process
lifecycle support is verified there.

## Project and distribution

[YamPdf project](https://github.com/CartagoGit/yampdf#readme) · [SDK distribution and compatibility](https://cartagogit.github.io/yampdf/downloads/go/) · [Go packages](https://pkg.go.dev/github.com/CartagoGit/yampdf/product/yampdf/bindings/go)
