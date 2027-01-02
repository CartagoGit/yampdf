# YamPdf .NET SDK

Generate, merge and inspect PDFs in .NET with the YamPdf native worker.

## Install

```sh
dotnet add package YamPdf
```

In a console project, add this to `Program.cs` and run `dotnet run`.

```csharp
using System.Text.Json.Nodes;
using YamPdf;

var client = new YamPdfClient();
var pdf = await client.RenderAsync(new JsonObject
{
    ["html"] = "<h1>Invoice</h1>",
    ["size"] = "A5"
});
using var saved = await client.SaveAsync(pdf, "invoice.pdf");
```

## Use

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

## Project and distribution

[YamPdf project](https://github.com/CartagoGit/yampdf#readme) · [SDK distribution and compatibility](https://cartagogit.github.io/yampdf/downloads/dotnet/) · [NuGet](https://www.nuget.org/packages/YamPdf)
