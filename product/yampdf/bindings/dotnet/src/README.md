# YamPdf .NET SDK

Configure the client with the native worker from the YamPdf archive. A
worker path can also be set through `YAMPDF_WORKER`. The SDK uses the .NET
10 standard libraries and does not download the worker.

```csharp
var client = new YamPdfClient("/opt/yampdf/yampdf-worker");
var merged = await client.MergeBytesAsync([first, second], cancellationToken);
using var saved = await client.SaveAsync(merged, "/absolute/path/output.pdf", cancellationToken: cancellationToken);
```

`MergeAsync` accepts paths, and `InspectAsync` returns the neutral JSON
metadata. Dispose inspection and save results when they are no longer
needed. With a current native worker on a managed target, the first valid
HTML render provisions the exact verified browser and reuses its cache.
An explicit approved browser is optional. Offline use of the managed browser
needs a warmed verified cache. Recognized source checkouts and older workers
retain their own policy.
The SDK still requires the local worker configured above.
`YamPdfException.Code` is the stable error code.
