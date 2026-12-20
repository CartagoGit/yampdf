<?php
declare(strict_types=1);

namespace YamPdf;

require_once __DIR__ . '/VersionConstant.php';

/** Necessity: provision the exact native worker for source-installed PHP packages without Composer scripts. */
final class WorkerProvisionService
{
    private const MAXIMUM_WORKER_BYTES = 64 * 1024 * 1024;
    private const MAXIMUM_REDIRECTS = 5;
    private const DOWNLOAD_TIMEOUT_SECONDS = 120;
    private const RELEASE_HOST = 'github.com';
    private const ASSET_HOSTS = ['release-assets.githubusercontent.com', 'objects.githubusercontent.com'];

    public static function resolve(?string $cacheDirectory = null, ?bool $offline = null): string
    {
        return self::resolveManifest($cacheDirectory, $offline, self::readManifest());
    }

    /** @param array<string,mixed> $manifest */
    private static function resolveManifest(?string $cacheDirectory, ?bool $offline, array $manifest, float $timeoutSeconds = self::DOWNLOAD_TIMEOUT_SECONDS): string
    {
        self::validateManifest($manifest);
        if (!is_finite($timeoutSeconds) || $timeoutSeconds < 0.001 || $timeoutSeconds > self::DOWNLOAD_TIMEOUT_SECONDS) {
            throw new \RuntimeException('The worker download timeout is outside the supported bound.');
        }
        if (($manifest['coreVersion'] ?? null) !== VersionConstant::CORE_VERSION) {
            throw new \RuntimeException('The packaged worker targets a different YamPdf core version; install a compatible PHP package release.');
        }

        $target = self::targetForRuntime();
        if ($target === null) {
            throw new \RuntimeException('No certified YamPdf worker is available for this operating system, architecture, or Linux libc.');
        }
        $asset = null;
        foreach ($manifest['assets'] as $candidate) {
            if ($candidate['target'] === $target) { $asset = $candidate; break; }
        }
        if ($asset === null) throw new \RuntimeException('The packaged worker manifest has no asset for this platform.');

        $cacheDirectory ??= self::cacheDirectory();
        $offline ??= self::offlineRequested();
        $base = self::absolutePath($cacheDirectory);
        self::ensureDirectory($base, false);
        self::ensureDirectory($base . DIRECTORY_SEPARATOR . '.locks', true);
        $lockPath = $base . DIRECTORY_SEPARATOR . '.locks' . DIRECTORY_SEPARATOR . hash('sha256', $manifest['releaseTag'] . "\0" . $target) . '.lock';
        if (is_link($lockPath)) throw new \RuntimeException('The worker cache lock is a symbolic link; remove it and retry.');
        $deadline = hrtime(true) + $timeoutSeconds * 1_000_000_000;
        $lock = @fopen($lockPath, 'c');
        if (!is_resource($lock)) throw new \RuntimeException('Cannot open the private worker cache lock.');
        @chmod($lockPath, 0600);
        while (!flock($lock, LOCK_EX | LOCK_NB)) {
            if (hrtime(true) >= $deadline) { fclose($lock); throw new \RuntimeException('The worker cache lock exceeded its deadline.'); }
            usleep(20_000);
        }
        try {
            $directory = $base . DIRECTORY_SEPARATOR . $manifest['releaseTag'] . DIRECTORY_SEPARATOR . $asset['sha256'];
            self::ensureDirectory($base . DIRECTORY_SEPARATOR . $manifest['releaseTag'], true);
            self::ensureDirectory($directory, true);
            $destination = $directory . DIRECTORY_SEPARATOR . $asset['filename'];
            if (self::isVerifiedWorker($destination, $asset)) return $destination;
            if (file_exists($destination) || is_link($destination)) {
                if (!@unlink($destination)) throw new \RuntimeException('The invalid cached worker cannot be removed safely.');
            }
            if ($offline) throw new \RuntimeException('The verified worker is absent from the offline cache; set YAMPDF_WORKER to a local binary.');
            self::download($manifest, $asset, $destination, $deadline);
            if (!self::isVerifiedWorker($destination, $asset)) {
                @unlink($destination);
                throw new \RuntimeException('The cached worker failed its post-activation integrity check.');
            }
            return $destination;
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    /** Resolve target names with optional values exposed for deterministic platform tests. */
    public static function targetForRuntime(?string $os = null, ?string $architecture = null, ?string $libc = null): ?string
    {
        $os ??= PHP_OS_FAMILY;
        $architecture ??= php_uname('m');
        $architecture = strtolower($architecture);
        if (in_array($architecture, ['x86_64', 'amd64', 'x64'], true)) {
            $arch = 'x64';
        } elseif (in_array($architecture, ['aarch64', 'arm64'], true)) {
            $arch = 'arm64';
        } else {
            $arch = null;
        }
        if ($arch === null) return null;
        if ($os === 'Darwin') return 'macos-' . $arch;
        if ($os === 'Windows') return $arch === 'x64' || $arch === 'arm64' ? 'windows-' . $arch : null;
        if ($os !== 'Linux') return null;
        $libc ??= self::detectLinuxLibc($arch);
        if ($libc !== 'glibc' && $libc !== 'musl') return null;
        return 'linux-' . $arch . '-' . $libc;
    }

    /** @return array<string,mixed> */
    private static function readManifest(): array
    {
        $path = __DIR__ . '/worker-assets.json';
        $contents = @file_get_contents($path);
        if ($contents === false) throw new \RuntimeException('The packaged worker manifest is missing.');
        try { $manifest = json_decode($contents, true, 32, JSON_THROW_ON_ERROR); }
        catch (\JsonException $error) { throw new \RuntimeException('The packaged worker manifest is invalid JSON.'); }
        if (!is_array($manifest)) throw new \RuntimeException('The packaged worker manifest is invalid.');
        return $manifest;
    }

    /** @param array<string,mixed> $manifest */
    private static function validateManifest(array $manifest): void
    {
        if (($manifest['schemaVersion'] ?? null) !== 1
            || !is_string($manifest['releaseTag'] ?? null) || preg_match('/^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-(?:alpha|beta)\.(0|[1-9][0-9]*))?$/D', $manifest['releaseTag']) !== 1
            || !is_string($manifest['revision'] ?? null) || preg_match('/^[a-f0-9]{40}$/D', $manifest['revision']) !== 1
            || !is_string($manifest['coreVersion'] ?? null)
            || preg_match('/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-(?:alpha|beta)\.(0|[1-9][0-9]*))?$/D', $manifest['coreVersion']) !== 1
            || !is_array($manifest['assets'] ?? null)) {
            throw new \RuntimeException('The packaged worker manifest has an unsupported schema or identity.');
        }
        $targets = [];
        $supportedTargets = ['linux-x64-glibc', 'linux-arm64-glibc', 'linux-x64-musl', 'linux-arm64-musl', 'macos-x64', 'macos-arm64', 'windows-x64', 'windows-arm64'];
        foreach ($manifest['assets'] as $asset) {
            if (!is_array($asset) || !is_string($asset['target'] ?? null)
                || !is_string($asset['filename'] ?? null) || !is_int($asset['bytes'] ?? null)
                || $asset['bytes'] < 1 || $asset['bytes'] > self::MAXIMUM_WORKER_BYTES
                || !is_string($asset['sha256'] ?? null) || preg_match('/^[a-f0-9]{64}$/D', $asset['sha256']) !== 1) {
                throw new \RuntimeException('The packaged worker manifest contains invalid integrity metadata.');
            }
            $target = $asset['target'];
            if (!in_array($target, $supportedTargets, true)
                || isset($targets[$target]) || $asset['filename'] !== self::filenameForTarget($target)) {
                throw new \RuntimeException('The packaged worker manifest contains an invalid target or filename.');
            }
            $targets[$target] = true;
        }
        if (array_diff($supportedTargets, array_keys($targets)) !== []) {
            throw new \RuntimeException('The packaged worker manifest is missing a supported platform target.');
        }
    }

    private static function filenameForTarget(string $target): string
    {
        return 'yampdf-worker-' . $target . (self::startsWith($target, 'windows-') ? '.exe' : '');
    }

    private static function startsWith(string $value, string $prefix): bool
    {
        return $prefix === '' || substr($value, 0, strlen($prefix)) === $prefix;
    }

    private static function detectLinuxLibc(string $architecture): ?string
    {
        $machine = $architecture === 'x64' ? 'x86_64' : 'aarch64';
        foreach ([
            '/lib/ld-musl-' . $machine . '.so.1', '/lib64/ld-musl-' . $machine . '.so.1',
            '/lib/' . $machine . '-linux-gnu/ld-musl-' . $machine . '.so.1',
        ] as $path) if (is_file($path)) return 'musl';
        foreach ([
            $architecture === 'x64' ? '/lib/ld-linux-x86-64.so.2' : '/lib/ld-linux-aarch64.so.1',
            $architecture === 'x64' ? '/lib64/ld-linux-x86-64.so.2' : '/lib64/ld-linux-aarch64.so.1',
            '/lib/' . $machine . '-linux-gnu/' . ($architecture === 'x64' ? 'ld-linux-x86-64.so.2' : 'ld-linux-aarch64.so.1'),
        ] as $path) if (is_file($path)) return 'glibc';
        return null;
    }

    private static function cacheDirectory(): string
    {
        $override = getenv('YAMPDF_WORKER_CACHE');
        if ($override !== false && trim($override) !== '') return $override;
        if (PHP_OS_FAMILY === 'Windows') {
            $base = getenv('LOCALAPPDATA') ?: getenv('USERPROFILE');
            if ($base === false || $base === '') throw new \RuntimeException('Cannot determine the user cache directory. Set YAMPDF_WORKER_CACHE.');
            return $base . DIRECTORY_SEPARATOR . 'YamPdf' . DIRECTORY_SEPARATOR . 'workers';
        }
        $home = getenv('HOME');
        if ($home === false || $home === '') throw new \RuntimeException('Cannot determine the user cache directory. Set YAMPDF_WORKER_CACHE.');
        $xdg = getenv('XDG_CACHE_HOME');
        $base = $xdg !== false && $xdg !== '' ? $xdg : $home . DIRECTORY_SEPARATOR . '.cache';
        return $base . DIRECTORY_SEPARATOR . 'yampdf' . DIRECTORY_SEPARATOR . 'workers';
    }

    private static function offlineRequested(): bool
    {
        $value = strtolower(trim((string)(getenv('YAMPDF_OFFLINE') ?: '')));
        return in_array($value, ['1', 'true', 'yes'], true);
    }

    private static function absolutePath(string $path): string
    {
        if ($path === '') throw new \RuntimeException('The worker cache path is empty.');
        if (self::startsWith($path, DIRECTORY_SEPARATOR) || preg_match('/^[A-Za-z]:[\\\\\/]/', $path) === 1) return $path;
        $cwd = getcwd();
        if ($cwd === false) throw new \RuntimeException('Cannot resolve the worker cache path.');
        return $cwd . DIRECTORY_SEPARATOR . $path;
    }

    private static function ensureDirectory(string $path, bool $private): void
    {
        self::assertNoSymlinkComponents($path);
        if (is_link($path)) throw new \RuntimeException('A worker cache directory is a symbolic link; remove it and retry.');
        if (!file_exists($path) && !@mkdir($path, 0700, true) && !is_dir($path)) {
            throw new \RuntimeException('Cannot create a worker cache directory.');
        }
        if (!is_dir($path) || is_link($path)) throw new \RuntimeException('A worker cache path is not a regular directory.');
        if ($private && PHP_OS_FAMILY !== 'Windows') {
            $mode = fileperms($path);
            if ($mode === false || (($mode & 0077) !== 0) && (!@chmod($path, 0700) || ((fileperms($path) & 0077) !== 0))) {
                throw new \RuntimeException('A worker cache directory is not private; correct its permissions and retry.');
            }
        }
    }

    /** @param array<string,mixed> $asset */
    private static function isVerifiedWorker(string $path, array $asset): bool
    {
        if (is_link($path)) return false;
        $stat = @lstat($path);
        if ($stat === false || (($stat['mode'] & 0170000) !== 0100000) || $stat['size'] !== $asset['bytes']) return false;
        if (PHP_OS_FAMILY !== 'Windows' && (($stat['mode'] & 0111) === 0)) return false;
        $digest = @hash_file('sha256', $path);
        if (!is_string($digest) || !hash_equals($asset['sha256'], $digest)) return false;
        return true;
    }

    private static function remainingSeconds($deadline): float
    {
        $remaining = ($deadline - hrtime(true)) / 1_000_000_000;
        if ($remaining <= 0) throw new \RuntimeException('The worker download exceeded its deadline.');
        return $remaining;
    }

    private static function assertNoSymlinkComponents(string $path): void
    {
        $normalized = str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $path);
        if (PHP_OS_FAMILY === 'Windows') {
            $drive = $normalized[0] ?? '';
            if (isset($normalized[2]) && $normalized[1] === ':' && $normalized[2] === DIRECTORY_SEPARATOR
                && (($drive >= 'A' && $drive <= 'Z') || ($drive >= 'a' && $drive <= 'z'))) {
                $current = substr($normalized, 0, 3);
                $parts = explode(DIRECTORY_SEPARATOR, substr($normalized, 3));
            } elseif (self::startsWith($normalized, DIRECTORY_SEPARATOR . DIRECTORY_SEPARATOR)) {
                $parts = explode(DIRECTORY_SEPARATOR, ltrim($normalized, DIRECTORY_SEPARATOR));
                if (count($parts) < 2) throw new \RuntimeException('The worker cache UNC path is incomplete.');
                $current = DIRECTORY_SEPARATOR . DIRECTORY_SEPARATOR . array_shift($parts) . DIRECTORY_SEPARATOR . array_shift($parts);
            } else {
                throw new \RuntimeException('The worker cache path must be absolute.');
            }
        } else {
            if (!self::startsWith($normalized, DIRECTORY_SEPARATOR)) throw new \RuntimeException('The worker cache path must be absolute.');
            $current = DIRECTORY_SEPARATOR;
            $parts = explode(DIRECTORY_SEPARATOR, ltrim($normalized, DIRECTORY_SEPARATOR));
        }
        foreach ($parts as $part) {
            if ($part === '' || $part === '.') continue;
            $current = rtrim($current, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . $part;
            if (is_link($current)) throw new \RuntimeException('A worker cache path component is a symbolic link; choose a direct directory path.');
        }
    }

    /** @param resource $stream */
    private static function setStreamTimeout($stream, float $seconds): void
    {
        $whole = (int)floor($seconds);
        $microseconds = max(1, (int)ceil(($seconds - $whole) * 1_000_000));
        if ($microseconds >= 1_000_000) { $whole++; $microseconds = 0; }
        if ($whole < 0 || !stream_set_timeout($stream, $whole, $microseconds)) {
            throw new \RuntimeException('Cannot apply the worker download deadline to its HTTPS stream.');
        }
    }

    /** @param array<string,mixed> $manifest @param array<string,mixed> $asset */
    private static function download(array $manifest, array $asset, string $destination, $deadline): void
    {
        if (!in_array('https', stream_get_wrappers(), true)) throw new \RuntimeException('HTTPS streams are unavailable in this PHP runtime; install PHP with HTTPS support or set YAMPDF_WORKER.');
        $url = 'https://github.com/CartagoGit/yampdf/releases/download/' . rawurlencode($manifest['releaseTag']) . '/' . rawurlencode($asset['filename']);
        $redirects = 0;
        while (true) {
            $remaining = self::remainingSeconds($deadline);
            $context = stream_context_create([
                'http' => [
                    'method' => 'GET', 'follow_location' => 0, 'max_redirects' => 0,
                    'ignore_errors' => true, 'timeout' => $remaining,
                    'header' => "Accept: application/octet-stream\r\nAccept-Encoding: identity\r\n",
                ],
                'ssl' => ['verify_peer' => true, 'verify_peer_name' => true],
            ]);
            $stream = @fopen($url, 'rb', false, $context);
            if (hrtime(true) >= $deadline) { if (is_resource($stream)) fclose($stream); throw new \RuntimeException('The worker download exceeded its deadline.'); }
            /** @var list<string> $responseHeaders */
            $responseHeaders = $http_response_header ?? [];
            $status = self::responseStatus($responseHeaders);
            if ($stream === false) throw new \RuntimeException('The certified worker asset could not be fetched over verified HTTPS.');
            if (in_array($status, [301, 302, 303, 307, 308], true)) {
                fclose($stream);
                if (++$redirects > self::MAXIMUM_REDIRECTS) throw new \RuntimeException('The worker asset exceeded the redirect limit.');
                $location = self::headerValue($responseHeaders, 'location');
                if ($location === null) throw new \RuntimeException('The worker asset redirect omitted its location.');
                $url = self::validateRedirect($location, $url);
                continue;
            }
            if ($status !== 200) { fclose($stream); throw new \RuntimeException('The worker asset server returned HTTP ' . $status . '.'); }
            self::setStreamTimeout($stream, self::remainingSeconds($deadline));
            $contentLength = self::headerValue($responseHeaders, 'content-length');
            if ($contentLength !== null && (preg_match('/^[0-9]+$/D', $contentLength) !== 1 || (int)$contentLength !== $asset['bytes'])) {
                fclose($stream); throw new \RuntimeException('The worker asset size header does not match the packaged manifest.');
            }
            self::writeResponse($stream, $asset, $destination, $deadline);
            return;
        }
    }

    /** @param list<string> $headers */
    private static function responseStatus(array $headers): int
    {
        $status = 0;
        foreach ($headers as $header) {
            if (preg_match('/^HTTP\/\S+\s+([0-9]{3})\b/i', $header, $match) === 1) $status = (int)$match[1];
        }
        return $status;
    }

    /** @param list<string> $headers */
    private static function headerValue(array $headers, string $name): ?string
    {
        $value = null;
        foreach ($headers as $header) {
            if (stripos($header, $name . ':') === 0) $value = trim(substr($header, strlen($name) + 1));
        }
        return $value;
    }

    private static function validateRedirect(string $location, string $current): string
    {
        $next = parse_url($location);
        if (!is_array($next) || !isset($next['scheme'], $next['host']) || strtolower($next['scheme']) !== 'https'
            || isset($next['user']) || isset($next['pass']) || isset($next['port']) || isset($next['fragment'])) {
            throw new \RuntimeException('The worker asset redirect target is not an approved HTTPS URL.');
        }
        $host = strtolower($next['host']);
        $initialPath = '/CartagoGit/yampdf/releases/download/';
        $currentParts = parse_url($current);
        if (!is_array($currentParts) || !isset($currentParts['host'], $currentParts['path'])) throw new \RuntimeException('The worker asset URL is invalid.');
        $githubPath = $host === self::RELEASE_HOST && self::startsWith($next['path'] ?? '', $initialPath)
            && ($next['path'] ?? '') === $currentParts['path'];
        if (!$githubPath && !in_array($host, self::ASSET_HOSTS, true)) {
            throw new \RuntimeException('The worker asset redirect host is not approved.');
        }
        if (!isset($next['path']) || $next['path'] === '') throw new \RuntimeException('The worker asset redirect path is empty.');
        if (strtolower($currentParts['host']) !== self::RELEASE_HOST && !in_array(strtolower($currentParts['host']), self::ASSET_HOSTS, true)) {
            throw new \RuntimeException('The worker asset redirect chain left approved hosts.');
        }
        return $location;
    }

    /** @param resource $stream @param array<string,mixed> $asset */
    private static function writeResponse($stream, array $asset, string $destination, $deadline): void
    {
        $temporary = $destination . '.tmp-' . bin2hex(random_bytes(12));
        $output = @fopen($temporary, 'xb');
        if (!is_resource($output)) { fclose($stream); throw new \RuntimeException('Cannot create a private temporary worker file.'); }
        @chmod($temporary, 0600);
        $hash = hash_init('sha256');
        $bytes = 0;
        try {
            while (!feof($stream)) {
                if (hrtime(true) >= $deadline) throw new \RuntimeException('The worker download exceeded its deadline.');
                $chunk = fread($stream, 65536);
                if ($chunk === false) throw new \RuntimeException('The worker download stream failed.');
                if ($chunk === '') {
                    $meta = stream_get_meta_data($stream);
                    if (($meta['timed_out'] ?? false) === true) throw new \RuntimeException('The worker download timed out.');
                    continue;
                }
                $bytes += strlen($chunk);
                if ($bytes > $asset['bytes'] || $bytes > self::MAXIMUM_WORKER_BYTES) throw new \RuntimeException('The worker download exceeded its manifest size.');
                hash_update($hash, $chunk);
                $offset = 0;
                while ($offset < strlen($chunk)) {
                    $written = fwrite($output, substr($chunk, $offset));
                    if ($written === false || $written === 0) throw new \RuntimeException('Cannot write the temporary worker file.');
                    $offset += $written;
                }
            }
            if ($bytes !== $asset['bytes'] || !hash_equals($asset['sha256'], hash_final($hash))) throw new \RuntimeException('The downloaded worker did not match its packaged size and SHA-256.');
            if (!fflush($output)) throw new \RuntimeException('Cannot flush the verified worker file.');
            if (function_exists('fsync')) @fsync($output);
            fclose($output); $output = null;
            fclose($stream); $stream = null;
            if (PHP_OS_FAMILY !== 'Windows' && !chmod($temporary, 0700)) throw new \RuntimeException('Cannot mark the verified worker executable.');
            if (!@rename($temporary, $destination)) throw new \RuntimeException('Cannot atomically activate the verified worker.');
        } finally {
            if (is_resource($output)) fclose($output);
            if (is_resource($stream)) fclose($stream);
            if (file_exists($temporary)) @unlink($temporary);
        }
    }
}
