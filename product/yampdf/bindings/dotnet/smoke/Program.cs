using System.Text.Json.Nodes;
using YamPdf;

if (args is ["--render-source"])
{
    var sourceDirectory = Directory.CreateTempSubdirectory("yampdf-dotnet-render-source-");
    try
    {
        Environment.SetEnvironmentVariable("YAMPDF_WORKER", null);
        Environment.SetEnvironmentVariable("YAMPDF_OFFLINE", "true");
        Environment.SetEnvironmentVariable(OperatingSystem.IsWindows() ? "LOCALAPPDATA" : "XDG_CACHE_HOME", sourceDirectory.FullName);
        var managedClient = new YamPdfClient();
        await File.WriteAllTextAsync(Path.Join(sourceDirectory.FullName, "entry.html"), "<p>Fixture</p>");
        (JsonObject Fields, string Expected)[] cases =
        [
            (new JsonObject(), "INVALID_INPUT"),
            (new JsonObject { ["htmlFile"] = 42 }, "INVALID_INPUT"),
            (new JsonObject { ["html"] = "<p>Inline</p>", ["htmlFile"] = "entry.html" }, "INVALID_INPUT"),
            (new JsonObject { ["html"] = "<p>Inline</p>", ["htmlFile"] = false }, "INVALID_INPUT"),
            (new JsonObject { ["html"] = "<p>Inline</p>" }, "ENGINE_UNAVAILABLE"),
            (new JsonObject { ["html"] = "" }, "ENGINE_UNAVAILABLE"),
            (new JsonObject { ["htmlFile"] = "entry.html", ["baseDir"] = sourceDirectory.FullName, ["js"] = false }, "ENGINE_UNAVAILABLE"),
            (new JsonObject { ["html"] = null, ["htmlFile"] = "entry.html" }, "ENGINE_UNAVAILABLE"),
        ];
        foreach (var (fields, expected) in cases)
        {
            try
            {
                await managedClient.RenderAsync(fields);
                throw new InvalidOperationException($"Expected {expected} for {fields}.");
            }
            catch (YamPdfException error) when (error.Code == expected && error.Operation == "render") { }
        }
        if (Directory.Exists(Path.Join(sourceDirectory.FullName, "yampdf")))
            throw new InvalidOperationException("Offline render preflight created a worker cache.");
        Console.WriteLine(".NET render source preflight: PASS");
    }
    finally { sourceDirectory.Delete(recursive: true); }
    return;
}

if (args.Length == 2 && args[0] == "--catalog-legacy")
{
    var legacyClient = new YamPdfClient(args[1]);
    const string fixture = "legacy.pdf";
    try
    {
        await legacyClient.InspectDetailedAsync(fixture, new YamPdfClient.InspectOptions(true));
        throw new Exception("legacy catalog opt-in unexpectedly succeeded");
    }
    catch (YamPdfException error) when (error.Code == "UNSUPPORTED_CAPABILITY")
    {
    }

    var ordinary = await legacyClient.InspectDetailedAsync(fixture);
    if (ordinary.Pages != 1 || ordinary.Catalog is not null)
        throw new Exception("legacy ordinary inspect changed shape");
    Console.WriteLine(".NET legacy catalog capability guard: PASS");
    return;
}

if (args.Length >= 1 && args.Length <= 2 && args[0] == "--environment")
{
    if (OperatingSystem.IsWindows())
    {
        if (args.Length != 2) throw new Exception("Windows environment smoke requires the shared synthetic worker executable");
        string? systemRoot = null;
        string? originalSystemRootName = null;
        foreach (System.Collections.DictionaryEntry entry in Environment.GetEnvironmentVariables())
            if (entry.Key is string key && key.Equals("SystemRoot", StringComparison.OrdinalIgnoreCase))
            {
                originalSystemRootName = key;
                systemRoot = entry.Value as string;
                break;
            }
        if (systemRoot is null || originalSystemRootName is null) throw new Exception("SystemRoot missing");
        var previousHome = Environment.GetEnvironmentVariable("YAMPDF_HOME");
        try
        {
            Environment.SetEnvironmentVariable(originalSystemRootName, null);
            Environment.SetEnvironmentVariable("SystemRoot", null);
            Environment.SetEnvironmentVariable("SYSTEMROOT", systemRoot);
            Environment.SetEnvironmentVariable("YAMPDF_HOME", "__yampdf_dotnet_windows_casing__");
            var injected = Environment.GetEnvironmentVariables().Cast<System.Collections.DictionaryEntry>()
                .SingleOrDefault(entry => entry.Key is string key && key.Equals("SYSTEMROOT", StringComparison.Ordinal));
            if (injected.Key is not string || injected.Value as string != systemRoot)
                throw new Exception("uppercase SYSTEMROOT injection was not preserved");
            await RunEnvironmentWorker(args[1], new byte[] { 1 });
        }
        finally
        {
            Environment.SetEnvironmentVariable("SystemRoot", null);
            Environment.SetEnvironmentVariable("SYSTEMROOT", null);
            Environment.SetEnvironmentVariable(originalSystemRootName, systemRoot);
            Environment.SetEnvironmentVariable("YAMPDF_HOME", previousHome);
        }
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
var directory = Directory.CreateTempSubdirectory("yampdf-dotnet-offline-");
try
{
    var absent = new JsonObject { ["html"] = "<p>First</p>", ["size"] = "A5" };
    var explicitFalse = new JsonObject { ["html"] = "<p>Second</p>", ["size"] = "A4", ["includeImageEvidence"] = false };
    var caller = new JsonArray(absent, explicitFalse);
    var original = caller.ToJsonString();
    var a = await client.RenderAsync(absent);
    var b = await client.RenderAsync(explicitFalse);
    if (!a.Span.StartsWith("%PDF-"u8) || !b.Span.StartsWith("%PDF-"u8) || caller.ToJsonString() != original)
        throw new Exception("Render changed caller-owned JSON or returned a non-PDF result");
    var malformed = new JsonObject { ["html"] = "<p>Wrong evidence type</p>", ["includeImageEvidence"] = "true" };
    try
    {
        await client.RenderAsync(malformed);
        throw new Exception("Non-boolean image evidence was accepted");
    }
    catch (YamPdfException error) when (error.Code == "INVALID_INPUT" && error.Operation == "render"
        && error.Message.Contains("includeImageEvidence must be a boolean", StringComparison.Ordinal)) { }

    var markerClient = client;
    string? marker = null;
    if (!OperatingSystem.IsWindows())
    {
        var recordingWorker = Path.Join(directory.FullName, "recording-worker");
        marker = recordingWorker + ".started";
        await File.WriteAllTextAsync(recordingWorker, "#!/bin/sh\nprintf launched > \"$0.started\"\n/bin/cat >/dev/null\nexit 19\n");
        File.SetUnixFileMode(recordingWorker, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
        markerClient = new YamPdfClient(recordingWorker);
        try { await markerClient.RenderAsync(absent); }
        catch (YamPdfException error) when (error.Code == "IO_ERROR" && error.Operation == "render") { }
        if (!File.Exists(marker)) throw new Exception("Recording worker did not record an ordinary launch");
        File.Delete(marker);
    }
    var optIn = new JsonObject { ["html"] = "<p>Image evidence</p>", ["includeImageEvidence"] = true };
    try
    {
        await markerClient.RenderAsync(optIn);
        throw new Exception("Image evidence was accepted by the PDF-only render");
    }
    catch (YamPdfException error) when (error.Code == "INVALID_INPUT" && error.Operation == "render") { }
    finally
    {
        if (marker is not null && File.Exists(marker)) throw new Exception("Image evidence started the worker");
    }
    using var cancelled = new CancellationTokenSource();
    cancelled.Cancel();
    try
    {
        await markerClient.RenderAsync(optIn, cancelled.Token);
        throw new Exception("Pre-cancelled render was accepted");
    }
    catch (OperationCanceledException error) when (error.CancellationToken == cancelled.Token) { }
    if ((marker is not null && File.Exists(marker)) || optIn["includeImageEvidence"]?.GetValue<bool>() != true)
        throw new Exception("Cancelled render launched the worker or changed the caller input");
    Console.WriteLine(".NET PDF-only render: PDF controls, JSON ownership, typed malformed input and cancellation passed");
    if (marker is not null) Console.WriteLine(".NET recording worker: ordinary launch present, image evidence and cancellation launches absent");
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
    var legacyTyped = await client.InspectDetailedAsync(output);
    if (legacyTyped.Catalog is not null || legacyTyped.Pages != 2) throw new Exception($"Default typed inspect changed shape: pages={legacyTyped.Pages}, catalog={legacyTyped.Catalog is not null}");
    var catalogTyped = await client.InspectDetailedAsync(output, new YamPdfClient.InspectOptions(true));
    if (catalogTyped.Catalog is null) throw new Exception("Catalog opt-in was not projected");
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

static async Task RunEnvironmentWorkerScript(string directory, ReadOnlyMemory<byte> input)
{
    if (!OperatingSystem.IsLinux()) throw new PlatformNotSupportedException("shell fixture requires Linux");
    var previousPath = Environment.GetEnvironmentVariable("PATH");
    var previousLowerPath = Environment.GetEnvironmentVariable("path");
    Environment.SetEnvironmentVariable("PATH", "/usr/bin:/bin");
    Environment.SetEnvironmentVariable("path", "/synthetic/lowercase-path");
    var environmentWorker = Path.Join(directory, "environment-worker");
    await File.WriteAllTextAsync(environmentWorker,
        "#!/bin/sh\n/bin/cat >/dev/null\n"
        + "[ \"$YAMPDF_OFFLINE\" = 1 ] || exit 20\n"
        + "[ -n \"$TMPDIR\" ] || exit 21\n"
        + "[ \"$PATH\" = /usr/bin:/bin ] || exit 24\n"
        + "[ -z \"$path\" ] || exit 25\n"
        + "[ -z \"$YAMPDF_SIGNER_CONFIG\" ] || exit 22\n"
        + "[ -z \"$YAMPDF_UNRELATED_TEST_MARKER\" ] || exit 23\n"
        + "printf '\\000\\000\\000\\052%s' '{\"ok\":true,\"kind\":\"pdf\",\"payloadLength\":0}'\n");
    File.SetUnixFileMode(environmentWorker, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
    try { await RunEnvironmentWorker(environmentWorker, input); }
    finally
    {
        Environment.SetEnvironmentVariable("PATH", previousPath);
        Environment.SetEnvironmentVariable("path", previousLowerPath);
    }
}

static async Task RunEnvironmentWorker(string worker, ReadOnlyMemory<byte> input)
    => await new YamPdfClient(worker).MergeBytesAsync([input]);
