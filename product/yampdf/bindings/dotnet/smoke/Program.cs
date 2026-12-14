using System.Text.Json.Nodes;
using System.Reflection;
using YamPdf;

if (args.Length >= 1 && args.Length <= 2 && args[0] == "--environment")
{
    VerifyWorkerEnvironmentProjection();
    if (OperatingSystem.IsWindows())
    {
        if (args.Length != 2) throw new Exception("Windows environment smoke requires the shared synthetic worker executable");
        await RunEnvironmentWorker(args[1], new byte[] { 1 });
    }
    else if (args.Length == 2)
        await RunEnvironmentWorker(args[1], new byte[] { 1 });
    else if (OperatingSystem.IsLinux())
    {
        var fixtureDirectory = Directory.CreateTempSubdirectory("yampdf-dotnet-environment-");
        try { await RunEnvironmentWorkerScript(fixtureDirectory.FullName, new byte[] { 1 }); }
        finally { fixtureDirectory.Delete(recursive: true); }
    }
    Console.WriteLine(".NET worker environment fixture: projection, filtering and explicit worker launch passed");
    return;
}

var worker = Environment.GetEnvironmentVariable("YAMPDF_DOTNET_TEST_WORKER") ?? throw new Exception("test worker missing");
var client = new YamPdfClient(worker);
VerifyWorkerEnvironmentProjection();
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

        await RunEnvironmentWorkerScript(directory.FullName, a);
    }
    Console.WriteLine(".NET offline installed SDK: render, ordered path and byte merge, inspect, atomic save, validation, timeout and worker environment projection passed");
}

finally
{
    directory.Delete(recursive: true);
}

static void VerifyWorkerEnvironmentProjection()
{
    var type = typeof(YamPdfClient).Assembly.GetType("YamPdf.WorkerEnvironmentProjection")
        ?? throw new Exception("worker environment projection was not packaged");
    var project = type.GetMethod("Project", BindingFlags.Static | BindingFlags.NonPublic)
        ?? throw new Exception("worker environment projection entrypoint was not packaged");
    var source = new System.Collections.Hashtable
    {
        ["yampdf_offline"] = "1",
        ["systemroot"] = "C:\\Windows",
        ["YAMPDF_SIGNER_CONFIG"] = "synthetic-secret",
        ["YAMPDF_UNRELATED_TEST_MARKER"] = "synthetic-secret",
    };
    var windows = (Dictionary<string, string>)(project.Invoke(null, [source, true])
        ?? throw new Exception("Windows environment projection returned null"));
    if (windows.GetValueOrDefault("YAMPDF_OFFLINE") != "1" || windows.GetValueOrDefault("SystemRoot") != "C:\\Windows"
        || windows.ContainsKey("yampdf_offline") || windows.ContainsKey("YAMPDF_SIGNER_CONFIG")
        || windows.ContainsKey("YAMPDF_UNRELATED_TEST_MARKER"))
        throw new Exception("Windows environment projection did not canonicalize and filter its environment");
    var unix = (Dictionary<string, string>)(project.Invoke(null, [source, false])
        ?? throw new Exception("Unix environment projection returned null"));
    if (unix.ContainsKey("YAMPDF_OFFLINE") || unix.ContainsKey("SystemRoot") || unix.ContainsKey("YAMPDF_SIGNER_CONFIG"))
        throw new Exception("Unix environment projection accepted noncanonical or forbidden environment values");
}

static async Task RunEnvironmentWorkerScript(string directory, ReadOnlyMemory<byte> input)
{
    if (!OperatingSystem.IsLinux()) throw new PlatformNotSupportedException("shell fixture requires Linux");
    var environmentWorker = Path.Join(directory, "environment-worker");
    await File.WriteAllTextAsync(environmentWorker,
        "#!/bin/sh\ncat >/dev/null\n"
        + "[ \"$YAMPDF_OFFLINE\" = 1 ] || exit 20\n"
        + "[ -n \"$TMPDIR\" ] || exit 21\n"
        + "[ -z \"$YAMPDF_SIGNER_CONFIG\" ] || exit 22\n"
        + "[ -z \"$YAMPDF_UNRELATED_TEST_MARKER\" ] || exit 23\n"
        + "printf '\\000\\000\\000\\052%s' '{\"ok\":true,\"kind\":\"pdf\",\"payloadLength\":0}'\n");
    File.SetUnixFileMode(environmentWorker, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
    await RunEnvironmentWorker(environmentWorker, input);
}

static async Task RunEnvironmentWorker(string worker, ReadOnlyMemory<byte> input)
    => await new YamPdfClient(worker).MergeBytesAsync([input]);
