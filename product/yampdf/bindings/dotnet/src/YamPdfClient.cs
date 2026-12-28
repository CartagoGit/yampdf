using System.Buffers;
using System.Buffers.Binary;
using System.ComponentModel;
using System.Diagnostics;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace YamPdf;

public sealed class YamPdfException(string code, string operation, string message, Exception? inner = null)
    : Exception($"[{code}] {operation}: {message}", inner)
{
    public string Code { get; } = code;
    public string Operation { get; } = operation;
}

/// <summary>Executes neutral jobs in the installed native YamPdf worker.</summary>
public sealed class YamPdfClient
{
    private const int HeaderLimit = 64 * 1024;
    private const int ResultLimit = 512 * 1024 * 1024;
    private const int ErrorLimit = 4096;
    private readonly string? configuredWorker;
    private readonly TimeSpan? timeout;

    public YamPdfClient(string? workerPath = null, TimeSpan? timeout = null)
    {
        var configured = workerPath ?? Environment.GetEnvironmentVariable("YAMPDF_WORKER");
        var executable = OperatingSystem.IsWindows() ? "yampdf-worker.exe" : "yampdf-worker";
        var adjacent = Path.Combine(AppContext.BaseDirectory, executable);
        configuredWorker = configured is not null ? Path.GetFullPath(configured) : File.Exists(adjacent) ? adjacent : null;
        if (configuredWorker is not null && (!File.Exists(configuredWorker) || Directory.Exists(configuredWorker)))
            throw new YamPdfException("ENGINE_UNAVAILABLE", "worker", "native worker missing or not a regular file");
        this.timeout = timeout;
        if (timeout is { } duration && (duration <= TimeSpan.Zero || duration.TotalMilliseconds >= uint.MaxValue))
            throw new ArgumentOutOfRangeException(nameof(timeout));
    }

    public Task<ReadOnlyMemory<byte>> RenderAsync(JsonObject fields, CancellationToken cancellationToken = default)
    {
        const string operation = "render";
        cancellationToken.ThrowIfCancellationRequested();
        if (fields["includeImageEvidence"]?.GetValueKind() == JsonValueKind.True)
            throw new YamPdfException("INVALID_INPUT", operation, "PDF-only render helpers do not return image evidence");
        if (configuredWorker is null)
        {
            // Mirror the neutral source choice before provisioning; the worker handles the full job and file I/O.
            var html = fields["html"]?.GetValueKind() ?? JsonValueKind.Null;
            var file = fields["htmlFile"]?.GetValueKind() ?? JsonValueKind.Null;
            if (!(html == JsonValueKind.String && file == JsonValueKind.Null
                || file == JsonValueKind.String && html == JsonValueKind.Null))
                throw new YamPdfException("INVALID_INPUT", operation, "exactly one string source (html or htmlFile) is required");
        }
        return ExecuteAsync(operation, "pdf", (JsonObject)fields.DeepClone(), cancellationToken);
    }

    public Task<ReadOnlyMemory<byte>> MergeAsync(IReadOnlyList<string> paths, CancellationToken cancellationToken = default) =>
        ExecuteAsync("merge", "pdf", new JsonObject { ["inputs"] = JsonSerializer.SerializeToNode(paths) }, cancellationToken);

    public async Task<string> MergeFilesAsync(
        IReadOnlyList<string> paths,
        string outputPath,
        bool overwrite = false,
        int deadlineMs = InlinePdfLimits.FileMergeDeadlineMs,
        CancellationToken cancellationToken = default)
    {
        const string operation = "mergeFiles";
        if (deadlineMs < 1 || deadlineMs > InlinePdfLimits.FileMergeDeadlineMs)
            throw new YamPdfException("INVALID_INPUT", operation, "deadlineMs is outside the native file merge bounds");

        var fields = new JsonObject
        {
            ["filePaths"] = JsonSerializer.SerializeToNode(paths),
            ["outputPath"] = outputPath,
            ["overwrite"] = overwrite,
            ["deadlineMs"] = deadlineMs,
        };
        var transportTimeout = TimeSpan.FromMilliseconds(deadlineMs + InlinePdfLimits.FileMergeTransportGraceMs);
        var payload = await ExecuteAsync(operation, "json", fields, cancellationToken, transportTimeout).ConfigureAwait(false);
        using var result = ParseJson(payload, operation);
        if (result.RootElement.ValueKind == JsonValueKind.Object && result.RootElement.TryGetProperty("path", out var path)
            && path.ValueKind == JsonValueKind.String && path.GetString() is { Length: > 0 } published)
            return published;
        throw new YamPdfException("IO_ERROR", operation, "worker returned no published path");
    }

    public Task<ReadOnlyMemory<byte>> MergeBytesAsync(IReadOnlyList<ReadOnlyMemory<byte>> inputs, CancellationToken cancellationToken = default)
    {
        if (inputs.Count is < 1 or > InlinePdfLimits.MaxInputs)
            throw new YamPdfException("INVALID_INPUT", "merge", $"inputsBase64 must hold 1 to {InlinePdfLimits.MaxInputs} PDFs");
        cancellationToken.ThrowIfCancellationRequested();
        long total = 0;
        var wireCapacity = 80;
        for (var index = 0; index < inputs.Count; index++)
        {
            var size = inputs[index].Length;
            if (size is < 1 or > InlinePdfLimits.MaxPdfBytes)
                throw new YamPdfException("INVALID_INPUT", "merge", $"inputsBase64[{index}] exceeds the input byte limit or is empty");
            total += size;
            wireCapacity += Base64Length(size) + 3;
            if (total > InlinePdfLimits.MaxAggregateBytes)
                throw new YamPdfException("INVALID_INPUT", "merge", $"inputsBase64[{index}] exceeds the aggregate byte limit");
        }
        var request = WriteBinaryRequest("merge", wireCapacity, writer => {
            writer.WriteStartArray("inputsBase64");
            foreach (var input in inputs)
            {
                cancellationToken.ThrowIfCancellationRequested();
                writer.WriteBase64StringValue(input.Span);
            }
            writer.WriteEndArray();
        });
        return ExecuteAsync("merge", "pdf", request, cancellationToken);
    }

    public async Task<JsonDocument> InspectAsync(string path, CancellationToken cancellationToken = default)
    {
        var payload = await ExecuteAsync("inspect", "json", new JsonObject { ["inputs"] = new JsonArray(path) }, cancellationToken).ConfigureAwait(false);
        return ParseJson(payload, "inspect");
    }

    public sealed record InspectOptions(bool IncludeCatalog = false);
    public sealed record CatalogInspection(
        Dictionary<string, string> Metadata,
        string[] FormNames,
        bool FormNamesTruncated,
        string[] PageLabels,
        Bookmark[] Bookmarks,
        string[] Attachments);
    public sealed record Bookmark(string Title, int? Page);
    public sealed record InspectResult(int Pages, Dictionary<string, double>[] BoxesMm, bool Encrypted, CatalogInspection? Catalog = null);

    /// <summary>Typed inspect projection; the default keeps the legacy result without catalog data.</summary>
    public async Task<InspectResult> InspectDetailedAsync(string path, InspectOptions? options = null, CancellationToken cancellationToken = default)
    {
        var fields = new JsonObject { ["inputs"] = new JsonArray(path) };
        if (options?.IncludeCatalog == true) fields["includeCatalog"] = true;
        var payload = await ExecuteAsync("inspect", "json", fields, cancellationToken).ConfigureAwait(false);
        using var document = ParseJson(payload, "inspect");
        var result = document.Deserialize<InspectResult>(new JsonSerializerOptions { PropertyNameCaseInsensitive = true })
            ?? throw new YamPdfException("IO_ERROR", "inspect", "worker returned invalid inspection JSON");
        if (options?.IncludeCatalog == true && result.Catalog is null)
            throw new YamPdfException("UNSUPPORTED_CAPABILITY", "inspect", "the selected YamPdf worker does not return a catalog inventory; update the worker or use ordinary inspection");
        return result;
    }

    public async Task<JsonDocument> SaveAsync(ReadOnlyMemory<byte> pdf, string path, bool overwrite = false, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if ((long)pdf.Length * 4 / 3 >= InlinePdfLimits.MaxRequestBytes)
            throw new YamPdfException("INVALID_INPUT", "save", "PDF bytes exceed the worker request limit");
        var request = WriteBinaryRequest("save", Base64Length(pdf.Length) + 128, writer => {
            writer.WriteBase64String("bytesBase64", pdf.Span);
            writer.WriteString("path", path);
            writer.WriteBoolean("overwrite", overwrite);
        });
        var payload = await ExecuteAsync("save", "json", request, cancellationToken).ConfigureAwait(false);
        return ParseJson(payload, "save");
    }

    private Task<ReadOnlyMemory<byte>> ExecuteAsync(string operation, string kind, JsonObject fields, CancellationToken cancellationToken, TimeSpan? operationTimeout = null)
    {
        cancellationToken.ThrowIfCancellationRequested();
        fields["operation"] = operation;
        fields["contractVersion"] = InlinePdfLimits.ContractVersion;
        return ExecuteAsync(operation, kind, JsonSerializer.SerializeToUtf8Bytes(fields), cancellationToken, operationTimeout);
    }

    private static int Base64Length(int bytes) => ((bytes + 2) / 3) * 4;

    private static ReadOnlyMemory<byte> WriteBinaryRequest(string operation, int initialCapacity, Action<Utf8JsonWriter> writeFields)
    {
        var buffer = new ArrayBufferWriter<byte>(initialCapacity);
        using var writer = new Utf8JsonWriter(buffer);
        writer.WriteStartObject();
        writer.WriteString("operation", operation);
        writer.WriteNumber("contractVersion", InlinePdfLimits.ContractVersion);
        writeFields(writer);
        writer.WriteEndObject();
        writer.Flush();
        return buffer.WrittenMemory;
    }

    private async Task<ReadOnlyMemory<byte>> ExecuteAsync(string operation, string kind, ReadOnlyMemory<byte> request, CancellationToken cancellationToken, TimeSpan? operationTimeout = null)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (request.Length > InlinePdfLimits.MaxRequestBytes)
            throw new YamPdfException("INVALID_INPUT", operation, "worker request exceeds its byte limit");

        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        deadline.CancelAfter(timeout ?? operationTimeout ?? TimeSpan.FromMinutes(2));
        string worker;
        try { worker = await ResolveWorkerAsync(operation, deadline.Token).ConfigureAwait(false); }
        catch (OperationCanceledException error) when (deadline.IsCancellationRequested)
        {
            var code = cancellationToken.IsCancellationRequested ? "CANCELLED" : "RENDER_TIMEOUT";
            throw new YamPdfException(code, operation, "native worker provisioning was interrupted", error);
        }
        var startInfo = new ProcessStartInfo(worker) {
            UseShellExecute = false, RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
        };
        startInfo.Environment.Clear();
        foreach (var pair in WorkerEnvironment.Filtered()) startInfo.Environment[pair.Key] = pair.Value;
        using var process = new Process { StartInfo = startInfo };
        try
        {
            if (!process.Start()) throw new YamPdfException("ENGINE_UNAVAILABLE", operation, "native worker failed to start");
        }
        catch (Win32Exception error)
        {
            throw new YamPdfException("ENGINE_UNAVAILABLE", operation, error.Message, error);
        }

        using var registration = deadline.Token.Register(() => Stop(process));
        try
        {
            var stdout = ReadBoundedAsync(process.StandardOutput.BaseStream, ResultLimit, () => Stop(process), deadline.Token);
            var stderr = ReadBoundedAsync(process.StandardError.BaseStream, ErrorLimit, onOverflow: null, deadline.Token);
            var input = SendAsync(process.StandardInput.BaseStream, request, deadline.Token);
            await Task.WhenAll(stdout, stderr, input, process.WaitForExitAsync(deadline.Token)).ConfigureAwait(false);
            if (process.ExitCode != 0)
                throw new YamPdfException("IO_ERROR", operation, $"worker exited with {process.ExitCode}: {Encoding.UTF8.GetString(stderr.Result.Span)}");
            return ParseFrame(stdout.Result, operation, kind);
        }
        catch (Exception error) when (deadline.IsCancellationRequested && error is OperationCanceledException or IOException)
        {
            var code = cancellationToken.IsCancellationRequested ? "CANCELLED" : "RENDER_TIMEOUT";
            throw new YamPdfException(code, operation, "native worker was interrupted", error);
        }
        catch (IOException error)
        {
            throw new YamPdfException("IO_ERROR", operation, error.Message, error);
        }
        finally
        {
            Stop(process);
        }
    }

    private async Task<string> ResolveWorkerAsync(string operation, CancellationToken cancellationToken)
    {
        if (configuredWorker is not null) return configuredWorker;
        try { return await WorkerProvisionService.ResolveAsync(true, cancellationToken).ConfigureAwait(false); }
        catch (OperationCanceledException) { throw; }
        catch (Exception error) when (error is IOException or HttpRequestException or InvalidDataException or UnauthorizedAccessException or PlatformNotSupportedException)
        { throw new YamPdfException("ENGINE_UNAVAILABLE", operation, error.Message, error); }
    }

    private static void Stop(Process process)
    {
        try { if (!process.HasExited) process.Kill(entireProcessTree: true); }
        catch (InvalidOperationException) { }
        catch (Win32Exception) when (process.HasExited) { }
    }

    private static async Task SendAsync(Stream input, ReadOnlyMemory<byte> request, CancellationToken cancellationToken)
    {
        await using (input.ConfigureAwait(false))
            await input.WriteAsync(request, cancellationToken).ConfigureAwait(false);
    }

    private static async Task<ReadOnlyMemory<byte>> ReadBoundedAsync(Stream stream, int limit, Action? onOverflow, CancellationToken cancellationToken)
    {
        using var output = new MemoryStream();
        var chunk = new byte[8192];
        int read;
        while ((read = await stream.ReadAsync(chunk, cancellationToken).ConfigureAwait(false)) != 0)
        {
            var remaining = limit - (int)output.Length;
            if (read > remaining && onOverflow is not null)
            {
                onOverflow();
                throw new IOException("native worker result exceeds its byte limit");
            }
            output.Write(chunk, 0, Math.Min(read, remaining));
        }
        return output.GetBuffer().AsMemory(0, (int)output.Length);
    }

    private static JsonDocument ParseJson(ReadOnlyMemory<byte> payload, string operation)
    {
        try { return JsonDocument.Parse(payload); }
        catch (JsonException error) { throw new YamPdfException("IO_ERROR", operation, "invalid worker JSON payload", error); }
    }

    private static ReadOnlyMemory<byte> ParseFrame(ReadOnlyMemory<byte> frame, string operation, string kind)
    {
        YamPdfException InvalidFrame(string message) => new("IO_ERROR", operation, message);
        if (frame.Length < sizeof(uint)) throw InvalidFrame("truncated frame header length");
        var size = BinaryPrimitives.ReadUInt32BigEndian(frame.Span);
        if (size > HeaderLimit || size > frame.Length - sizeof(uint)) throw InvalidFrame("invalid frame header size");
        try
        {
            using var header = JsonDocument.Parse(frame.Slice(sizeof(uint), (int)size));
            var value = header.RootElement;
            var payload = frame[(sizeof(uint) + (int)size)..];
            if (value.ValueKind != JsonValueKind.Object || !value.TryGetProperty("ok", out var ok))
                throw InvalidFrame("invalid frame status");
            if (ok.ValueKind == JsonValueKind.False)
            {
                if (!payload.IsEmpty) throw InvalidFrame("unexpected diagnostic payload");
                throw new YamPdfException(value.GetProperty("code").GetString() ?? throw InvalidFrame("missing diagnostic code"),
                    value.GetProperty("operation").GetString() ?? throw InvalidFrame("missing diagnostic operation"),
                    value.GetProperty("message").GetString() ?? throw InvalidFrame("missing diagnostic message"));
            }
            if (ok.ValueKind != JsonValueKind.True || value.GetProperty("kind").GetString() != kind
                || !value.GetProperty("payloadLength").TryGetInt32(out var length) || length != payload.Length)
                throw InvalidFrame("unexpected frame kind or payload size");
            return payload;
        }
        catch (Exception error) when (error is JsonException or KeyNotFoundException or InvalidOperationException)
        {
            throw new YamPdfException("IO_ERROR", operation, "malformed worker frame", error);
        }
    }
}
