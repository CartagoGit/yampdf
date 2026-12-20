<?php
declare(strict_types=1);

namespace YamPdf;

require_once __DIR__ . '/WorkerEnvironmentConstant.php';
require_once __DIR__ . '/WorkerProvisionService.php';

/**
 * Worker transport client — safe proc_open, framed protocol.
 * Loading this file starts NOTHING: no engine, no downloads, no daemon.
 * Host callbacks (repeat data+template) run in THIS runtime and expand to
 * renderBatch before crossing the transport. No shell command construction:
 * proc_open receives an argv array.
 */
final class Client
{
    /** The cap on a frame header: JSON metadata, never a document. */
    private const HEADER_CAP = 65536;
    // The program execution extension can run without the signal constants from pcntl.
    private const FORCE_TERMINATE_SIGNAL = 9;

    private string $root;
    private string $packageRoot;
    private string $workingDirectory;
    private bool $developmentCheckout = false;
    private ?string $worker = null;

    /**
     * Whether the worker was started in its OWN session (and so leads its
     * own process group). Only then may the group be killed: the group of
     * a worker that did not lead one is the CALLER's group, and killing
     * that would kill the caller.
     */
    private bool $workerOwnGroup = false;
    private ?string $enginePath;
    private float $timeout;

    public function __construct(?string $enginePath = null, float $timeout = 120.0)
    {
        $this->enginePath = $enginePath;
        $this->timeout = $timeout;
        $this->packageRoot = dirname(__DIR__);
        // Workspace layout: product/yampdf/bindings/php/src/Client.php -> product root.
        $candidateRoot = dirname(__DIR__, 3);
        $workspace = dirname($candidateRoot, 2);
        $repositoryLayout = basename($candidateRoot) === 'yampdf'
            && basename(dirname($candidateRoot)) === 'product'
            && is_file($workspace . '/releases/components.json');
        $this->developmentCheckout = $repositoryLayout
            && !self::isComposerVendorCheckout($workspace)
            && (file_exists($workspace . '/.git') || is_link($workspace . '/.git'));
        $this->root = $repositoryLayout ? $candidateRoot : $this->packageRoot;
        $this->workingDirectory = $this->developmentCheckout ? $workspace : (getcwd() ?: $this->packageRoot);
        // Prefer explicit and already-built workers. A source-installed Composer
        // package provisions its pinned worker only after those local paths miss.
        $explicit = getenv('YAMPDF_WORKER');
        if ($explicit !== false && $explicit !== '') {
            $worker = self::callerWorkerPath($explicit);
            if ($worker === false || !is_file($worker) || !is_executable($worker)) {
                throw new YamPdfException('ENGINE_UNAVAILABLE', 'worker',
                    'the configured YAMPDF_WORKER is not an executable regular file; correct it or unset the override');
            }
            $this->worker = $worker;
        } else {
            $suffix = PHP_OS_FAMILY === 'Windows' ? '.exe' : '';
            $compiled = $this->root . '/yampdf-worker' . $suffix;
            $packageWorker = $this->packageRoot . '/yampdf-worker' . $suffix;
            $native = $this->root . '/core/target/release/yampdf-worker' . $suffix;
            if (is_file($compiled) && is_executable($compiled)) { $this->worker = $compiled; }
            elseif (is_file($packageWorker) && is_executable($packageWorker)) { $this->worker = $packageWorker; }
            elseif (is_file($native) && is_executable($native)) { $this->worker = $native; }
            elseif ($this->developmentCheckout) {
                throw new YamPdfException('ENGINE_UNAVAILABLE', 'worker',
                    'native yampdf-worker not built: run `cargo build --release` in core/ (or bun tools/scripts/rust/build.script.ts), or set YAMPDF_WORKER');
            }
        }
    }

    private function workerForCall(): string
    {
        try {
            return $this->worker ??= WorkerProvisionService::resolve();
        } catch (\Throwable $error) {
            throw new YamPdfException('ENGINE_UNAVAILABLE', 'worker',
                'could not provision the certified worker: ' . substr($error->getMessage(), 0, 220));
        }
    }

    private static function isComposerVendorCheckout(string $workspace): bool
    {
        if (class_exists('Composer\\InstalledVersions')) {
            try {
                if (method_exists('Composer\\InstalledVersions', 'getRootPackage')) {
                    $rootPackage = \Composer\InstalledVersions::getRootPackage();
                    if (($rootPackage['name'] ?? null) === 'yampdf/yampdf') return false;
                }
                if (method_exists('Composer\\InstalledVersions', 'getInstallPath')) {
                    $installedPath = \Composer\InstalledVersions::getInstallPath('yampdf/yampdf');
                    $installedPath = is_string($installedPath) ? realpath($installedPath) : false;
                    $sourceWorkspace = realpath($workspace);
                    if ($installedPath !== false && $sourceWorkspace !== false) {
                        if (PHP_OS_FAMILY === 'Windows') {
                            return strtolower(rtrim(str_replace('\\', '/', $installedPath), '/'))
                                === strtolower(rtrim(str_replace('\\', '/', $sourceWorkspace), '/'));
                        }
                        return rtrim($installedPath, '/') === rtrim($sourceWorkspace, '/');
                    }
                }
            } catch (\Throwable $error) {
                // Composer may omit the package record for a root package or old runtime.
            }
        }
        // Composer 1 and manually included source archives have no InstalledVersions API.
        $vendorDirectory = dirname(dirname($workspace));
        return is_file($vendorDirectory . '/autoload.php')
            && (basename($vendorDirectory) === 'vendor' || is_file($vendorDirectory . '/composer/autoload_real.php'));
    }

    private static function callerWorkerPath(string $path): ?string
    {
        if (PHP_OS_FAMILY === 'Windows') {
            $windows = str_replace('\\', '/', $path);
            if (self::startsWith($windows, '//') || preg_match('~^[A-Za-z]:/~', $windows) === 1) {
                return $path;
            }
            if ($windows[0] === '/' || preg_match('~^[A-Za-z]:~', $windows) === 1) {
                // Device-relative paths depend on the caller's Windows drive state.
                return realpath($path);
            }
        } elseif ($path[0] === '/') {
            return $path;
        }

        $cwd = getcwd();
        return $cwd === false ? null : $cwd . DIRECTORY_SEPARATOR . $path;
    }

    /**
     * Kill the worker AND every process it spawned.
     *
     * proc_terminate() signals the child's PID only: a worker that
     * started the engine (or any other child) leaves it alive when the
     * worker dies, and the orphan is nobody's child any more — so nothing
     * reaps it and nothing reports it.
     *
     * The worker was started in its own session, so the whole group is
     * killed with one signal. The group is killed ONLY when the worker
     * really leads it: the group of a worker that did not lead one is the
     * CALLER's group, and killing that would kill the caller.
     */
    private function killWorker($proc): void
    {
        if ($this->workerOwnGroup && function_exists('posix_kill')) {
            $status = @proc_get_status($proc);
            $pid = is_array($status) ? (int)($status['pid'] ?? 0) : 0;
            if ($pid > 0) {
                // The negative PID is the GROUP: the worker and every
                // process it started.
                @posix_kill(-$pid, self::FORCE_TERMINATE_SIGNAL);
            }
        }
        @proc_terminate($proc, self::FORCE_TERMINATE_SIGNAL);
    }

    /** The system launcher that starts a session for the worker and its children. */
    private static function setsidPath(): ?string
    {
        foreach (['/usr/bin/setsid', '/bin/setsid'] as $path) {
            if (is_executable($path)) {
                return $path;
            }
        }
        return null;
    }

    /** @param list<array<string,mixed>> $jobs @return array<string,string> */
    private function workerEnvironment(array $jobs, ?string $workingDirectory): array
    {
        $keys = WorkerEnvironmentConstant::WORKER_KEYS;
        if ($this->developmentCheckout) {
            $keys = array_merge($keys, WorkerEnvironmentConstant::DEVELOPMENT_KEYS);
        }
        foreach ($jobs as $job) {
            if (($job['operation'] ?? null) === WorkerEnvironmentConstant::SIGNING_OPERATION) {
                $keys[] = WorkerEnvironmentConstant::SIGNING_KEY;
                break;
            }
        }

        $env = [];
        foreach ($keys as $key) {
            $value = getenv($key, true);
            if ($value !== false) {
                $env[$key] = $value;
            }
        }
        if ($this->developmentCheckout && $workingDirectory !== null && !array_key_exists('YAMPDF_HOME', $env)) {
            $env['YAMPDF_HOME'] = $this->workingDirectory;
        }
        if ($this->enginePath !== null) {
            $env['YAMPDF_CHROME'] = $this->enginePath;
        }
        return $env;
    }

    private static function startsWith(string $value, string $prefix): bool
    {
        return $prefix === '' || substr($value, 0, strlen($prefix)) === $prefix;
    }

    private static function contains(string $value, string $needle): bool
    {
        return $needle === '' || strpos($value, $needle) !== false;
    }

    /** @param list<array<string,mixed>> $jobs @return list<mixed> */
    public function call(array $jobs, ?int $expected = null, ?string $workingDirectory = null): array
    {
        $input = implode("\n", array_map(
            static fn (array $j): string => json_encode($j, JSON_THROW_ON_ERROR),
            $jobs,
        ));
        $env = $this->workerEnvironment($jobs, $workingDirectory);
        // The worker leads its OWN session when setsid is available, so
        // the whole tree it spawns can be killed at the deadline. The
        // command stays an argv array: no shell, no string to escape.
        $worker = $this->workerForCall();
        $cmd = [$worker]; // native binary only — argv array, never a shell string
        $setsid = self::setsidPath();
        $this->workerOwnGroup = $setsid !== null;
        if ($setsid !== null) {
            $cmd = [$setsid, $worker];
        }
        $proc = proc_open(
            $cmd,
            [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $pipes,
            $workingDirectory ?? $this->workingDirectory,
            $env,
        );
        if (!is_resource($proc)) {
            // A worker that could not be STARTED is an UNAVAILABLE engine:
            // the core's own rule maps a spawn failure and "No such file"
            // to ENGINE_UNAVAILABLE, and TypeScript and Python now answer
            // that way for this very failure. The distinction every
            // binding shares is the one that matters to a caller: a
            // failure BEFORE the worker ran is an unavailable engine, a
            // failure AFTER it ran is a broken transport.
            throw new YamPdfException('ENGINE_UNAVAILABLE', 'worker', 'cannot start native worker');
        }
        // The timeout is REAL: it covers the WHOLE call — the write of the
        // job AND the wait for the answer. A write to a pipe blocks until
        // the reader drains it, and the pipe holds 64 KB, so a job bigger
        // than that blocks the caller until the worker reads it. A worker
        // that never reads its stdin would block the caller FOREVER if the
        // deadline did not exist yet, so the deadline is armed BEFORE the
        // write and the write itself waits with it.
        $deadline = hrtime(true) + $this->timeout * 1_000_000_000;
        stream_set_blocking($pipes[0], false);
        $written = 0;
        $length = strlen($input);
        while ($written < $length) {
            $piece = substr($input, $written, 65536);
            $count = @fwrite($pipes[0], $piece);
            if ($count === false) {
                break; // the worker closed its input: it answered or died
            }
            $written += $count;
            if ($written >= $length) {
                break;
            }
            if (hrtime(true) >= $deadline) {
                // The worker AND the tree it spawned are killed: see
                // killWorker().
                $this->killWorker($proc);
                @fclose($pipes[0]);
                @fclose($pipes[1]);
                @fclose($pipes[2]);
                @proc_close($proc);
                throw new YamPdfException('RENDER_TIMEOUT', 'worker',
                    'the worker did not read the job within ' . $this->timeout . 's and was killed');
            }
            // The pipe is full: wait for it to drain, but never past the
            // deadline.
            $writable = [$pipes[0]];
            $readable = null;
            $errored = null;
            @stream_select($readable, $writable, $errored, 0, 20000);
        }
        @fclose($pipes[0]);
        stream_set_blocking($pipes[1], false);
        stream_set_blocking($pipes[2], false);
        $stdout = '';
        $stderr = '';
        $timedOut = false;
        $exitCode = null;
        while (true) {
            $out = stream_get_contents($pipes[1]);
            $err = stream_get_contents($pipes[2]);
            if ($out !== false && $out !== '') { $stdout .= $out; }
            if ($err !== false && $err !== '') { $stderr .= $err; }
            // The worker closed its output: it is done. proc_get_status
            // REAPS the exit code, so it is read here and never again.
            $status = proc_get_status($proc);
            if ($status['running'] === false) {
                $exitCode = $status['exitcode'];
                $rest = stream_get_contents($pipes[1]);
                $errRest = stream_get_contents($pipes[2]);
                if ($rest !== false && $rest !== '') { $stdout .= $rest; }
                if ($errRest !== false && $errRest !== '') { $stderr .= $errRest; }
                break;
            }
            if (hrtime(true) >= $deadline) {
                $timedOut = true;
                // The worker AND the tree it spawned are killed: see
                // killWorker().
                $this->killWorker($proc);
                break;
            }
            usleep(2000);
        }
        fclose($pipes[1]);
        fclose($pipes[2]);
        if ($exitCode === null) {
            // The process was killed (or reaped by the wait below): the exit
            // code is not the answer, the timeout is.
            @proc_close($proc);
        } else {
            @proc_close($proc);
        }
        if ($timedOut) {
            throw new YamPdfException('RENDER_TIMEOUT', 'worker',
                'the worker did not answer within ' . $this->timeout . 's and was killed');
        }
        if ($exitCode !== 0) {
            // POSIX proc_open and setsid can start a launcher whose exec then
            // fails. The launcher diagnostic distinguishes it from a worker
            // that actually ran and returned the same exit status.
            $launchFailed = $stdout === '' && ($exitCode === 126 || $exitCode === 127)
                && ($this->workerOwnGroup
                    ? self::startsWith($stderr, 'setsid: ') && self::contains($stderr, $worker)
                    : self::contains($stderr, 'proc_open(): Exec failed:'));
            if ($launchFailed) {
                throw new YamPdfException('ENGINE_UNAVAILABLE', 'worker',
                    'native worker binary could not be started: ' . substr($stderr, 0, 300));
            }
            throw new YamPdfException('IO_ERROR', 'worker',
                "worker exit {$exitCode}: " . substr($stderr, 0, 300));
        }
        return $this->parseFrames($stdout, $expected ?? count($jobs));
    }

    /** @return list<mixed> */
    /**
     * Parse the worker's framed answer.
     *
     * Public so the corruption cases can be proven against the very bytes a
     * hostile or broken transport would send.
     */
    public function parseFrames(string $buf, int $expected): array
    {
        $results = [];
        $pos = 0;
        $len = strlen($buf);
        while ($pos < $len) {
            if ($len - $pos < 4) {
                throw new YamPdfException('IO_ERROR', 'worker', 'truncated frame header');
            }
            $hlen = unpack('N', substr($buf, $pos, 4))[1];
            // The header is JSON METADATA: a header that announces more than
            // the cap allows is a lie, and it is refused before anything is
            // allocated for it.
            if ($hlen > self::HEADER_CAP) {
                throw new YamPdfException('IO_ERROR', 'worker',
                    'frame header too large: ' . $hlen . ' bytes announced '
                    . '(the cap is ' . self::HEADER_CAP . ')');
            }
            // The header must be WHOLE: a header that announces more bytes
            // than arrived is a truncated frame, not a shorter one.
            if ($len - $pos - 4 < $hlen) {
                throw new YamPdfException('IO_ERROR', 'worker',
                    'truncated frame header: ' . $hlen . ' bytes announced, '
                    . max(0, $len - $pos - 4) . ' available');
            }
            // The header must be JSON: a raw parse error is the LANGUAGE's
            // exception, and the contract promises the binding's own stable
            // diagnostic.
            try {
                $header = json_decode(substr($buf, $pos + 4, $hlen), true, 512, JSON_THROW_ON_ERROR);
            } catch (\JsonException $error) {
                throw new YamPdfException('IO_ERROR', 'worker', 'frame header is not JSON');
            }
            if (!is_array($header)) {
                throw new YamPdfException('IO_ERROR', 'worker', 'frame header is not an object');
            }
            if (($header['ok'] ?? null) === false) {
                // An error frame must CARRY its diagnostic: a frame that
                // says "not ok" and names no code is still a broken frame.
                $code = $header['code'] ?? null;
                $operation = $header['operation'] ?? null;
                $message = $header['message'] ?? null;
                if (!is_string($code) || !is_string($operation) || !is_string($message)) {
                    throw new YamPdfException('IO_ERROR', 'worker',
                        'the error frame carries no diagnostic');
                }
                throw new YamPdfException($code, $operation, $message);
            }
            if (($header['ok'] ?? null) !== true) {
                throw new YamPdfException('IO_ERROR', 'worker', 'the frame header has no ok flag');
            }
            // The kind is WHITELISTED: an unknown kind is not a document and
            // not an answer, and parsing it as JSON would throw the
            // language's own exception.
            $kind = $header['kind'] ?? null;
            if ($kind !== 'pdf' && $kind !== 'json') {
                throw new YamPdfException('IO_ERROR', 'worker',
                    'unknown frame kind: ' . var_export($kind, true));
            }
            // The payloadLength is a NON-NEGATIVE INTEGER: a string makes the
            // slice arithmetic throw, a fraction truncates it and a negative
            // one produces an empty payload where a document was announced.
            // A MISSING length is refused too: a frame that says "ok" and
            // names no length is a frame that lies about carrying a
            // document, and reading it as an empty payload hands the caller
            // a document with no pages.
            if (!array_key_exists('payloadLength', $header)) {
                throw new YamPdfException('IO_ERROR', 'worker',
                    'the frame header announces no payload length');
            }
            $plen = $header['payloadLength'];
            if (!is_int($plen) || $plen < 0) {
                throw new YamPdfException('IO_ERROR', 'worker',
                    'the frame header announces an invalid payload length: '
                    . var_export($header['payloadLength'] ?? null, true));
            }
            // The payload must be EXACTLY as long as it announces: a shorter
            // one is a truncated document, and returning those bytes would
            // hand the caller half a PDF as if it were whole.
            $available = $len - $pos - 4 - $hlen;
            if ($available < $plen) {
                throw new YamPdfException('IO_ERROR', 'worker',
                    'truncated frame payload: ' . $plen . ' bytes announced, '
                    . max(0, $available) . ' available');
            }
            $payload = substr($buf, $pos + 4 + $hlen, $plen);
            if ($kind === 'pdf') {
                $results[] = $payload;
            } else {
                // A JSON answer is JSON: a payload that is not JSON is a
                // broken frame, answered with the stable code.
                try {
                    $results[] = json_decode($payload, true, 512, JSON_THROW_ON_ERROR);
                } catch (\JsonException $error) {
                    throw new YamPdfException('IO_ERROR', 'worker', 'the frame payload is not JSON');
                }
            }
            $pos += 4 + $hlen + $plen;
        }
        // The count is EXACT: extra frames are as much a lie as missing ones.
        if (count($results) !== $expected) {
            throw new YamPdfException('IO_ERROR', 'worker',
                'expected ' . $expected . ' results, got ' . count($results));
        }
        return $results;
    }
}

final class YamPdfException extends \RuntimeException
{
    /** Stable contract code (e.g. ENGINE_UNAVAILABLE). */
    public string $errorCode;
    /** Operation that failed (e.g. render, worker). */
    public string $operation;

    public function __construct(string $errorCode, string $operation, string $message)
    {
        $this->errorCode = $errorCode;
        $this->operation = $operation;
        parent::__construct("[{$errorCode}] {$operation}: {$message}");
    }
}
