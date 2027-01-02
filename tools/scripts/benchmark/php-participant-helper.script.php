<?php
declare(strict_types=1);

// Necessity: measure the installed PHP SDK and an established PHP PDF importer
// through their actual PHP APIs inside the pinned toolbox, without a host wrapper.

use setasign\Fpdi\Fpdi;
use setasign\Fpdi\PdfParser\StreamReader;
use setasign\Fpdi\PdfReader\PageBoundaries;

function cgroupCpuUsec(): ?int
{
    try {
        foreach (file('/sys/fs/cgroup/cpu.stat', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
            $parts = preg_split('/\s+/', trim($line));
            if (($parts[0] ?? null) === 'usage_usec' && isset($parts[1]) && ctype_digit($parts[1])) {
                return (int)$parts[1];
            }
        }
    } catch (Throwable) {
        // CPU accounting is not available in every container runtime.
    }
    return null;
}

function cgroupMemoryPeakBytes(): ?int
{
    foreach (['/sys/fs/cgroup/memory.peak', '/sys/fs/cgroup/memory/memory.max_usage_in_bytes'] as $path) {
        try {
            $value = trim((string)file_get_contents($path));
            if (ctype_digit($value)) {
                return (int)$value;
            }
        } catch (Throwable) {
            // Try the next supported cgroup path.
        }
    }
    return null;
}

function packageVersion(string $package): string
{
    if (!class_exists(Composer\InstalledVersions::class)) {
        throw new RuntimeException('Composer installed package metadata is unavailable.');
    }
    $version = Composer\InstalledVersions::getPrettyVersion($package);
    if (!is_string($version) || $version === '') {
        throw new RuntimeException("Installed package version is missing for {$package}.");
    }
    return $version;
}

function loadParticipant(string $participant, string $autoloadPath): array
{
    require $autoloadPath;
    if ($participant === 'yampdf') {
        if (!function_exists('YamPdf\\mergeBytes')) {
            throw new RuntimeException('The installed YamPdf mergeBytes API is unavailable.');
        }
        return ['version' => packageVersion('yampdf/yampdf'), 'api' => 'YamPdf\\mergeBytes'];
    }
    if ($participant === 'fpdi') {
        if (!class_exists(Fpdi::class) || !class_exists(StreamReader::class)) {
            throw new RuntimeException('The installed FPDI + FPDF APIs are unavailable.');
        }
        return ['version' => packageVersion('setasign/fpdi') . ' + FPDF ' . packageVersion('setasign/fpdf'),
            'api' => 'FPDI::setSourceFile(StreamReader::createByString)+importPage+FPDF::Output(S)'];
    }
    throw new RuntimeException("Unsupported PHP participant: {$participant}");
}

function main(array $argv): void
{
    if (count($argv) === 4 && $argv[1] === '--probe') {
        $participant = $argv[2];
        $loaded = loadParticipant($participant, $argv[3]);
        echo json_encode(['schemaVersion' => 1, 'participant' => $participant, 'version' => $loaded['version'],
            'phpVersion' => PHP_VERSION, 'api' => $loaded['api']], JSON_THROW_ON_ERROR), "\n";
        return;
    }
    if (count($argv) !== 6) {
        throw new RuntimeException('usage: php-participant-helper.script.php <yampdf|fpdi> <manifest.json> <output.pdf> <composer-autoload.php> <source-count>');
    }
    [, $participant, $manifestPath, $outputPath, $autoloadPath, $expectedCount] = $argv;
    $startedNs = hrtime(true);
    $cpuBefore = cgroupCpuUsec();
    $loaded = loadParticipant($participant, $autoloadPath);
    $manifest = json_decode((string)file_get_contents($manifestPath), true, 32, JSON_THROW_ON_ERROR);
    if (($manifest['inputMode'] ?? null) !== 'memory' || !is_array($manifest['sourcesBase64'] ?? null)
        || !is_array($manifest['sourceDigests'] ?? null) || (string)count($manifest['sourcesBase64']) !== $expectedCount
        || count($manifest['sourceDigests']) !== count($manifest['sourcesBase64'])
        || ($manifest['workloadId'] ?? null) !== "merge-{$expectedCount}-ordered-memory") {
        throw new RuntimeException('PHP participant input differs from the declared memory merge corpus.');
    }
    $sourceBytes = [];
    foreach ($manifest['sourcesBase64'] as $index => $base64) {
        if (!is_string($base64)) {
            throw new RuntimeException('Memory source is not base64 text.');
        }
        $bytes = base64_decode($base64, true);
        if (!is_string($bytes) || base64_encode($bytes) !== $base64) {
            throw new RuntimeException('Memory source contains noncanonical base64.');
        }
        if (hash('sha256', $bytes) !== ($manifest['sourceDigests'][$index] ?? null)) {
            throw new RuntimeException('Memory source differs from its digest receipt.');
        }
        $sourceBytes[] = $bytes;
    }
    if ($participant === 'yampdf') {
        $outputBytes = YamPdf\mergeBytes($sourceBytes);
        $operation = 'YamPdf\\mergeBytes';
    } else {
        $pdf = new Fpdi();
        foreach ($sourceBytes as $sourceBytesForDocument) {
            $pageCount = $pdf->setSourceFile(StreamReader::createByString($sourceBytesForDocument));
            for ($pageNumber = 1; $pageNumber <= $pageCount; $pageNumber++) {
                $templateId = $pdf->importPage($pageNumber, PageBoundaries::MEDIA_BOX);
                $size = $pdf->getTemplateSize($templateId);
                $pdf->AddPage($size['orientation'], [$size['width'], $size['height']]);
                $pdf->useTemplate($templateId, 0, 0, $size['width'], $size['height']);
            }
        }
        $outputBytes = $pdf->Output('S');
        $operation = $loaded['api'];
    }
    $written = file_put_contents($outputPath, $outputBytes);
    if ($written === false || $written !== strlen($outputBytes)) {
        throw new RuntimeException('Could not write the complete merged PDF output.');
    }
    $cpuAfter = cgroupCpuUsec();
    $output = stat($outputPath);
    if (!is_array($output)) {
        throw new RuntimeException('Could not inspect the merged PDF output.');
    }
    echo json_encode(['schemaVersion' => 1, 'participant' => $participant, 'version' => $loaded['version'],
        'runtime' => 'PHP ' . PHP_VERSION, 'platform' => PHP_OS_FAMILY, 'architecture' => php_uname('m'),
        'wallMs' => (hrtime(true) - $startedNs) / 1_000_000,
        'processTreeCpuMs' => $cpuBefore !== null && $cpuAfter !== null ? ($cpuAfter - $cpuBefore) / 1000 : null,
        'peakProcessTreeBytes' => cgroupMemoryPeakBytes(), 'outputBytes' => $output['size'], 'operation' => $operation],
        JSON_THROW_ON_ERROR), "\n";
}

try {
    main($argv);
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage() . "\n");
    exit(1);
}
