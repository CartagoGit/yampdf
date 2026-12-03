<?php
declare(strict_types=1);

namespace YamPdf;

require_once __DIR__ . '/Client.php';

/**
 * Functional API (PROVISIONAL v0, pre-alpha). Nothing runs on include.
 * Host callbacks stay in PHP; the worker only sees resolved render jobs.
 */

function render(array $job, ?Client $client = null): string
{
    $c = $client ?? new Client();
    return $c->call([array_merge($job, ['contractVersion' => 0, 'operation' => 'render'])])[0];
}

/** @param list<array<string,mixed>> $documents */
function renderBatch(array $documents, ?Client $client = null): string
{
    $c = $client ?? new Client();
    $docs = array_map(
        static fn (array $d): array => array_merge($d, ['contractVersion' => 0, 'operation' => 'render']),
        $documents,
    );
    return $c->call([['contractVersion' => 0, 'operation' => 'renderBatch', 'documents' => $docs]])[0];
}

/**
 * count + identical source, OR data + HOST callback (runs here).
 * @param array{count?:int,source?:array,data?:list<mixed>,template?:callable} $spec
 */
function repeat(array $spec, ?Client $client = null): string
{
    $c = $client ?? new Client();
    $hasCount = isset($spec['count']);
    $hasData = isset($spec['data']);
    if ($hasCount === $hasData) {
        throw new YamPdfException('INVALID_INPUT', 'repeat', 'exactly one of count / data+template');
    }
    if ($hasCount) {
        if (!isset($spec['source'])) {
            throw new YamPdfException('INVALID_INPUT', 'repeat', 'count requires an identical source');
        }
        return $c->call([array_merge($spec['source'], [
            'contractVersion' => 0, 'operation' => 'repeat', 'repeat' => ['count' => $spec['count']],
        ])])[0];
    }
    if (!isset($spec['template']) || !is_callable($spec['template'])) {
        throw new YamPdfException('INVALID_INPUT', 'repeat', 'data requires a template callback');
    }
    $docs = [];
    foreach ($spec['data'] as $i => $item) {
        try {
            $docs[] = ($spec['template'])($item, $i);
        } catch (\Throwable $e) {
            throw new YamPdfException('CANCELLED', 'repeat',
                "host callback failed at item {$i}: " . substr($e->getMessage(), 0, 200));
        }
    }
    return renderBatch($docs, $c);
}

/** @param list<string> $inputs */
function merge(array $inputs, ?Client $client = null): string
{
    $c = $client ?? new Client();
    return $c->call([['contractVersion' => 0, 'operation' => 'merge', 'inputs' => $inputs]])[0];
}

/** @param list<string> $ranges @return list<string> */
function split(string $pdfPath, array $ranges, ?Client $client = null): array
{
    $c = $client ?? new Client();
    return $c->call([['contractVersion' => 0, 'operation' => 'split',
        'inputs' => [$pdfPath], 'ranges' => $ranges]], count($ranges));
}

function inspect(string $pdfPath, ?Client $client = null): array
{
    $c = $client ?? new Client();
    return $c->call([['contractVersion' => 0, 'operation' => 'inspect', 'inputs' => [$pdfPath]]])[0];
}

/** @param list<string> $inputs */
function compose(array $inputs, string|array $sheet, ?string $margin = null, ?string $gap = null, ?Client $client = null): string
{
    $c = $client ?? new Client();
    $job = ['contractVersion' => 0, 'operation' => 'compose', 'inputs' => $inputs, 'sheet' => $sheet];
    if ($margin !== null) { $job['margin'] = $margin; }
    if ($gap !== null) { $job['gap'] = $gap; }
    return $c->call([$job])[0];
}

function save(string $pdf, string $path, bool $overwrite = false): string
{
    $target = realpath($path) ?: $path;
    if (file_exists($target) && !$overwrite) {
        throw new YamPdfException('IO_ERROR', 'save',
            "refusing to overwrite existing file (pass overwrite: true): {$target}");
    }
    $dir = dirname($target);
    if (!is_dir($dir)) {
        throw new YamPdfException('RESOURCE_MISSING', 'save', "directory does not exist: {$dir}");
    }
    $tmp = tempnam($dir, '.yampdf-save-');
    if ($tmp === false || file_put_contents($tmp, $pdf) === false) {
        throw new YamPdfException('IO_ERROR', 'save', 'write failed');
    }
    if (!rename($tmp, $target)) {
        @unlink($tmp);
        throw new YamPdfException('IO_ERROR', 'save', 'atomic rename failed');
    }
    return $target;
}