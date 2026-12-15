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
needed. Rendering requires an explicitly provisioned approved engine.
`YamPdfException.Code` is the stable error code.
