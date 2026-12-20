<?php
declare(strict_types=1);

namespace YamPdf;

// PHP 8 added these helpers; conditional namespace shims keep the SDK source
// runnable on PHP 7.4 without redefining the native functions on newer PHP.
if (!function_exists('str_contains')) {
    function str_contains(string $haystack, string $needle): bool
    {
        return $needle === '' || strpos($haystack, $needle) !== false;
    }
}
if (!function_exists('str_starts_with')) {
    function str_starts_with(string $haystack, string $needle): bool
    {
        return $needle === '' || substr($haystack, 0, strlen($needle)) === $needle;
    }
}

require_once __DIR__ . '/Client.php';
require_once __DIR__ . '/InlinePdfLimitsConstant.php';
require_once __DIR__ . '/VersionConstant.php';

/** Reject worker-only result selectors from the PDF-only convenience helpers. */
function _rejectPdfOnlyWorkerOptions(array $job): string
{
    $operation = $job['operation'] ?? null;
    if (!in_array($operation, InlinePdfLimitsConstant::RENDER_OPERATIONS, true)) {
        throw new YamPdfException('INVALID_INPUT', 'renderJob', 'neutral render job requires a supported operation');
    }
    if (($job['includeImageEvidence'] ?? null) === true) {
        throw new YamPdfException('INVALID_INPUT', $operation, 'PDF-only render helpers do not return image evidence');
    }
    if ($operation === 'repeat' && is_array($job['repeat'] ?? null)
        && (($job['repeat']['allowLargeOutput'] ?? null) === true)) {
        throw new YamPdfException('INVALID_INPUT', $operation, 'PDF-only repeat helpers do not return file receipts');
    }
    return $operation;
}

/** @return string */
function _pdfResult($result, string $operation): string
{
    if (!is_string($result)) {
        throw new YamPdfException('IO_ERROR', $operation, 'worker returned a non-PDF result');
    }
    return $result;
}

/**
 * Functional API (pre-alpha, contract v0). Nothing runs on include.
 * Host callbacks stay in PHP; the worker only sees resolved render jobs.
 */

/**
 * The absolute path of a target that does not exist yet.
 *
 * The worker runs in the PACKAGE root, not in the caller's directory: a
 * relative path handed to it would land in the wrong place. `realpath`
 * cannot be used here, because it answers false for a file that does not
 * exist — and the file not existing is the whole point of a save. The
 * DIRECTORY is what gets resolved, and the file name is appended to it.
 */
function absolutePath(string $path): string
{
    if ($path === '' || $path[0] === DIRECTORY_SEPARATOR) {
        return $path;
    }
    $dir = realpath(dirname($path));
    if ($dir !== false) {
        return $dir . DIRECTORY_SEPARATOR . basename($path);
    }
    $cwd = getcwd();
    return $cwd === false ? $path : $cwd . DIRECTORY_SEPARATOR . $path;
}

/**
 * @phpstan-type ImageOptimization array{mode:'none'|'lossless'|'lossy',qualityPercent?:int}
 * @param array<string,mixed> $job The optional imageOptimization field uses the ImageOptimization shape.
 */
function render(array $job, ?Client $client = null): string
{
    $c = $client ?? new Client();
    $neutral = array_merge($job, ['contractVersion' => 0, 'operation' => 'render']);
    _rejectPdfOnlyWorkerOptions($neutral);
    return _pdfResult($c->call([$neutral], null, '.')[0], 'render');
}

/** Send an already-formed neutral render job without adding or removing contract fields. */
function renderJob(array $job, ?Client $client = null): string
{
    $operation = _rejectPdfOnlyWorkerOptions($job);
    $c = $client ?? new Client();
    return _pdfResult($c->call([$job], null, '.')[0], $operation);
}

/** @param list<array<string,mixed>> $documents */
function renderBatch(array $documents, ?Client $client = null): string
{
    $c = $client ?? new Client();
    $docs = array_map(
        static fn (array $d): array => array_merge($d, ['contractVersion' => 0, 'operation' => 'render']),
        $documents,
    );
    $job = ['contractVersion' => 0, 'operation' => 'renderBatch', 'documents' => $docs];
    return _pdfResult($c->call([$job], null, '.')[0], 'renderBatch');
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
        $job = array_merge($spec['source'], [
            'contractVersion' => 0, 'operation' => 'repeat', 'repeat' => ['count' => $spec['count']],
        ]);
        _rejectPdfOnlyWorkerOptions($job);
        return _pdfResult($c->call([$job], null, '.')[0], 'repeat');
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
    return $c->call([['contractVersion' => 0, 'operation' => 'merge', 'inputs' => $inputs]], null, '.')[0];
}

/** Merge ordered regular PDF files into an atomic destination. @param list<string> $filePaths */
function mergeFiles(
    array $filePaths,
    string $outputPath,
    bool $overwrite = false,
    int $deadlineMs = InlinePdfLimitsConstant::FILE_MERGE_DEADLINE_MS,
    ?Client $client = null,
): string {
    if ($deadlineMs < 1 || $deadlineMs > InlinePdfLimitsConstant::FILE_MERGE_DEADLINE_MS) {
        throw new YamPdfException('INVALID_INPUT', 'mergeFiles', 'deadlineMs is outside the native file merge bounds');
    }
    $timeout = ($deadlineMs + InlinePdfLimitsConstant::FILE_MERGE_TRANSPORT_GRACE_MS) / 1000;
    $c = $client ?? new Client(null, $timeout);
    $result = $c->call([[
        'contractVersion' => 0,
        'operation' => 'mergeFiles',
        'filePaths' => array_values($filePaths),
        'outputPath' => $outputPath,
        'overwrite' => $overwrite,
        'deadlineMs' => $deadlineMs,
    ]], null, '.')[0];
    $path = is_array($result) ? ($result['path'] ?? null) : null;
    if (!is_string($path) || $path === '') {
        throw new YamPdfException('IO_ERROR', 'mergeFiles', 'worker returned no published path');
    }
    return $path;
}

/** Concatenate in-memory PDF strings in input order. @param list<string> $inputs */
function mergeBytes(array $inputs, ?Client $client = null): string
{
    if ($inputs === []) {
        throw new YamPdfException('INVALID_INPUT', 'merge', 'inputsBase64 must be a non-empty array');
    }
    $maxInputs = InlinePdfLimitsConstant::MAX_INPUTS;
    if (count($inputs) > $maxInputs) {
        throw new YamPdfException('INVALID_INPUT', 'merge', "inputsBase64[{$maxInputs}] exceeds the input limit");
    }
    $decodedBytes = 0;
    $ordered = array_values($inputs);
    foreach ($ordered as $index => $input) {
        $field = "inputsBase64[{$index}]";
        if (!is_string($input) || $input === '') {
            throw new YamPdfException('INVALID_INPUT', 'merge', "{$field} requires a non-empty binary string");
        }
        $size = strlen($input);
        $perInput = InlinePdfLimitsConstant::MAX_DECODED_PDF_BYTES;
        if ($size > $perInput) {
            throw new YamPdfException('INVALID_INPUT', 'merge', "{$field} exceeds decodedPdfBytes ({$perInput})");
        }
        $decodedBytes += $size;
        $aggregate = InlinePdfLimitsConstant::MAX_AGGREGATE_DECODED_BYTES;
        if ($decodedBytes > $aggregate) {
            throw new YamPdfException('INVALID_INPUT', 'merge', "{$field} exceeds aggregateDecodedBytes ({$aggregate})");
        }
    }
    $job = ['contractVersion' => 0, 'operation' => 'merge',
        'inputsBase64' => array_map('base64_encode', $ordered)];
    $c = $client ?? new Client();
    return $c->call([$job])[0];
}

/** @param list<string> $ranges @return list<string> */
function split(string $pdfPath, array $ranges, ?Client $client = null): array
{
    $c = $client ?? new Client();
    return $c->call([['contractVersion' => 0, 'operation' => 'split',
        'inputs' => [$pdfPath], 'ranges' => $ranges]], count($ranges), '.');
}

/**
 * Select, reorder and rotate pages from local PDF files into one PDF.
 * @param list<string> $inputs
 * @param list<array{sourceIndex:int,from:int,to?:int,parity?:'all'|'odd'|'even',reverse?:bool,rotation?:0|90|180|270}> $selections
 */
function arrangePages(array $inputs, array $selections, bool $discardTaggedStructure = false,
    ?Client $client = null, ?string $selectionOrder = null): string
{
    $c = $client ?? new Client();
    $job = [
        'contractVersion' => 0,
        'operation' => 'arrangePages',
        'inputs' => array_values($inputs),
        'selections' => array_values($selections),
        'discardTaggedStructure' => $discardTaggedStructure,
    ];
    if ($selectionOrder !== null) {
        $job['selectionOrder'] = $selectionOrder;
    }
    return $c->call([$job], null, '.')[0];
}

function inspect(string $pdfPath, ?Client $client = null, bool $includeCatalog = false): array
{
    $c = $client ?? new Client();
    $job = ['contractVersion' => 0, 'operation' => 'inspect', 'inputs' => [$pdfPath]];
    if ($includeCatalog) $job['includeCatalog'] = true;
    $result = $c->call([$job], null, '.')[0];
    if ($includeCatalog && !is_array($result['catalog'] ?? null)) {
        throw new YamPdfException('UNSUPPORTED_CAPABILITY', 'inspect',
            'the selected YamPdf worker does not return a catalog inventory; update the worker or use ordinary inspection');
    }
    return $result;
}

/** @param list<string> $trustedRootsPem @return array{signatures:list<array{signedRevisionBytes:int,coversCurrentRevision:bool,cryptographicallyValid:bool,trustedChain:?bool,signerCertificateFingerprintsSha256:list<string>}>} */
function verifySignatures(string $pdfPath, array $trustedRootsPem = [], ?Client $client = null): array
{
    $pathBytes = strlen($pdfPath);
    if ($pdfPath === '' || $pathBytes > InlinePdfLimitsConstant::MAX_SIGNATURE_PATH_BYTES) {
        throw new YamPdfException('INVALID_INPUT', 'verifySignatures', 'inputs[0] must be a non-empty path within the byte limit');
    }
    $roots = _signatureRoots($trustedRootsPem);
    return ($client ?? new Client())->call([[
        'contractVersion' => 0, 'operation' => 'verifySignatures', 'inputs' => [$pdfPath],
        'trustedRootsPem' => $roots,
    ]], null, '.')[0];
}

/** @param list<string> $trustedRootsPem @return array{signatures:list<array{signedRevisionBytes:int,coversCurrentRevision:bool,cryptographicallyValid:bool,trustedChain:?bool,signerCertificateFingerprintsSha256:list<string>}>} */
function verifySignaturesBytes(string $pdf, array $trustedRootsPem = [], ?Client $client = null): array
{
    if ($pdf === '') {
        throw new YamPdfException('INVALID_INPUT', 'verifySignatures', 'bytesBase64 requires non-empty PDF bytes');
    }
    $maxBytes = InlinePdfLimitsConstant::MAX_DECODED_PDF_BYTES;
    if (strlen($pdf) > $maxBytes) {
        throw new YamPdfException('INVALID_INPUT', 'verifySignatures', "PDF exceeds the {$maxBytes}-byte signature verification limit");
    }
    $roots = _signatureRoots($trustedRootsPem);
    return ($client ?? new Client())->call([[
        'contractVersion' => 0, 'operation' => 'verifySignatures',
        'bytesBase64' => base64_encode($pdf), 'trustedRootsPem' => $roots,
    ]])[0];
}

/** @param list<string> $roots @return list<string> */
function _signatureRoots(array $roots): array
{
    $maxAnchors = InlinePdfLimitsConstant::MAX_SIGNATURE_TRUST_ANCHORS;
    if (count($roots) > $maxAnchors) {
        throw new YamPdfException('INVALID_INPUT', 'verifySignatures', "trustedRootsPem exceeds the {$maxAnchors}-anchor limit");
    }
    $total = 0;
    foreach ($roots as $index => $pem) {
        if (!is_string($pem) || $pem === '') {
            throw new YamPdfException('INVALID_INPUT', 'verifySignatures', "trustedRootsPem[{$index}] must be a non-empty PEM string");
        }
        $size = strlen($pem);
        if ($size > InlinePdfLimitsConstant::MAX_SIGNATURE_TRUST_ANCHOR_PEM_BYTES) {
            throw new YamPdfException('INVALID_INPUT', 'verifySignatures', "trustedRootsPem[{$index}] exceeds the PEM byte limit");
        }
        $total += $size;
        if ($total > InlinePdfLimitsConstant::MAX_SIGNATURE_AGGREGATE_TRUST_ANCHOR_PEM_BYTES) {
            throw new YamPdfException('INVALID_INPUT', 'verifySignatures', 'trustedRootsPem exceeds the aggregate byte limit');
        }
    }
    return array_values($roots);
}

/** Sign a local PDF with a signer alias installed by the trusted worker bootstrap. */
function signPdf(string $pdfPath, string $signerAlias, string $signatureKind = 'certification', ?string $certifierAlias = null, ?string $outputPath = null, bool $overwrite = false, ?Client $client = null): string
{
    $maxPath = InlinePdfLimitsConstant::MAX_SIGNATURE_PATH_BYTES;
    if ($pdfPath === '' || strlen($pdfPath) > $maxPath) {
        throw new YamPdfException('INVALID_INPUT', 'signPdf', "inputs[0] must be a non-empty path no longer than {$maxPath} bytes");
    }
    $fields = _signingFields($signerAlias, $signatureKind, $certifierAlias, $outputPath, $overwrite);
    return ($client ?? new Client())->call([array_merge([
        'contractVersion' => 0, 'operation' => 'signPdf', 'inputs' => [$pdfPath],
    ], $fields)], null, '.')[0];
}

/** Sign in-memory PDF bytes; optional outputPath uses the core's atomic save. */
function signPdfBytes(string $pdf, string $signerAlias, string $signatureKind = 'certification', ?string $certifierAlias = null, ?string $outputPath = null, bool $overwrite = false, ?Client $client = null): string
{
    if ($pdf === '') {
        throw new YamPdfException('INVALID_INPUT', 'signPdf', 'bytesBase64 requires non-empty PDF bytes');
    }
    $maxBytes = InlinePdfLimitsConstant::MAX_DECODED_PDF_BYTES;
    if (strlen($pdf) > $maxBytes) {
        throw new YamPdfException('INVALID_INPUT', 'signPdf', "PDF exceeds decodedPdfBytes ({$maxBytes})");
    }
    $fields = _signingFields($signerAlias, $signatureKind, $certifierAlias, $outputPath, $overwrite);
    return ($client ?? new Client())->call([array_merge([
        'contractVersion' => 0, 'operation' => 'signPdf', 'bytesBase64' => base64_encode($pdf),
    ], $fields)], null, '.')[0];
}

/** @return array<string,mixed> */
function _signingFields(string $signerAlias, string $signatureKind, ?string $certifierAlias, ?string $outputPath, bool $overwrite): array
{
    if (!in_array($signatureKind, ['certification', 'approval'], true)) {
        throw new YamPdfException('INVALID_INPUT', 'signPdf', 'signatureKind must be certification or approval');
    }
    if ($outputPath !== null && $outputPath === '') {
        throw new YamPdfException('INVALID_INPUT', 'signPdf', 'outputPath must be a non-empty path');
    }
    if ($outputPath === null && $overwrite) {
        throw new YamPdfException('INVALID_INPUT', 'signPdf', 'overwrite requires outputPath');
    }
    return array_filter([
        'signatureKind' => $signatureKind, 'signerAlias' => $signerAlias,
        'certifierAlias' => $certifierAlias, 'outputPath' => $outputPath,
        'overwrite' => $outputPath !== null ? $overwrite : null,
    ], static fn ($value) => $value !== null);
}

/** @param list<string> $inputs */
function compose(array $inputs, $sheet, ?string $margin = null, ?string $gap = null, ?Client $client = null): string
{
    $c = $client ?? new Client();
    $job = ['contractVersion' => 0, 'operation' => 'compose', 'inputs' => $inputs, 'sheet' => $sheet];
    if ($margin !== null) { $job['margin'] = $margin; }
    if ($gap !== null) { $job['gap'] = $gap; }
    return $c->call([$job], null, '.')[0];
}

function save(string $pdf, string $path, bool $overwrite = false, ?Client $client = null): string
{
    // The write happens in the CORE (the worker calls the core's save), so
    // the guarantee is the core's: the target is created with an exclusive
    // create, which never replaces an existing file and never leaves a
    // partial one. This binding keeps no second implementation that could
    // drift from it.
    $c = $client ?? new Client();
    $target = absolutePath($path);
    $frames = $c->call([[
        'operation' => 'save',
        'path' => $target,
        'bytesBase64' => base64_encode($pdf),
        'overwrite' => $overwrite,
    ]], 1);
    $result = $frames[0];
    return (string) ($result['path'] ?? $target);
}

/**
 * What am I running? Binding version, certified core version, the
 * contract / worker-protocol / ABI versions and the platform.
 *
 * Cheap, offline and side-effect free: it reads the GENERATED constants
 * the Release Engine writes.
 *
 * @return array{binding:string,bindingVersion:string,coreVersion:string,coreVersionRange:string,contractVersion:int,workerProtocolVersion:int,abiVersion:int,platform:string}
 */
function version(): array
{
    return [
        'binding' => VersionConstant::BINDING,
        'bindingVersion' => VersionConstant::BINDING_VERSION,
        'coreVersion' => VersionConstant::CORE_VERSION,
        'coreVersionRange' => VersionConstant::CORE_VERSION_RANGE,
        'contractVersion' => VersionConstant::CONTRACT_VERSION,
        'workerProtocolVersion' => VersionConstant::WORKER_PROTOCOL_VERSION,
        'abiVersion' => VersionConstant::ABI_VERSION,
        'platform' => _platform_id(),
    ];
}

/** The platform vocabulary the project uses everywhere ('linux-x64'). */
function _platform_id(): string
{
    $os = strtolower(PHP_OS);
    if ($os === 'linux') {
        $os = 'linux';
    } elseif ($os === 'darwin') {
        $os = 'macos';
    } else {
        $os = 'windows';
    }
    $machine = strtolower(php_uname('m'));
    if (in_array($machine, ['x86_64', 'amd64'], true)) {
        $arch = 'x64';
    } elseif (in_array($machine, ['aarch64', 'arm64'], true)) {
        $arch = 'arm64';
    } else {
        $arch = $machine !== '' ? $machine : 'unknown';
    }
    return $os . '-' . $arch;
}
