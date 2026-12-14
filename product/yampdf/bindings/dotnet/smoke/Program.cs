using System.Text.Json.Nodes;
using System.Reflection;
using YamPdf;

var worker = Environment.GetEnvironmentVariable("YAMPDF_DOTNET_TEST_WORKER") ?? throw new Exception("test worker missing");
var filtered = (System.Collections.IDictionary)(typeof(YamPdfClient).Assembly.GetType("YamPdf.WorkerEnvironment")!
    .GetMethod("Filtered", BindingFlags.NonPublic | BindingFlags.Static)!.Invoke(null, null)!);
if (filtered.Contains("YAMPDF_TEST_UNRELATED_PARENT"))
    throw new Exception("unrelated parent marker crossed the .NET worker environment projection");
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
    var fileOutput = Path.Join(directory.FullName, "file-merged.pdf");
    if (await client.MergeFilesAsync(paths, fileOutput) != fileOutput)
        throw new Exception("File merge did not return the destination");
    var previous = await File.ReadAllBytesAsync(fileOutput);
    using var firstFile = await client.InspectAsync(fileOutput);
    if (firstFile.RootElement.GetProperty("boxesMm").GetRawText() != boxes.GetRawText())
        throw new Exception("File and byte merge geometry differs");
    string[] reversed = [paths[1], paths[0]];
    try
    {
        await client.MergeFilesAsync(reversed, fileOutput);
        throw new Exception("File merge clobbered output");
    }
    catch (YamPdfException error) when (error.Code == "IO_ERROR" && error.Operation == "mergeFiles") { }
    var unchanged = await File.ReadAllBytesAsync(fileOutput);
    if (!previous.AsSpan().SequenceEqual(unchanged)) throw new Exception("File merge changed the existing PDF");
    await client.MergeFilesAsync(reversed, fileOutput, overwrite: true);
    using var finalFile = await client.InspectAsync(fileOutput);
    var finalBoxes = finalFile.RootElement.GetProperty("boxesMm");
    if (finalBoxes.GetArrayLength() != 2 || finalBoxes[0].GetRawText() != boxes[1].GetRawText() ||
        finalBoxes[1].GetRawText() != boxes[0].GetRawText())
        throw new Exception("File overwrite did not publish the reversed page order");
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
