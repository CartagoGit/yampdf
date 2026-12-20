package io.yampdf;

import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.channels.FileLock;
import java.nio.channels.OverlappingFileLockException;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.AclEntry;
import java.nio.file.attribute.AclEntryPermission;
import java.nio.file.attribute.AclEntryFlag;
import java.nio.file.attribute.AclEntryType;
import java.nio.file.attribute.AclFileAttributeView;
import java.nio.file.attribute.BasicFileAttributes;
import java.nio.file.attribute.PosixFilePermissions;
import java.nio.file.attribute.UserPrincipal;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.core.ObjectReadContext;

/** Select and activate the single certified packaged native worker on demand. */
final class WorkerProvisionService {
    private static final String VERSION = "(?:0|[1-9][0-9]*)\\.(?:0|[1-9][0-9]*)\\.(?:0|[1-9][0-9]*)(?:-(?:alpha|beta)\\.(?:0|[1-9][0-9]*))?";
    private static final Pattern TARGET = Pattern.compile("(?:linux-(?:x64|arm64)-(?:glibc|musl)|(?:macos|windows)-(?:x64|arm64))");
    private static final Pattern DIGEST = Pattern.compile("[a-f0-9]{64}");
    private static final String RELEASE_BASE = "https://github.com/CartagoGit/yampdf/releases/download/";
    private static final int MAX_MANIFEST_BYTES = 64 * 1024;
    private static final int MAX_WORKER_BYTES = 64 * 1024 * 1024;
    private static final int MAX_REDIRECTS = 5;
    private static final int IO_TIMEOUT_MS = 15_000;

    record Asset(String filename, int bytes, String sha256) { }
    record Manifest(String release, String revision, String coreVersion, Map<String, Asset> assets) { }
    @FunctionalInterface interface Downloader { void download(URI url, Asset asset, Path destination, long deadline) throws IOException; }

    static Path provision(long operationDeadline) {
        try (InputStream resource = WorkerProvisionService.class.getResourceAsStream("/io/yampdf/worker-assets.json")) {
            if (resource == null) throw failure("No certified worker manifest in this JAR; set YAMPDF_WORKER");
            Manifest manifest = manifest(resource.readNBytes(MAX_MANIFEST_BYTES + 1));
            String os = System.getProperty("os.name", "");
            String target = target(os, System.getProperty("os.arch", ""), os.equalsIgnoreCase("linux") ? linuxLibc() : null);
            Asset asset = manifest.assets().get(target);
            if (asset == null) throw failure("No certified worker for this platform");
            boolean windows = target.startsWith("windows-");
            Map<String, String> env = System.getenv();
            Path cache = cacheRoot(env, env.getOrDefault("HOME", System.getProperty("user.home", "")), windows);
            boolean offline = Set.of("1", "true", "yes").contains(env.getOrDefault("YAMPDF_OFFLINE", "").trim().toLowerCase(Locale.ROOT));
            long now = System.nanoTime();
            long deadline = now + Math.min(TimeUnit.SECONDS.toNanos(120), operationDeadline - now);
            return provisionAsset(cache, manifest.release(), asset, windows, offline, deadline, WorkerProvisionService::download);
        } catch (IOException | IllegalArgumentException error) {
            // HTTP errors may carry a short-lived signed URL; never include underlying exception text.
            throw failure("Could not provision the verified YamPdf worker; set YAMPDF_WORKER for an explicit executable");
        }
    }

    static String target(String os, String architecture, String libc) {
        String arch = switch (architecture.toLowerCase(Locale.ROOT)) {
            case "amd64", "x86_64" -> "x64";
            case "aarch64", "arm64" -> "arm64";
            default -> throw failure("No verified worker for this CPU architecture");
        };
        String lowered = os.toLowerCase(Locale.ROOT);
        if (lowered.startsWith("windows")) return "windows-" + arch;
        if (lowered.equals("mac os x") || lowered.equals("darwin")) return "macos-" + arch;
        if (lowered.equals("linux") && ("glibc".equals(libc) || "musl".equals(libc))) return "linux-" + arch + "-" + libc;
        throw failure("Cannot determine a supported worker operating system and ABI");
    }

    private static String linuxLibc() throws IOException {
        // The JVM process maps reveal the loaded runtime ABI without invoking an untrusted executable.
        try (InputStream maps = Files.newInputStream(Path.of("/proc/self/maps"))) {
            byte[] data = maps.readNBytes(2 * 1024 * 1024 + 1);
            if (data.length > 2 * 1024 * 1024) throw failure("Cannot determine Linux libc within the inspection bound");
            String text = new String(data, StandardCharsets.UTF_8);
            boolean musl = Pattern.compile("/(?:ld-musl-[^/\\s]+\\.so\\.1|libc\\.musl-[^/\\s]+\\.so\\.1)(?:\\s|$)").matcher(text).find();
            boolean glibc = Pattern.compile("/(?:libc\\.so\\.6|ld-linux-[^/\\s]+\\.so\\.[0-9]+)(?:\\s|$)").matcher(text).find();
            if (musl == glibc) throw failure("Cannot determine Linux libc unambiguously");
            return musl ? "musl" : "glibc";
        }
    }

    static Path cacheRoot(Map<String, String> env, String home, boolean windows) {
        String override = env.get("YAMPDF_WORKER_CACHE");
        if (override != null && !override.isBlank()) return absolute(override);
        if (windows) {
            String local = env.get("LOCALAPPDATA");
            if (local == null || local.isBlank()) throw failure("LOCALAPPDATA is required for the Windows worker cache");
            return absolute(local).resolve("YamPdf/worker-cache");
        }
        String xdg = env.get("XDG_CACHE_HOME");
        return (xdg != null && !xdg.isBlank() ? absolute(xdg) : absolute(home).resolve(".cache")).resolve("yampdf/workers");
    }

    private static Path absolute(String value) {
        Path path = Path.of(value);
        if (!path.isAbsolute()) throw failure("Worker cache must be an absolute path");
        return path.normalize();
    }

    static Manifest manifest(byte[] bytes) throws IOException {
        if (bytes.length == 0 || bytes.length > MAX_MANIFEST_BYTES) throw failure("Packaged worker manifest exceeds the size limit");
        try (JsonParser parser = WorkerTransportService.requestJsonFactory().createParser(ObjectReadContext.empty(), bytes)) {
            require(parser.nextToken() == JsonToken.START_OBJECT);
            int schema = -1;
            String release = null, revision = null, core = null;
            Map<String, Asset> assets = new HashMap<>();
            Set<String> seen = new HashSet<>();
            while (parser.nextToken() == JsonToken.PROPERTY_NAME) {
                String key = parser.currentName();
                require(seen.add(key));
                JsonToken token = parser.nextToken();
                switch (key) {
                    case "schemaVersion" -> { require(token == JsonToken.VALUE_NUMBER_INT); schema = parser.getIntValue(); }
                    case "releaseTag" -> release = string(parser, token);
                    case "revision" -> revision = string(parser, token);
                    case "coreVersion" -> core = string(parser, token);
                    case "assets" -> {
                        require(token == JsonToken.START_ARRAY);
                        while ((token = parser.nextToken()) == JsonToken.START_OBJECT) {
                            require(assets.size() < 32);
                            readAsset(parser, assets);
                        }
                        require(token == JsonToken.END_ARRAY);
                    }
                    default -> throw failure("Unknown packaged worker manifest property");
                }
            }
            require(parser.currentToken() == JsonToken.END_OBJECT && parser.nextToken() == null && schema == 1
                && release != null && release.matches("v" + VERSION) && revision != null && revision.matches("[a-f0-9]{40}")
                && core != null && core.matches(VERSION) && !assets.isEmpty());
            return new Manifest(release, revision, core, Map.copyOf(assets));
        }
    }

    private static String string(JsonParser parser, JsonToken token) throws IOException {
        require(token == JsonToken.VALUE_STRING);
        return parser.getString();
    }

    private static void readAsset(JsonParser parser, Map<String, Asset> assets) throws IOException {
        String target = null, filename = null, digest = null;
        int bytes = -1;
        Set<String> seen = new HashSet<>();
        while (parser.nextToken() == JsonToken.PROPERTY_NAME) {
            String key = parser.currentName();
            require(seen.add(key));
            JsonToken token = parser.nextToken();
            switch (key) {
                case "target" -> target = string(parser, token);
                case "filename" -> filename = string(parser, token);
                case "bytes" -> { require(token == JsonToken.VALUE_NUMBER_INT); bytes = parser.getIntValue(); }
                case "sha256" -> digest = string(parser, token);
                default -> throw failure("Unknown packaged worker asset property");
            }
        }
        require(parser.currentToken() == JsonToken.END_OBJECT && target != null && TARGET.matcher(target).matches()
            && filename != null && filename.equals("yampdf-worker-" + target + (target.startsWith("windows-") ? ".exe" : ""))
            && digest != null && DIGEST.matcher(digest).matches() && bytes > 0 && bytes <= MAX_WORKER_BYTES);
        require(assets.putIfAbsent(target, new Asset(filename, bytes, digest)) == null);
    }

    private static void require(boolean valid) {
        if (!valid) throw failure("Invalid packaged worker manifest");
    }

    private static YamPdfException failure(String detail) { return new YamPdfException("ENGINE_UNAVAILABLE", "worker", detail); }

    private static int remainingMillis(long deadline) throws IOException {
        long remaining = deadline - System.nanoTime();
        if (remaining <= 0) throw new IOException("Worker provisioning deadline exceeded");
        return (int)Math.max(1, Math.min(IO_TIMEOUT_MS, TimeUnit.NANOSECONDS.toMillis(remaining)));
    }

    private static MessageDigest sha256() {
        try { return MessageDigest.getInstance("SHA-256"); }
        catch (NoSuchAlgorithmException error) { throw new IllegalStateException("SHA-256 unavailable", error); }
    }

    /** No symlinks or reparse redirects are admitted in the cache path. */
    private static void directDirectory(Path directory, boolean create, boolean windows) throws IOException {
        Path current = directory.getRoot();
        UserPrincipal owner = currentUser(directory);
        verifyAncestor(current, owner, windows);
        for (Path segment : directory) {
            current = current.resolve(segment);
            if (create && !Files.exists(current, LinkOption.NOFOLLOW_LINKS)) {
                try {
                    if (windows) Files.createDirectory(current);
                    else Files.createDirectory(current, PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rwx------")));
                } catch (FileAlreadyExistsException ignored) { /* Another valid adopter may have created it. */ }
            }
            verifyAncestor(current, owner, windows);
        }
    }

    private static void verifyAncestor(Path path, UserPrincipal owner, boolean windows) throws IOException {
        BasicFileAttributes info = Files.readAttributes(path, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
        if (!info.isDirectory() || info.isSymbolicLink() || !path.toRealPath().equals(path.toAbsolutePath()))
            throw new IOException("Unsafe worker cache directory");
        if (windows) {
            secureWindowsObject(path, owner, true);
        } else {
            UserPrincipal ancestorOwner = Files.getOwner(path, LinkOption.NOFOLLOW_LINKS);
            int mode = (Integer) Files.getAttribute(path, "unix:mode", LinkOption.NOFOLLOW_LINKS);
            if ((!ancestorOwner.equals(owner) && !ancestorOwner.getName().equals("root"))
                || ((mode & 0022) != 0 && (mode & 01000) == 0)) {
                throw new IOException("Worker cache ancestor can be replaced by another user");
            }
        }
    }

    private static UserPrincipal currentUser(Path path) throws IOException {
        if (System.getProperty("os.name", "").equalsIgnoreCase("linux")) {
            return Files.getOwner(Path.of("/proc", Long.toString(ProcessHandle.current().pid())), LinkOption.NOFOLLOW_LINKS);
        }
        return path.getFileSystem().getUserPrincipalLookupService().lookupPrincipalByName(System.getProperty("user.name"));
    }

    private static boolean trustedWindowsPrincipal(UserPrincipal principal, UserPrincipal owner) {
        String name = principal.getName().toUpperCase(Locale.ROOT);
        return principal.equals(owner) || Set.of("NT AUTHORITY\\SYSTEM", "BUILTIN\\ADMINISTRATORS",
            "NT SERVICE\\TRUSTEDINSTALLER").contains(name);
    }

    private static void secureWindowsObject(Path path, UserPrincipal owner, boolean ancestor) throws IOException {
        UserPrincipal actualOwner = Files.getOwner(path, LinkOption.NOFOLLOW_LINKS);
        if (!trustedWindowsPrincipal(actualOwner, owner)) throw new IOException("Foreign worker cache owner");
        AclFileAttributeView view = Files.getFileAttributeView(path, AclFileAttributeView.class, LinkOption.NOFOLLOW_LINKS);
        if (view == null) throw new IOException("Worker cache ACL cannot be inspected");
        Set<AclEntryPermission> writes = ancestor
            ? Set.of(AclEntryPermission.DELETE, AclEntryPermission.DELETE_CHILD, AclEntryPermission.WRITE_ACL, AclEntryPermission.WRITE_OWNER)
            : Set.of(AclEntryPermission.WRITE_DATA, AclEntryPermission.APPEND_DATA, AclEntryPermission.WRITE_ATTRIBUTES,
                AclEntryPermission.WRITE_NAMED_ATTRS, AclEntryPermission.DELETE, AclEntryPermission.DELETE_CHILD,
                AclEntryPermission.WRITE_ACL, AclEntryPermission.WRITE_OWNER);
        for (AclEntry entry : view.getAcl()) {
            if (entry.type() == AclEntryType.ALLOW && !entry.flags().contains(AclEntryFlag.INHERIT_ONLY)
                && !trustedWindowsPrincipal(entry.principal(), owner)
                && entry.permissions().stream().anyMatch(writes::contains)) throw new IOException("Worker cache ACL permits foreign writes");
        }
    }

    private static void privateDirectory(Path directory, UserPrincipal owner, boolean windows) throws IOException {
        if (!Files.getOwner(directory, LinkOption.NOFOLLOW_LINKS).equals(owner)) throw new IOException("Foreign worker cache directory");
        if (windows) {
            secureWindowsObject(directory, owner, false);
        } else {
            int mode = (Integer) Files.getAttribute(directory, "unix:mode", LinkOption.NOFOLLOW_LINKS);
            if ((mode & 0022) != 0) throw new IOException("Worker cache directory is writable by other users");
        }
    }

    static boolean verified(Path path, Asset asset, boolean windows, UserPrincipal owner) {
        try {
            BasicFileAttributes first = Files.readAttributes(path, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
            if (!first.isRegularFile() || first.size() != asset.bytes() || !path.toRealPath().equals(path.toAbsolutePath())
                || !Files.getOwner(path, LinkOption.NOFOLLOW_LINKS).equals(owner) || (!windows && !Files.isExecutable(path))) return false;
            if (windows) secureWindowsObject(path, owner, false);
            else if (((Integer) Files.getAttribute(path, "unix:mode", LinkOption.NOFOLLOW_LINKS) & 0022) != 0) return false;
            MessageDigest digest = sha256();
            try (FileChannel channel = FileChannel.open(path, StandardOpenOption.READ, LinkOption.NOFOLLOW_LINKS)) {
                ByteBuffer buffer = ByteBuffer.allocate(64 * 1024);
                long count = 0;
                while (channel.read(buffer) != -1) {
                    buffer.flip(); count += buffer.remaining();
                    if (count > asset.bytes()) return false;
                    digest.update(buffer); buffer.clear();
                }
                if (count != asset.bytes() || !HexFormat.of().formatHex(digest.digest()).equals(asset.sha256())) return false;
            }
            BasicFileAttributes last = Files.readAttributes(path, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
            return last.isRegularFile() && last.size() == asset.bytes() && first.lastModifiedTime().equals(last.lastModifiedTime())
                && (first.fileKey() != null ? first.fileKey().equals(last.fileKey()) : windows && last.fileKey() == null);
        } catch (IOException error) { return false; }
    }

    static Path provisionAsset(Path cache, String release, Asset asset, boolean windows, boolean offline,
                               long deadline, Downloader downloader) throws IOException {
        require(release.matches("v" + VERSION) && DIGEST.matcher(asset.sha256()).matches() && asset.filename().matches("yampdf-worker-[a-z0-9-]+(?:\\.exe)?"));
        Path directory = cache.resolve(release).resolve(asset.sha256());
        Path worker = directory.resolve(asset.filename());
        UserPrincipal owner = currentUser(cache);
        if (Files.exists(directory, LinkOption.NOFOLLOW_LINKS)) {
            directDirectory(directory, false, windows);
            for (Path part : new Path[]{cache, cache.resolve(release), directory}) privateDirectory(part, owner, windows);
            if (verified(worker, asset, windows, owner)) return worker;
        }
        if (offline) throw failure("Verified worker unavailable in the offline cache");
        remainingMillis(deadline);
        directDirectory(directory, true, windows);
        for (Path part : new Path[]{cache, cache.resolve(release), directory}) privateDirectory(part, owner, windows);
        Path lockPath = directory.resolve(".activation.lock");
        try (FileChannel channel = FileChannel.open(lockPath, StandardOpenOption.CREATE, StandardOpenOption.WRITE, LinkOption.NOFOLLOW_LINKS)) {
            if (!Files.isRegularFile(lockPath, LinkOption.NOFOLLOW_LINKS) || !Files.getOwner(lockPath, LinkOption.NOFOLLOW_LINKS).equals(owner)
                || !lockPath.toRealPath().equals(lockPath.toAbsolutePath())) throw new IOException("Unsafe worker cache lock");
            try (FileLock lock = waitLock(channel, deadline)) {
                if (verified(worker, asset, windows, owner)) return worker;
                if (Files.exists(worker, LinkOption.NOFOLLOW_LINKS) && (!Files.isRegularFile(worker, LinkOption.NOFOLLOW_LINKS)
                    || !Files.getOwner(worker, LinkOption.NOFOLLOW_LINKS).equals(owner))) throw new IOException("Unsafe worker cache entry");
                Path temporary = Files.createTempFile(directory, ".worker-", ".partial");
                try {
                    downloader.download(URI.create(RELEASE_BASE + release + "/" + asset.filename()), asset, temporary, deadline);
                    if (!windows) Files.setPosixFilePermissions(temporary, PosixFilePermissions.fromString("rwx------"));
                    if (!verified(temporary, asset, windows, owner)) throw new IOException("Worker bytes differ from certified asset");
                    Files.move(temporary, worker, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
                    if (!verified(worker, asset, windows, owner)) throw new IOException("Activated worker differs from certified asset");
                    return worker;
                } finally { Files.deleteIfExists(temporary); }
            }
        }
    }

    private static FileLock waitLock(FileChannel channel, long deadline) throws IOException {
        while (true) {
            remainingMillis(deadline);
            try {
                FileLock lock = channel.tryLock();
                if (lock != null) return lock;
            } catch (OverlappingFileLockException ignored) { /* A same-JVM adopter holds the lock. */ }
            try { Thread.sleep(Math.min(25, remainingMillis(deadline))); }
            catch (InterruptedException error) { Thread.currentThread().interrupt(); throw failure("Worker provisioning interrupted"); }
        }
    }

    static URI redirect(URI source, URI current, String location) throws IOException {
        if (location == null || location.isBlank()) throw new IOException("Invalid worker download redirect");
        URI next = current.resolve(location);
        if (!"https".equals(next.getScheme()) || next.getHost() == null || next.getRawUserInfo() != null
            || (next.getPort() != -1 && next.getPort() != 443) || next.getRawFragment() != null) throw new IOException("Unapproved worker download redirect");
        String host = next.getHost().toLowerCase(Locale.ROOT);
        if (!(host.equals("github.com") && source.getRawPath().equals(next.getRawPath()))
            && !Set.of("release-assets.githubusercontent.com", "objects.githubusercontent.com").contains(host))
            throw new IOException("Unapproved worker download redirect");
        return next;
    }

    private static void download(URI source, Asset asset, Path destination, long deadline) throws IOException {
        URI current = source;
        for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
            HttpURLConnection connection = (HttpURLConnection)current.toURL().openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(remainingMillis(deadline));
            connection.setReadTimeout(remainingMillis(deadline));
            connection.setRequestProperty("Accept", "application/octet-stream");
            connection.setRequestProperty("Accept-Encoding", "identity");
            try {
                int status = connection.getResponseCode();
                if (Set.of(301, 302, 303, 307, 308).contains(status)) {
                    if (hop == MAX_REDIRECTS) throw new IOException("Too many worker download redirects");
                    current = redirect(source, current, connection.getHeaderField("Location"));
                    continue;
                }
                long contentLength = connection.getContentLengthLong();
                String encoding = connection.getHeaderField("Content-Encoding");
                if (status != 200 || (contentLength != -1 && contentLength != asset.bytes()) || (encoding != null && !encoding.equalsIgnoreCase("identity")))
                    throw new IOException("Unexpected worker download response");
                try (InputStream input = connection.getInputStream(); FileChannel output = FileChannel.open(destination, StandardOpenOption.WRITE, LinkOption.NOFOLLOW_LINKS)) {
                    byte[] buffer = new byte[64 * 1024];
                    int remaining = asset.bytes();
                    while (true) {
                        connection.setReadTimeout(remainingMillis(deadline));
                        int count = input.read(buffer, 0, Math.min(buffer.length, remaining + 1));
                        if (count == -1) break;
                        remaining -= count;
                        if (remaining < 0) throw new IOException("Worker exceeds certified size");
                        ByteBuffer chunk = ByteBuffer.wrap(buffer, 0, count);
                        while (chunk.hasRemaining()) output.write(chunk);
                    }
                    if (remaining != 0) throw new IOException("Incomplete worker download");
                    output.force(true);
                }
                return;
            } finally { connection.disconnect(); }
        }
        throw new IOException("Worker download did not complete");
    }
}
