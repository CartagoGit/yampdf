# YamPdf Go SDK

Create a client with the path to the native worker from the YamPdf archive.
The worker can also be selected with `YAMPDF_WORKER`. Importing the package
has no effect on the process or filesystem.

```go
client, err := yampdf.New(yampdf.Config{WorkerPath: "/opt/yampdf/yampdf-worker"})
if err != nil {
    return err
}
merged, err := client.MergeBytes(ctx, [][]byte{first, second})
if err != nil {
    return err
}
_, err = client.Save(ctx, merged, "/absolute/path/output.pdf", false)
return err
```

`Merge` also accepts ordered paths. `Inspect` returns the neutral JSON
metadata. With a current native worker on a managed target, the first valid
HTML render provisions the exact verified browser and reuses its cache.
An explicit approved browser is optional. Offline use of the managed browser
needs a warmed verified cache. Recognized source checkouts and older workers
retain their own policy.
The SDK still requires the local worker configured above.
Use `errors.As` with `*yampdf.Diagnostic` for a stable error code.

The current native distribution and cancellation checks target Linux x64.
The prototype has a process-group stop on Linux, macOS and FreeBSD. Other
platforms use the runtime's worker-only cancellation until native process
lifecycle support is verified there.
