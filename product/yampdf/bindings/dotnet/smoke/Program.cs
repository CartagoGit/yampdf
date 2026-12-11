using System.Text.Json.Nodes;
using YamPdf;

var worker = Environment.GetEnvironmentVariable("YAMPDF_DOTNET_TEST_WORKER") ?? throw new Exception("test worker missing");
var client = new YamPdfClient(worker);
var directory = Directory.CreateTempSubdirectory("yampdf-dotnet-offline-");
try
{
    var a = await client.RenderAsync(new JsonObject { ["html"] = "<p>First</p>", ["size"] = "A5" });
    var b = await client.RenderAsync(new JsonObject { ["html"] = "<p>Second</p>", ["size"] = "A4" });
    string[] paths = [Path.Join(directory.FullName, "a.pdf"), Path.Join(directory.FullName, "b.pdf")];
    await File.WriteAllBytesAsync(paths[0], a.ToArray());
    await File.WriteAllBytesAsync(paths[1], b.ToArray());
    var expected = await client.MergeAsync(paths);
    var merged = await client.MergeBytesAsync([a, b]);
    if (!expected.Span.SequenceEqual(merged.Span)) throw new Exception("Path and byte merge differ");
    var output = Path.Join(directory.FullName, "merged.pdf");
    using var save = await client.SaveAsync(merged, output);
    using var inspection = await client.InspectAsync(output);
    var metadata = inspection.RootElement;
    var boxes = metadata.GetProperty("boxesMm");
    if (metadata.GetProperty("pages").GetInt32() != 2 || boxes[0].GetProperty("w").GetDouble() >= boxes[1].GetProperty("w").GetDouble())
        throw new Exception("Missing or unordered pages");
    try
    {
        using var duplicate = await client.SaveAsync(merged, output);
        throw new Exception("Save clobbered output");
    }
    catch (YamPdfException error) when (error.Operation == "save") { }
    try
    {
        await client.MergeBytesAsync([ReadOnlyMemory<byte>.Empty]);
        throw new Exception("Empty input accepted");
    }
    catch (YamPdfException error) when (error.Code == "INVALID_INPUT") { }
    if (OperatingSystem.IsLinux())
    {
        var slow = Path.Join(directory.FullName, "slow-worker");
        await File.WriteAllTextAsync(slow, "#!/bin/sh\nsleep 30\n");
        File.SetUnixFileMode(slow, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
        var timed = new YamPdfClient(slow, TimeSpan.FromMilliseconds(50));
        try
        {
            await timed.MergeAsync(paths);
            throw new Exception("Deadline did not interrupt the worker");
        }
        catch (YamPdfException error) when (error.Code == "RENDER_TIMEOUT") { }
    }
    Console.WriteLine(".NET 10 offline installed SDK: render, ordered path and byte merge, inspect, atomic save, validation and timeout passed");
}
finally
{
    directory.Delete(recursive: true);
}
