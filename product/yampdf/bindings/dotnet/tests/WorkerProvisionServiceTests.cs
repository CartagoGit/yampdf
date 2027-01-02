// Necessity: this executable exercises the installed NuGet SDK in its native runtime.
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using YamPdf;

static void Require(bool condition, string message)
{
    if (!condition) throw new InvalidOperationException(message);
}

static async Task ExpectUnavailable(Func<Task> operation)
{
    try { await operation(); }
    catch (YamPdfException error) when (error.Code == "ENGINE_UNAVAILABLE") { return; }
    throw new InvalidOperationException("Expected ENGINE_UNAVAILABLE.");
}

var mode = args.Single();
Require(mode is "cold" or "warm", "Unexpected proof mode.");
Require(Environment.GetEnvironmentVariable("YAMPDF_WORKER") is null && Environment.GetEnvironmentVariable("YAMPDF_ENGINE") is null &&
    Environment.GetEnvironmentVariable("YAMPDF_CHROME") is null, "Unexpected worker or browser override.");
using (var manifest = typeof(YamPdfClient).Assembly.GetManifestResourceStream("YamPdf.worker-assets.json") ?? throw new InvalidOperationException("Installed package lacks worker manifest."))
    await File.WriteAllTextAsync($"/proof/{mode}-manifest.sha256", Convert.ToHexString(await SHA256.HashDataAsync(manifest)).ToLowerInvariant());
var client = new YamPdfClient();
var fixture = "/proof/fixture.pdf";
var cache = Environment.GetEnvironmentVariable("XDG_CACHE_HOME")!;
var engineCache = Path.Combine(cache, "yampdf", "engine");
if (mode == "cold")
{
    Require(!Directory.Exists(Path.Combine(cache, "yampdf")), "Construction was not inert.");
    Environment.SetEnvironmentVariable("YAMPDF_OFFLINE", "true");
    await ExpectUnavailable(async () => { using var result = await client.InspectAsync(fixture); });
    Require(!Directory.Exists(Path.Combine(cache, "yampdf")), "Offline miss created cache.");
    Environment.SetEnvironmentVariable("YAMPDF_OFFLINE", null);
    var inspections = await Task.WhenAll(client.InspectDetailedAsync(fixture), client.InspectDetailedAsync(fixture));
    Require(inspections.All(result => result.Pages == 1), "Concurrent cold inspect did not produce one page.");
    var fixtureBytes = await File.ReadAllBytesAsync(fixture);
    var merged = await client.MergeBytesAsync([fixtureBytes, fixtureBytes]);
    Require(merged.Span.StartsWith("%PDF-"u8), "Cold merge did not produce PDF.");
    Require(!Directory.Exists(engineCache), "PDF-only operations activated browser.");
    Require(!Directory.EnumerateFiles(Path.Combine(cache, "yampdf", "workers"), "*.tmp-*", SearchOption.AllDirectories).Any(), "Partial downloads remain.");
}
const string html = "<p>YamPdf managed NuGet consumer</p>";
var fields = new JsonObject { ["html"] = html, ["size"] = "A5" };
if (mode == "warm")
{
    const string source = "warm.html";
    await File.WriteAllTextAsync(Path.Combine("/proof", source), html);
    fields = new JsonObject { ["htmlFile"] = source, ["baseDir"] = "/proof", ["size"] = "A5", ["js"] = false };
}
var pdf = await client.RenderAsync(fields);
Require(pdf.Span.StartsWith("%PDF-"u8), "Render did not produce PDF.");
using (var saved = await client.SaveAsync(pdf, $"/proof/{mode}.pdf")) { }
var inspected = await client.InspectDetailedAsync($"/proof/{mode}.pdf");
Require(inspected.Pages == 1, "Rendered PDF does not have one page.");
var joined = await client.MergeBytesAsync([pdf, pdf]);
using (var saved = await client.SaveAsync(joined, $"/proof/{mode}-merged.pdf")) { }
Require((await client.InspectDetailedAsync($"/proof/{mode}-merged.pdf")).Pages == 2, "Merged PDF does not have two pages.");

var worker = Directory.EnumerateFiles(Path.Combine(cache, "yampdf", "workers"), "yampdf-worker-*", SearchOption.AllDirectories).Single();
if (mode == "warm")
{
    if (!OperatingSystem.IsWindows())
    {
        var rootMode = File.GetUnixFileMode(cache);
        var workerMode = File.GetUnixFileMode(worker);
        try
        {
            File.SetUnixFileMode(cache, rootMode | UnixFileMode.OtherWrite);
            await ExpectUnavailable(async () => { using var result = await client.InspectAsync(fixture); });
        }
        finally { File.SetUnixFileMode(cache, rootMode); }
        try
        {
            File.SetUnixFileMode(worker, workerMode | UnixFileMode.GroupWrite);
            await ExpectUnavailable(async () => { using var result = await client.InspectAsync(fixture); });
        }
        finally { File.SetUnixFileMode(worker, workerMode); }
        Require((await client.InspectDetailedAsync(fixture)).Pages == 1, "Restored cache security was not accepted.");
    }
    var explicitClient = new YamPdfClient(worker);
    Require((await explicitClient.InspectDetailedAsync(fixture)).Pages == 1, "Explicit worker failed.");
    var explicitPdf = await explicitClient.RenderAsync(fields);
    Require(explicitPdf.Span.StartsWith("%PDF-"u8), "Explicit file render did not produce PDF.");
    var bytes = await File.ReadAllBytesAsync(worker);
    bytes[0] ^= 0xff;
    await File.WriteAllBytesAsync(worker, bytes);
    await ExpectUnavailable(async () => { using var result = await client.InspectAsync(fixture); });
    bytes[0] ^= 0xff;
    await File.WriteAllBytesAsync(worker, bytes);
    Require((await client.InspectDetailedAsync(fixture)).Pages == 1, "Verified worker was not reused after restoration.");
}
Console.WriteLine($"managed {mode} passed: {pdf.Length} bytes");
