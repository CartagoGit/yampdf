# YamPdf Go SDK

Create a client with `yampdf.Config{}`. Importing and creating a client are inert. The first valid HTML render downloads the single certified worker for the current supported platform. A user-local verified cache supports subsequent operations and offline use. Explicit WorkerPath, YAMPDF_WORKER and an adjacent worker retain priority.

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
For other operations before the first render, provide an approved local worker or provision the verified cache with an online render.
Use `errors.As` with `*yampdf.Diagnostic` for a stable error code.

The current native distribution and cancellation checks target Linux x64.
The prototype has a process-group stop on Linux, macOS and FreeBSD. Other
platforms use the runtime's worker-only cancellation until native process
lifecycle support is verified there.
