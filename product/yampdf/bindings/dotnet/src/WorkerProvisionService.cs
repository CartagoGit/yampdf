using System.Net;
using System.Net.Http.Headers;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace YamPdf;

/// <summary>Resolves the certified runtime worker from an embedded release manifest.</summary>
internal static class WorkerProvisionService
{
    private const long MaximumBytes = 64 * 1024 * 1024;
    private const string ReleaseBase = "https://github.com/CartagoGit/yampdf/releases/download/";
    private const string VersionPattern = @"(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-(?:alpha|beta)\.(?:0|[1-9][0-9]*))?";
    private static readonly HttpClient Http = new(new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromMinutes(2) };

    public static async Task<string> ResolveAsync(bool allowDownload, CancellationToken cancellationToken)
    {
        await using var manifestStream = typeof(WorkerProvisionService).Assembly.GetManifestResourceStream("YamPdf.worker-assets.json")
            ?? throw new FileNotFoundException("The packaged worker manifest is missing.");
        if (manifestStream.Length > 64 * 1024) throw new InvalidDataException("Worker manifest is too large.");
        var manifest = await JsonSerializer.DeserializeAsync<WorkerManifest>(manifestStream, new JsonSerializerOptions { PropertyNameCaseInsensitive = true }, cancellationToken).ConfigureAwait(false)
            ?? throw new InvalidDataException("The packaged worker manifest is invalid.");
        ValidateManifest(manifest);
        var target = TargetForRuntime();
        var asset = manifest.Assets.SingleOrDefault(value => value.Target == target)
            ?? throw new PlatformNotSupportedException($"No certified worker is available for target {target}.");
        var root = CacheRoot();
        var directory = Path.Combine(root, "yampdf", "workers", manifest.ReleaseTag, asset.Sha256);
        ValidateDirectoryChain(root, directory);
        var destination = Path.Combine(directory, asset.Filename);
        if (await IsVerifiedAsync(destination, asset, cancellationToken).ConfigureAwait(false)) return destination;
        if (!allowDownload || OfflineRequested()) throw new IOException("The verified worker is absent from the cache; use an online operation or configure YAMPDF_WORKER.");
        CreatePrivateDirectories(root, directory);
        var lockPath = Path.Combine(root, "yampdf", "workers", ".locks");
        CreatePrivateDirectories(root, lockPath);
        var lockFile = Path.Combine(lockPath, $"{manifest.ReleaseTag}-{target}.lock");
        await using var handle = await AcquireLockAsync(lockFile, cancellationToken).ConfigureAwait(false);
        if (await IsVerifiedAsync(destination, asset, cancellationToken).ConfigureAwait(false)) return destination;
        var temporary = destination + ".tmp-" + Guid.NewGuid().ToString("N");
        try
        {
            var url = new Uri($"{ReleaseBase}{manifest.ReleaseTag}/{asset.Filename}");
            using var response = await GetApprovedAsync(url, cancellationToken).ConfigureAwait(false);
            if (response.Content.Headers.ContentLength is long length && length != asset.Bytes) throw new InvalidDataException("Worker size does not match the manifest.");
            await using var input = await response.Content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false);
            using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
            await using (var output = OpenPrivateFile(temporary, FileMode.CreateNew, FileAccess.Write, 64 * 1024))
            {
                var buffer = new byte[64 * 1024];
                long total = 0;
                int read;
                while ((read = await input.ReadAsync(buffer, cancellationToken).ConfigureAwait(false)) != 0)
                {
                    total += read;
                    if (total > asset.Bytes) throw new InvalidDataException("Worker exceeds its manifest size.");
                    hash.AppendData(buffer, 0, read);
                    await output.WriteAsync(buffer.AsMemory(0, read), cancellationToken).ConfigureAwait(false);
                }
                if (total != asset.Bytes || !CryptographicOperations.FixedTimeEquals(hash.GetHashAndReset(), Convert.FromHexString(asset.Sha256)))
                    throw new InvalidDataException("Worker integrity verification failed.");
                await output.FlushAsync(cancellationToken).ConfigureAwait(false);
                output.Flush(flushToDisk: true);
            }
            if (!OperatingSystem.IsWindows()) File.SetUnixFileMode(temporary, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
            WorkerCacheSecurityService.Validate(destination, directory: false, managed: true);
            File.Move(temporary, destination, true);
            if (!await IsVerifiedAsync(destination, asset, cancellationToken).ConfigureAwait(false)) throw new InvalidDataException("Activated worker failed verification.");
            return destination;
        }
        finally { if (File.Exists(temporary)) File.Delete(temporary); }
    }

    private static async Task<FileStream> AcquireLockAsync(string path, CancellationToken cancellationToken)
    {
        while (true)
        {
            cancellationToken.ThrowIfCancellationRequested();
            WorkerCacheSecurityService.Validate(path, directory: false, managed: true);
            try { return OpenPrivateFile(path, FileMode.OpenOrCreate, FileAccess.ReadWrite, 1); }
            catch (IOException error) when ((error.HResult & 0xffff) is 11 or 32 or 33) { await Task.Delay(50, cancellationToken).ConfigureAwait(false); }
        }
    }

    private static void ValidateManifest(WorkerManifest manifest)
    {
        if (manifest.SchemaVersion != 1 || !Regex.IsMatch(manifest.ReleaseTag ?? "", $"^v{VersionPattern}$") ||
            !Regex.IsMatch(manifest.CoreVersion ?? "", $"^{VersionPattern}$") || !Regex.IsMatch(manifest.Revision ?? "", "^[a-f0-9]{40}$") ||
            manifest.Assets is null || manifest.Assets.Length != 8) throw new InvalidDataException("Invalid worker manifest identity.");
        var targets = new HashSet<string>();
        foreach (var asset in manifest.Assets)
        {
            if (asset is null || !Regex.IsMatch(asset.Target ?? "", "^(linux-(x64|arm64)-(glibc|musl)|(macos|windows)-(x64|arm64))$") ||
                !targets.Add(asset.Target!) || asset.Filename != $"yampdf-worker-{asset.Target}{(asset.Target!.StartsWith("windows-") ? ".exe" : "")}" ||
                asset.Bytes <= 0 || asset.Bytes > MaximumBytes || !Regex.IsMatch(asset.Sha256 ?? "", "^[a-f0-9]{64}$"))
                throw new InvalidDataException("Invalid worker manifest asset.");
        }
    }

    private static async Task<HttpResponseMessage> GetApprovedAsync(Uri original, CancellationToken cancellationToken)
    {
        var url = original;
        for (var redirect = 0; redirect <= 5; redirect++)
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, url);
            request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/octet-stream"));
            request.Headers.AcceptEncoding.Add(new StringWithQualityHeaderValue("identity"));
            var response = await Http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken).ConfigureAwait(false);
            if ((int)response.StatusCode is 301 or 302 or 303 or 307 or 308)
            {
                var location = response.Headers.Location;
                response.Dispose();
                if (location is null) throw new InvalidDataException("Worker redirect is missing a location.");
                url = location.IsAbsoluteUri ? location : new Uri(url, location);
                if (url.Scheme != Uri.UriSchemeHttps || !url.IsDefaultPort || url.UserInfo.Length != 0 || url.Fragment.Length != 0 ||
                    !(url.Host == "github.com" && url.AbsolutePath == original.AbsolutePath ||
                      url.Host == "release-assets.githubusercontent.com" || url.Host == "objects.githubusercontent.com"))
                    throw new InvalidDataException("Worker redirect target is not approved.");
                continue;
            }
            if (response.StatusCode != HttpStatusCode.OK) { response.Dispose(); throw new IOException("Worker download did not return a complete asset."); }
            return response;
        }
        throw new InvalidDataException("Worker download exceeded the redirect limit.");
    }

    private static bool OfflineRequested() => new[] { "1", "true", "yes" }.Contains((Environment.GetEnvironmentVariable("YAMPDF_OFFLINE") ?? "").Trim(), StringComparer.OrdinalIgnoreCase);

    private static string CacheRoot()
    {
        var root = OperatingSystem.IsWindows() ? Environment.GetEnvironmentVariable("LOCALAPPDATA") :
            Environment.GetEnvironmentVariable("XDG_CACHE_HOME") ?? Path.Combine(Environment.GetEnvironmentVariable("HOME") ?? throw new IOException("HOME is unavailable."), ".cache");
        if (string.IsNullOrWhiteSpace(root) || !Path.IsPathFullyQualified(root)) throw new IOException("The user cache root must be absolute.");
        return Path.TrimEndingDirectorySeparator(Path.GetFullPath(root));
    }

    private static FileStream OpenPrivateFile(string path, FileMode mode, FileAccess access, int bufferSize)
    {
        var options = new FileStreamOptions { Mode = mode, Access = access, Share = FileShare.None,
            BufferSize = bufferSize, Options = FileOptions.Asynchronous };
        if (!OperatingSystem.IsWindows()) options.UnixCreateMode = UnixFileMode.UserRead | UnixFileMode.UserWrite;
        return new FileStream(path, options);
    }

    private static IEnumerable<string> Ancestors(string root)
    {
        var paths = new Stack<string>();
        for (var ancestor = new DirectoryInfo(root); ancestor is not null; ancestor = ancestor.Parent) paths.Push(ancestor.FullName);
        return paths;
    }

    private static IEnumerable<string> ManagedDirectories(string root, string directory)
    {
        var path = root;
        foreach (var component in Path.GetRelativePath(root, directory).Split(Path.DirectorySeparatorChar))
        {
            path = Path.Combine(path, component);
            yield return path;
        }
    }

    private static void ValidateDirectoryChain(string root, string directory)
    {
        foreach (var path in Ancestors(root)) WorkerCacheSecurityService.Validate(path, directory: true, managed: false);
        foreach (var path in ManagedDirectories(root, directory)) WorkerCacheSecurityService.Validate(path, directory: true, managed: true);
    }

    private static void CreatePrivateDirectories(string root, string directory)
    {
        foreach (var path in Ancestors(root))
            if (!WorkerCacheSecurityService.Validate(path, directory: true, managed: false)) WorkerCacheSecurityService.CreateDirectory(path);
        foreach (var path in ManagedDirectories(root, directory)) WorkerCacheSecurityService.CreateDirectory(path);
        ValidateDirectoryChain(root, directory);
    }

    private static string TargetForRuntime()
    {
        var arch = RuntimeInformation.ProcessArchitecture switch { Architecture.X64 => "x64", Architecture.Arm64 => "arm64", _ => throw new PlatformNotSupportedException("Unsupported worker architecture.") };
        if (OperatingSystem.IsWindows()) return $"windows-{arch}";
        if (OperatingSystem.IsMacOS()) return $"macos-{arch}";
        if (!OperatingSystem.IsLinux()) throw new PlatformNotSupportedException("Unsupported worker operating system.");
        var architecture = arch == "x64" ? "x86_64" : "aarch64";
        var glibc = arch == "x64" ? "ld-linux-x86-64.so.2" : "ld-linux-aarch64.so.1";
        var musl = $"ld-musl-{architecture}.so.1";
        var directories = new[] { "/lib", "/lib64", "/usr/lib", "/usr/lib64", $"/lib/{architecture}-linux-gnu" };
        var hasGlibc = directories.Any(path => File.Exists(Path.Combine(path, glibc)));
        var hasMusl = directories.Any(path => File.Exists(Path.Combine(path, musl)));
        if (hasGlibc == hasMusl) throw new PlatformNotSupportedException("Cannot establish the Linux libc for the certified worker.");
        return $"linux-{arch}-{(hasGlibc ? "glibc" : "musl")}";
    }

    private static async Task<bool> IsVerifiedAsync(string path, WorkerAsset asset, CancellationToken cancellationToken)
    {
        if (!WorkerCacheSecurityService.Validate(path, directory: false, managed: true)) return false;
        var info = new FileInfo(path);
        if (info.Length != asset.Bytes || !OperatingSystem.IsWindows() && (File.GetUnixFileMode(path) & UnixFileMode.UserExecute) == 0) return false;
        await using var stream = File.OpenRead(path);
        using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        var buffer = new byte[64 * 1024];
        long total = 0;
        int read;
        while ((read = await stream.ReadAsync(buffer, cancellationToken).ConfigureAwait(false)) != 0)
        {
            total += read;
            if (total > asset.Bytes) return false;
            hash.AppendData(buffer, 0, read);
        }
        return total == asset.Bytes && CryptographicOperations.FixedTimeEquals(hash.GetHashAndReset(), Convert.FromHexString(asset.Sha256));
    }

    private sealed record WorkerManifest(int SchemaVersion, string ReleaseTag, string Revision, string CoreVersion, WorkerAsset[] Assets);
    private sealed record WorkerAsset(string Target, string Filename, long Bytes, string Sha256);
}
