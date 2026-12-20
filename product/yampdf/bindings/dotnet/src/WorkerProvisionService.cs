using System.Net;
using System.Net.Http.Headers;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text.Json;

namespace YamPdf;

/// <summary>Resolves the one admitted worker for this runtime on first HTML render.</summary>
internal static class WorkerProvisionService
{
    private const long MaximumBytes = 64 * 1024 * 1024;
    private static readonly HttpClient Http = new(new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromMinutes(2) };

    public static async Task<string> ResolveAsync(CancellationToken cancellationToken)
    {
        await using var manifestStream = typeof(WorkerProvisionService).Assembly.GetManifestResourceStream("YamPdf.worker-assets.json")
            ?? throw new FileNotFoundException("The packaged worker manifest is missing.");
        var manifest = await JsonSerializer.DeserializeAsync<WorkerManifest>(manifestStream, new JsonSerializerOptions { PropertyNameCaseInsensitive = true }, cancellationToken).ConfigureAwait(false)
            ?? throw new InvalidDataException("The packaged worker manifest is invalid.");
        var target = TargetForRuntime();
        var asset = manifest.Assets.FirstOrDefault(value => value.Target == target)
            ?? throw new InvalidDataException($"No certified worker is available for target {target}.");
        var cache = CacheDirectory();
        Directory.CreateDirectory(cache);
        var directory = Path.Combine(cache, manifest.ReleaseTag, asset.Sha256);
        Directory.CreateDirectory(directory);
        var destination = Path.Combine(directory, asset.Filename);
        if (await IsVerifiedAsync(destination, asset, cancellationToken).ConfigureAwait(false)) return destination;
        if (OfflineRequested()) throw new IOException("The verified worker is absent from the offline cache.");
        var lockPath = Path.Combine(cache, ".locks");
        Directory.CreateDirectory(lockPath);
        var lockFile = Path.Combine(lockPath, $"{manifest.ReleaseTag}-{target}.lock");
        await using var handle = new FileStream(lockFile, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None, 1, FileOptions.Asynchronous);
        if (await IsVerifiedAsync(destination, asset, cancellationToken).ConfigureAwait(false)) return destination;
        var temporary = destination + ".tmp-" + Guid.NewGuid().ToString("N");
        try
        {
            var url = $"https://github.com/CartagoGit/yampdf/releases/download/{Uri.EscapeDataString(manifest.ReleaseTag)}/{Uri.EscapeDataString(asset.Filename)}";
            using var response = await GetApprovedAsync(url, cancellationToken).ConfigureAwait(false);
            if (response.Content.Headers.ContentLength is long length && length != asset.Bytes) throw new InvalidDataException("Worker size does not match the manifest.");
            await using var input = await response.Content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false);
            await using var output = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None, 64 * 1024, FileOptions.Asynchronous | FileOptions.SequentialScan);
            using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
            var buffer = new byte[64 * 1024]; long total = 0; int read;
            while ((read = await input.ReadAsync(buffer, cancellationToken).ConfigureAwait(false)) != 0)
            {
                total += read; if (total > asset.Bytes || total > MaximumBytes) throw new InvalidDataException("Worker exceeds its manifest size.");
                hash.AppendData(buffer, 0, read); await output.WriteAsync(buffer.AsMemory(0, read), cancellationToken).ConfigureAwait(false);
            }
            await output.FlushAsync(cancellationToken).ConfigureAwait(false);
            if (total != asset.Bytes || !CryptographicOperations.FixedTimeEquals(hash.GetHashAndReset(), Convert.FromHexString(asset.Sha256))) throw new InvalidDataException("Worker integrity verification failed.");
            File.Move(temporary, destination, true);
            if (!OperatingSystem.IsWindows()) File.SetUnixFileMode(destination, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
            return destination;
        }
        finally { if (File.Exists(temporary)) File.Delete(temporary); }
    }

    private static async Task<HttpResponseMessage> GetApprovedAsync(string url, CancellationToken cancellationToken)
    {
        for (var redirect = 0; redirect <= 5; redirect++)
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, url); request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/octet-stream"));
            var response = await Http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken).ConfigureAwait(false);
            if ((int)response.StatusCode is >= 300 and < 400)
            {
                var location = response.Headers.Location; response.Dispose();
                if (location is null || location.Scheme != Uri.UriSchemeHttps || location.UserInfo.Length != 0 || !ApprovedHost(location.Host)) throw new InvalidDataException("Worker redirect target is not approved.");
                url = location.AbsoluteUri; continue;
            }
            if (response.StatusCode != HttpStatusCode.OK) { response.Dispose(); throw new IOException($"Worker download returned {(int)response.StatusCode}."); }
            return response;
        }
        throw new InvalidDataException("Worker download exceeded the redirect limit.");
    }

    private static bool ApprovedHost(string host) => host.Equals("github.com", StringComparison.OrdinalIgnoreCase) || host.Equals("release-assets.githubusercontent.com", StringComparison.OrdinalIgnoreCase) || host.Equals("objects.githubusercontent.com", StringComparison.OrdinalIgnoreCase);
    private static bool OfflineRequested() => new[] { "1", "true", "yes" }.Contains((Environment.GetEnvironmentVariable("YAMPDF_OFFLINE") ?? "").Trim(), StringComparer.OrdinalIgnoreCase);
    private static string CacheDirectory() { var root = OperatingSystem.IsWindows() ? Environment.GetEnvironmentVariable("LOCALAPPDATA") : Environment.GetEnvironmentVariable("XDG_CACHE_HOME") ?? Path.Combine(Environment.GetEnvironmentVariable("HOME") ?? throw new IOException("HOME is unavailable."), ".cache"); if (string.IsNullOrWhiteSpace(root)) throw new IOException("The user cache root is unavailable."); return Path.Combine(root, "yampdf", "workers"); }
    private static string TargetForRuntime() { var arch = RuntimeInformation.ProcessArchitecture switch { Architecture.X64 => "x64", Architecture.Arm64 => "arm64", _ => throw new PlatformNotSupportedException("Unsupported worker architecture.") }; if (OperatingSystem.IsWindows()) return $"windows-{arch}"; if (OperatingSystem.IsMacOS()) return $"macos-{arch}"; if (OperatingSystem.IsLinux()) return $"linux-{arch}-glibc"; throw new PlatformNotSupportedException("Unsupported worker operating system."); }
    private static async Task<bool> IsVerifiedAsync(string path, WorkerAsset asset, CancellationToken cancellationToken) { if (!File.Exists(path)) return false; var info = new FileInfo(path); if (info.Length != asset.Bytes) return false; await using var stream = File.OpenRead(path); var digest = await SHA256.HashDataAsync(stream, cancellationToken).ConfigureAwait(false); return CryptographicOperations.FixedTimeEquals(digest, Convert.FromHexString(asset.Sha256)); }
    private sealed record WorkerManifest(int SchemaVersion, string ReleaseTag, string Revision, string CoreVersion, WorkerAsset[] Assets);
    private sealed record WorkerAsset(string Target, string Filename, long Bytes, string Sha256);
}
