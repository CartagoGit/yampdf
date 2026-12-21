# YamPdf .NET SDK

Create a client without a worker path. The first valid operation downloads the
single certified native worker for the current supported platform and verifies
its SHA-256 and length before activating the private user cache. The managed
cache refuses linked paths, unsafe ancestor ownership or permissions, and
worker files that other local principals can replace. Import and
construction remain inert. An explicit local worker or `YAMPDF_WORKER`
retains priority over an adjacent worker or managed cache.

```csharp
var client = new YamPdfClient();
var merged = await client.MergeBytesAsync([first, second], cancellationToken);
using var saved = await client.SaveAsync(merged, "/absolute/path/output.pdf", cancellationToken: cancellationToken);
```

`MergeAsync` accepts paths, and `InspectAsync` returns the neutral JSON
metadata. Dispose inspection and save results when they are no longer
needed. The worker provisions the exact verified browser only when HTML
rendering needs it. An explicit approved browser is optional. Offline use
requires a verified warm worker and, for rendering, browser cache.
`YamPdfException.Code` is the stable error code.
