<?php
declare(strict_types=1);

namespace YamPdf;

/**
 * Worker transport client — safe proc_open, framed protocol.
 * Loading this file starts NOTHING: no engine, no downloads, no daemon.
 * Host callbacks (repeat data+template) run in THIS runtime and expand to
 * renderBatch before crossing the transport. No shell command construction:
 * proc_open receives an argv array.
 */
final class Client
{
    private string $root;
    private string $worker;

    public function __construct(
        private ?string $enginePath = null,
        private float $timeout = 120.0,
    ) {
        // Workspace layout: bindings/php/src/Client.php -> repo root.
        $this->root = dirname(__DIR__, 3);
        $this->worker = $this->root . '/core/worker/worker.service.ts';
        // Packaged layout (S6 slim TAR): compiled worker at the package root.
        $compiled = $this->root . '/yampdf-worker';
        if (is_file($compiled)) { $this->worker = $compiled; $this->compiled = true; }
        // S11: native Rust worker (repo build) — same protocol, no bun needed.
        $native = $this->root . '/rust-core/target/release/yampdf-worker';
        $explicit = getenv('YAMPDF_WORKER');
        if ($explicit !== false && is_file($explicit)) { $this->worker = $explicit; $this->compiled = true; }
        elseif (!$this->compiled && is_file($native)) { $this->worker = $native; $this->compiled = true; }
    }

    private bool $compiled = false;

    /** @param list<array<string,mixed>> $jobs @return list<mixed> */
    public function call(array $jobs, ?int $expected = null): array
    {
        $input = implode("\n", array_map(
            static fn (array $j): string => json_encode($j, JSON_THROW_ON_ERROR),
            $jobs,
        ));
        $env = null;
        if ($this->enginePath !== null) {
            $env = array_merge(getenv(), ['YAMPDF_CHROME' => $this->enginePath]);
        }
        $cmd = $this->compiled ? [$this->worker] : ['bun', $this->worker]; // argv array — never a shell string
        $proc = proc_open(
            $cmd,
            [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $pipes,
            $this->root,
            $env,
        );
        if (!is_resource($proc)) {
            throw new YamPdfException('IO_ERROR', 'worker', 'cannot start bun worker');
        }
        fwrite($pipes[0], $input);
        fclose($pipes[0]);
        $stdout = stream_get_contents($pipes[1]);
        $stderr = stream_get_contents($pipes[2]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        $code = proc_close($proc);
        if ($code !== 0) {
            throw new YamPdfException('IO_ERROR', 'worker',
                "worker exit {$code}: " . substr($stderr, 0, 300));
        }
        return $this->parseFrames($stdout, $expected ?? count($jobs));
    }

    /** @return list<mixed> */
    private function parseFrames(string $buf, int $expected): array
    {
        $results = [];
        $pos = 0;
        $len = strlen($buf);
        while ($pos < $len) {
            if ($len - $pos < 4) {
                throw new YamPdfException('IO_ERROR', 'worker', 'truncated frame header');
            }
            $hlen = unpack('N', substr($buf, $pos, 4))[1];
            $header = json_decode(substr($buf, $pos + 4, $hlen), true, 512, JSON_THROW_ON_ERROR);
            if (!$header['ok']) {
                throw new YamPdfException($header['code'], $header['operation'], $header['message']);
            }
            $plen = $header['payloadLength'] ?? 0;
            $payload = substr($buf, $pos + 4 + $hlen, $plen);
            $results[] = $header['kind'] === 'pdf' ? $payload : json_decode($payload, true);
            $pos += 4 + $hlen + $plen;
        }
        if (count($results) < $expected) {
            throw new YamPdfException('IO_ERROR', 'worker',
                'expected ' . $expected . ' results, got ' . count($results));
        }
        return $results;
    }
}

final class YamPdfException extends \RuntimeException
{
    public function __construct(
        public readonly string $errorCode,
        public readonly string $operation,
        string $message,
    ) {
        parent::__construct("[{$errorCode}] {$operation}: {$message}");
    }
}