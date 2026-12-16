<?php
declare(strict_types=1);

// Contract tests for the PHP binding (run inside the toolbox: php).
// Real PDFs, common fixtures, host callbacks stay host-side, stable codes.
// Plain assertions — no phpunit dependency (stdlib-only package).

namespace YamPdf;

// Test-only wall-clock jump: Client must use hrtime(), so the deadline can
// be proven independent of wall time without changing the system clock.
function microtime(bool $asFloat = false): string|float
{
    $jump = 0.0;
    if (array_key_exists('yampdfTestWallClockJumpReadsRemaining', $GLOBALS)
        && is_int($GLOBALS['yampdfTestWallClockJumpReadsRemaining'])) {
        if ($GLOBALS['yampdfTestWallClockJumpReadsRemaining'] > 0) {
            $GLOBALS['yampdfTestWallClockJumpReadsRemaining']--;
        } else {
            $jump = 3600.0;
        }
    }
    $now = \microtime(true) + $jump;
    if ($asFloat) {
        return $now;
    }
    $seconds = (int) $now;
    return sprintf('0.%06d %d', (int) (($now - $seconds) * 1_000_000), $seconds);
}

// Worker parity supplies one marker to all Tier-1 suites. A direct PHP run
// creates its own marker before loading the SDK so an import-time child is
// attributable to this suite.
$engineScope = getenv('YAMPDF_TEST_ENGINE_SCOPE');
if (!is_string($engineScope) || $engineScope === '') {
    $engineScope = 'php-contract-' . getmypid() . '-' . bin2hex(random_bytes(8));
    putenv('YAMPDF_TEST_ENGINE_SCOPE=' . $engineScope);
}

require_once __DIR__ . '/../src/functions.php';

$root = dirname(__DIR__, 3);
$repoRoot = dirname($root, 2);
$engine = getenv('YAMPDF_ENGINE') ?: (getenv('YAMPDF_CHROME') ?: null);
$client = new Client($engine);

$failures = 0;
function check(bool $ok, string $name): void
{
    global $failures;
    if ($ok) { echo "ok   {$name}\n"; } else { $failures++; echo "FAIL {$name}\n"; }
}

$clientRoot = new \ReflectionProperty(Client::class, 'root');
check($clientRoot->getValue($client) === $root, 'the PHP source checkout worker uses the moved product root');

function orphanPids(): array
{
    // The processes whose EXECUTABLE is the engine — the leftover engines.
    // The check reads /proc/<pid>/exe, not the command line: a command that
    // merely MENTIONS the engine (a reviewer's own command, a grep, a log
    // line) is not an engine, and counting it would fail a healthy run.
    // `find -lname` resolves the TARGET of every symlink in ONE process: a
    // fork per PID costs seconds on a busy machine, and a gate that fails
    // because the machine is loaded teaches the reader to ignore it. A
    // process that is already DEAD (a zombie waiting for its parent to reap
    // it) has no readable executable, so it is not counted either: it holds
    // no memory and no CPU.
    // The same processes are found a second way, through the NAME of the
    // executable (`ps -eo comm`, which the kernel truncates to fifteen
    // characters), so a leftover engine is still found on a machine where the
    // exe symlink cannot be resolved. That second way also sees the zombies,
    // so the state is asked for and a zombie is NOT a leftover engine.
    // The check REPORTS THE PIDS, one per line: an empty answer means there
    // is no leftover engine, and the PIDs are what a proof needs — a proof
    // that only counts can be satisfied by an engine that has nothing to do
    // with the one it started.
    $out = trim(shell_exec(
        "{ find /proc/[0-9]*/exe -lname '*chrome-headless-shell*' 2>/dev/null "
        . "| grep -o '/proc/[0-9][0-9]*' | sed 's|/proc/||'; "
        . "ps -eo pid=,stat=,comm= 2>/dev/null "
        . "| awk '\$3 ~ /^chrome-headless/ && \$2 !~ /^Z/ { print \$1 }'; } | sort -u"
    ) ?? '');
    if ($out === '') {
        return [];
    }
    $pids = [];
    foreach (preg_split('/\s+/', $out) ?: [] as $entry) {
        if ($entry !== '' && ctype_digit($entry)) {
            $pids[] = (int) $entry;
        }
    }
    return $pids;
}

function orphanPidsForScope(string $scope): array
{
    // Keep this test-local filter in PHP's standard runtime; worker parity
    // remains the authoritative aggregate scan across all Tier-1 suites.
    if ($scope === '' || str_contains($scope, "\0") || str_contains($scope, "\n")) {
        throw new \InvalidArgumentException('engine process scope must be a non-empty single-line value');
    }
    $marker = 'YAMPDF_TEST_ENGINE_SCOPE=' . $scope;
    $self = @stat('/proc/self');
    $selfUid = is_array($self) ? ($self['uid'] ?? null) : null;
    $owned = [];
    foreach (orphanPids() as $pid) {
        $environment = @file_get_contents('/proc/' . $pid . '/environ');
        if (!is_string($environment)) {
            $candidate = @stat('/proc/' . $pid);
            if (!is_array($candidate)) {
                continue; // The candidate exited between enumeration and inspection.
            }
            if ($selfUid !== null && ($candidate['uid'] ?? null) !== $selfUid) {
                continue;
            }
            throw new \RuntimeException('cannot read environment for same-user engine candidate ' . $pid);
        }
        if (in_array($marker, explode("\0", $environment), true)) {
            $owned[] = $pid;
        }
    }
    return $owned;
}

$label = [
    'html' => '<main style="width:100mm;height:50mm">H</main>',
    'styles' => [['type' => 'css', 'content' => '@page{size:100mm 50mm;margin:0}*{margin:0}']],
    'size' => ['100mm', '50mm'],
];


// A frame that announces a payload that never arrived: returning the short
// bytes would hand the caller half a PDF as if it were whole.
$fixtures = __DIR__ . '/fixtures';
foreach ([
    'truncated_payload.bin' => '/truncated frame payload/',
    'short_header.bin' => '/truncated frame header/',
    'trailing_bytes.bin' => '/expected 1 results, got 2|truncated|frame header too large/',
    'two_frames.bin' => '/expected 1 results, got 2/',
    'header_not_json.bin' => '/frame header is not JSON/',
    'length_string.bin' => '/invalid payload length/',
    'length_negative.bin' => '/invalid payload length/',
    'length_fractional.bin' => '/invalid payload length/',
    'length_missing.bin' => '/announces no payload length/',
    'unknown_kind.bin' => '/unknown frame kind/',
    'header_too_large.bin' => '/frame header too large/',
] as $file => $pattern) {
    $raw = file_get_contents($fixtures . '/' . $file);
    $refused = false;
    try {
        $client->parseFrames((string) $raw, 1);
    } catch (YamPdfException $e) {
        $refused = $e->errorCode === 'IO_ERROR' && preg_match($pattern, $e->getMessage()) === 1;
    }
    check($refused, 'a corrupted frame is refused: ' . $file);
}

// The bytes are copied, never re-created: a drift here would mean one
// binding is proven against different corruption than another.
$sharedDirs = [
    $fixtures,
    $root . '/bindings/ts/test/fixtures',
    $root . '/bindings/python/tests/fixtures',
];
$sharedNames = ['short_header.bin', 'truncated_payload.bin', 'trailing_bytes.bin', 'two_frames.bin',
    'header_not_json.bin', 'length_string.bin', 'length_negative.bin',
    'length_fractional.bin', 'length_missing.bin', 'unknown_kind.bin', 'header_too_large.bin'];
$identical = true;
foreach ($sharedNames as $name) {
    $copies = [];
    foreach ($sharedDirs as $dir) {
        $copies[] = file_get_contents($dir . '/' . $name);
    }
    foreach ($copies as $copy) {
        if ($copy !== $copies[0]) {
            $identical = false;
        }
    }
}
check($identical, 'the three bindings read the SAME shared corruption fixtures');

check(count(orphanPidsForScope($engineScope)) === 0, 'require is inert (no suite-owned engine running)');

// The check is not vacuous: a REAL leftover engine — a process whose
// EXECUTABLE is a copy of sleep named chrome-headless-shell — must be
// counted. The leftover's OWN executable is read back first, so a failure
// says whether the process never started or the check never saw it.
$fakeEngine = sys_get_temp_dir() . '/chrome-headless-shell-' . getmypid();
// The leftover is a COPY OF THE WORKER: a YamPdf binary that waits for a
// job on its stdin. It is not a system binary, so nothing about it
// depends on how the machine's `sleep` or `cat` behaves, and it does not
// end by itself.
copy($root . '/core/target/release/yampdf-worker', $fakeEngine);
chmod($fakeEngine, 0755);
$leftover = proc_open([$fakeEngine], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
$leftoverExe = '';
$leftoverPid = 0;
$seenPids = [];
$seenOwnedPids = [];
$scopeReadError = null;
if (is_resource($leftover)) {
    $leftoverPid = (int) (proc_get_status($leftover)['pid'] ?? 0);
    // The child is a FORK of PHP until it execs, and until then its own
    // /proc/<pid>/exe still points at the PHP binary. The proof waits for
    // the exec, so it never reads the executable of a process that has not
    // become the engine yet.
    $deadline = microtime(true) + 2.0;
    while (microtime(true) < $deadline) {
        $read = @readlink('/proc/' . $leftoverPid . '/exe');
        $leftoverExe = is_string($read) ? $read : '';
        if (strpos($leftoverExe, 'chrome-headless-shell') !== false) {
            break;
        }
        usleep(20000);
    }
    // The leftover must be ALIVE: a process that died is not a leftover
    // engine, and the proof must say so instead of blaming the check.
    $state = 'gone';
    $exitStatus = '?';
    $stat = @file_get_contents('/proc/' . $leftoverPid . '/stat');
    if (is_string($stat)) {
        $fields = preg_split('/\s+/', substr($stat, strrpos($stat, ')') + 2)) ?: [];
        $state = $fields[0] ?? 'gone';
        // The exit status of a process that is already dead: the exit code,
        // or the signal that killed it.
        $exitStatus = $fields[49] ?? '?';
    }
    if (!in_array($state, ['R', 'S', 'D', 'I', 'T', 't', 'W'], true)) {
        check(false, 'the leftover engine is not running: state=' . $state . ' exit=' . $exitStatus);
    }
    // The check runs WHILE the leftover is still alive: a check that ran
    // after the kill would find nothing and prove nothing.
    $seenPids = orphanPids();
    try {
        $seenOwnedPids = orphanPidsForScope($engineScope);
    } catch (\Throwable $error) {
        // Defer reporting until after the fake child is reaped below.
        $scopeReadError = $error->getMessage();
    }
    foreach ($pipes as $pipe) {
        if (is_resource($pipe)) {
            fclose($pipe);
        }
    }
    proc_terminate($leftover, SIGKILL);
    @proc_close($leftover);
}
check(strpos($leftoverExe, 'chrome-headless-shell') !== false, 'the leftover engine really runs (the proof is not vacuous): exe=' . $leftoverExe);
// The leftover's OWN pid must be among them: a count would also be
// satisfied by an engine that has nothing to do with the one this test
// started.
if (!in_array($leftoverPid, $seenPids, true) && in_array($state, ['Z', 'gone'], true)) {
    // A leftover that ENDED is a fact about the machine, not about the
    // check: the authoritative proof — the check finds the REAL engine
    // while it renders — lives in the core's engine_orphan_spec.
    echo "SKIP: the leftover engine ended before the check ran; the check is proved by core/tests/engine_orphan_spec.rs\n";
} else {
    check(in_array($leftoverPid, $seenPids, true), 'the orphan check counts a real leftover engine: pid=' . $leftoverPid . ' seen=' . implode(',', $seenPids));
}
@unlink($fakeEngine);

check($scopeReadError === null, 'the scoped process scan completed' . ($scopeReadError === null ? '' : ': ' . $scopeReadError));
if (in_array($leftoverPid, $seenPids, true) && $scopeReadError === null) {
    check(in_array($leftoverPid, $seenOwnedPids, true), 'the suite scope identifies its live synthetic engine: pid=' . $leftoverPid . ' seen=' . implode(',', $seenOwnedPids));
}
check(count(orphanPidsForScope($engineScope)) === 0, 'the synthetic orphan is removed from this suite scope');

$dir = $repoRoot . '/.cache/yampdf/php-binding-' . bin2hex(random_bytes(4));
mkdir($dir, 0777, true);

$labelPdf = render($label, $client);
$labelPath = $dir . '/label.pdf';
save($labelPdf, $labelPath);
check(substr($labelPdf, 0, 5) === '%PDF-', 'render returns real PDF bytes');

$optimizationPolicies = [
    null,
    ['mode' => 'none'],
    ['mode' => 'lossless'],
    ['mode' => 'lossy', 'qualityPercent' => 1],
    ['mode' => 'lossy', 'qualityPercent' => 50],
    ['mode' => 'lossy', 'qualityPercent' => 100],
];
foreach ($optimizationPolicies as $index => $policy) {
    $source = ['html' => '<p>optimized</p>', 'size' => 'A5'];
    if ($policy !== null) {
        $source['imageOptimization'] = $policy;
    }
    $results = [
        'render' => render($source, $client),
        'renderBatch' => renderBatch([$source], $client),
        'repeat count' => repeat(['count' => 1, 'source' => $source], $client),
        'repeat callback' => repeat([
            'data' => [1],
            'template' => static fn ($item, $i) => $source,
        ], $client),
    ];
    foreach ($results as $api => $result) {
        check(substr($result, 0, 5) === '%PDF-', "image optimization policy {$index} crosses {$api}");
    }
}

$invalidOptimizationPolicies = [
    ['mode' => 'unknown'],
    ['mode' => 7],
    ['mode' => 'none', 'qualityPercent' => 50],
    ['mode' => 'lossless', 'qualityPercent' => 50],
    ['mode' => 'lossy'],
    ['mode' => 'lossy', 'qualityPercent' => 0],
    ['mode' => 'lossy', 'qualityPercent' => 101],
    ['mode' => 'lossy', 'qualityPercent' => 50.5],
];
foreach ($invalidOptimizationPolicies as $index => $policy) {
    $source = [
        'html' => '<p>invalid</p>',
        'size' => 'A5',
        'imageOptimization' => $policy,
    ];
    $calls = [
        'render' => static fn () => render($source, $client),
        'renderBatch' => static fn () => renderBatch([$source], $client),
        'repeat count' => static fn () => repeat(['count' => 1, 'source' => $source], $client),
        'repeat callback' => static fn () => repeat([
            'data' => [1],
            'template' => static fn ($item, $i) => $source,
        ], $client),
    ];
    foreach ($calls as $api => $call) {
        try {
            $call();
            check(false, "invalid image optimization policy {$index} is refused by {$api}");
        } catch (YamPdfException $e) {
            check($e->errorCode === 'INVALID_INPUT', "invalid image optimization policy {$index} keeps INVALID_INPUT in {$api}");
        }
    }
}

$a5 = render(['html' => '<p>php</p>', 'size' => 'A5'], $client);
$a5Path = $dir . '/a5.pdf';
save($a5, $a5Path);
$info = inspect($a5Path, $client);
check(abs($info['boxesMm'][0]['w'] - 148) < 1, 'A5 width within 1mm');
$catalogDefault = inspect($a5Path, $client);
$catalogOptIn = inspect($a5Path, $client, true);
check(!array_key_exists('catalog', $catalogDefault), 'PHP inspect keeps catalog absent by default');
check(array_key_exists('catalog', $catalogOptIn), 'PHP inspect exposes catalog only when requested');

$legacyInspectWorker = $dir . '/legacy-inspection-worker';
$legacyReply = json_encode($catalogDefault, JSON_THROW_ON_ERROR);
$legacyHeader = json_encode(['ok' => true, 'kind' => 'json', 'payloadLength' => strlen($legacyReply)], JSON_THROW_ON_ERROR);
$legacyFrame = base64_encode(pack('N', strlen($legacyHeader)) . $legacyHeader . $legacyReply);
file_put_contents($legacyInspectWorker, "#!/usr/bin/env php\n<?php stream_get_contents(STDIN); echo base64_decode('{$legacyFrame}');");
chmod($legacyInspectWorker, 0755);
$selectedWorker = getenv('YAMPDF_WORKER');
try {
    putenv('YAMPDF_WORKER=' . $legacyInspectWorker);
    $legacyClient = new Client($engine);
    check(inspect($a5Path, $legacyClient) === $catalogDefault, 'ordinary PHP inspection works with the legacy worker response');
    try {
        inspect($a5Path, $legacyClient, true);
        check(false, 'PHP inspect refuses a missing requested catalog');
    } catch (YamPdfException $error) {
        check($error->errorCode === 'UNSUPPORTED_CAPABILITY' && str_contains($error->getMessage(), 'update the worker'),
            'PHP inspect explains that the selected worker does not support the requested catalog');
    }
} finally {
    putenv($selectedWorker === false ? 'YAMPDF_WORKER' : 'YAMPDF_WORKER=' . $selectedWorker);
    unlink($legacyInspectWorker);
}

$pdfOnlyWorker = getenv('YAMPDF_WORKER');
$pdfOnlyOutput = $dir . '/must-not-be-published.pdf';
try {
    putenv('YAMPDF_WORKER=' . $dir . '/worker-does-not-exist');
    try {
        render(['html' => '<p>x</p>', 'includeImageEvidence' => true], $client);
        check(false, 'PHP render refuses image evidence before worker launch');
    } catch (YamPdfException $error) {
        check($error->errorCode === 'INVALID_INPUT', 'PHP render refuses image evidence before worker launch');
    }
    try {
        renderJob(['contractVersion' => 0, 'operation' => 'repeat', 'repeat' => ['count' => 1, 'allowLargeOutput' => true], 'outputPath' => $pdfOnlyOutput], $client);
        check(false, 'PHP renderJob refuses file receipt before worker launch');
    } catch (YamPdfException $error) {
        check($error->errorCode === 'INVALID_INPUT', 'PHP renderJob refuses file receipt before worker launch');
    }
    check(!file_exists($pdfOnlyOutput), 'PHP refused render does not publish output');
} finally {
    putenv($pdfOnlyWorker === false ? 'YAMPDF_WORKER' : 'YAMPDF_WORKER=' . $pdfOnlyWorker);
}

$jsonPayload = '{}';
$jsonHeader = json_encode(['ok' => true, 'kind' => 'json', 'payloadLength' => strlen($jsonPayload)], JSON_THROW_ON_ERROR);
$jsonFrame = $dir . '/json-frame.bin';
$jsonWorker = $dir . '/json-frame-worker';
file_put_contents($jsonFrame, pack('N', strlen($jsonHeader)) . $jsonHeader . $jsonPayload);
file_put_contents($jsonWorker, "#!/usr/bin/env php\n<?php echo file_get_contents(" . var_export($jsonFrame, true) . ");");
chmod($jsonWorker, 0755);
$pdfOnlyWorker = getenv('YAMPDF_WORKER');
try {
    putenv('YAMPDF_WORKER=' . $jsonWorker);
    try {
        renderJob(['contractVersion' => 0, 'operation' => 'render', 'html' => '<p>x</p>'], new Client($engine));
        check(false, 'PHP renderJob refuses a non-PDF frame');
    } catch (YamPdfException $error) {
        check($error->errorCode === 'IO_ERROR', 'PHP renderJob refuses a non-PDF frame');
    }
} finally {
    putenv($pdfOnlyWorker === false ? 'YAMPDF_WORKER' : 'YAMPDF_WORKER=' . $pdfOnlyWorker);
}


$arrangeSource = renderBatch([
    ['html' => '<main>A</main>', 'size' => ['100mm', '60mm'], 'styles' => [['type' => 'css', 'content' => '@page{size:100mm 60mm;margin:0}']]],
    ['html' => '<main>B</main>', 'size' => ['70mm', '120mm'], 'styles' => [['type' => 'css', 'content' => '@page{size:70mm 120mm;margin:0}']]],
    ['html' => '<main>C</main>', 'size' => ['150mm', '80mm'], 'styles' => [['type' => 'css', 'content' => '@page{size:150mm 80mm;margin:0}']]],
], $client);
$arrangeSourcePath = $dir . '/arrange-source.pdf';
$arrangeOutputPath = $dir . '/arrange-output.pdf';
file_put_contents($arrangeSourcePath, $arrangeSource);
$arrangePlan = [
    ['sourceIndex' => 0, 'from' => 1, 'to' => 3, 'parity' => 'odd', 'reverse' => true, 'rotation' => 90],
    ['sourceIndex' => 1, 'from' => 1],
];
$arrangedPdf = arrangePages([$arrangeSourcePath, $labelPath], $arrangePlan, discardTaggedStructure: true, client: $client);
save($arrangedPdf, $arrangeOutputPath, client: $client);
$arrangedBoxes = inspect($arrangeOutputPath, $client)['boxesMm'];
$expectedArrangeBoxes = [[80, 150], [60, 100], [100, 50]];
check(count($arrangedBoxes) === count($expectedArrangeBoxes), 'arrangePages returns the shared ordered page count');
foreach ($expectedArrangeBoxes as $index => [$width, $height]) {
    check(abs($arrangedBoxes[$index]['w'] - $width) < 1 && abs($arrangedBoxes[$index]['h'] - $height) < 1,
        "arrangePages page {$index} has shared ordered geometry and rotation");
}
$collatedPdf = arrangePages([$arrangeSourcePath, $labelPath], $arrangePlan, true, $client, selectionOrder: 'interleaved');
file_put_contents($arrangeOutputPath, $collatedPdf);
$collatedBoxes = inspect($arrangeOutputPath, $client)['boxesMm'];
check(count($collatedBoxes) === count($expectedArrangeBoxes), 'arrangePages collation retains the page count');
foreach ([0, 2, 1] as $index => $sourceIndex) {
    [$width, $height] = $expectedArrangeBoxes[$sourceIndex];
    check(abs($collatedBoxes[$index]['w'] - $width) < 1 && abs($collatedBoxes[$index]['h'] - $height) < 1,
        "arrangePages page {$index} has interleaved geometry and rotation");
}
try {
    arrangePages([$arrangeSourcePath], [['sourceIndex' => 0, 'from' => 99]], client: $client);
    check(false, 'arrangePages rejects invalid source range');
} catch (YamPdfException $e) {
    check($e->errorCode === 'INVALID_INPUT' && $e->operation === 'arrangePages', 'arrangePages preserves typed native input error');
}

$relativeDir = $dir . '/relative-path-consumer';
mkdir($relativeDir);
copy($labelPath, $relativeDir . '/input.pdf');
file_put_contents($relativeDir . '/source.html', '<main>relative render input</main>');
file_put_contents($relativeDir . '/style.css', '@page{size:80mm 40mm;margin:0}');
mkdir($relativeDir . '/assets');
file_put_contents($relativeDir . '/assets/source.html', '<main>relative base directory</main>');
file_put_contents($relativeDir . '/assets/style.css', '@page{size:80mm 40mm;margin:0}');
$previousDirectory = getcwd();
try {
    chdir($relativeDir);
    $renderSource = ['htmlFile' => 'source.html', 'styles' => [['type' => 'css', 'file' => 'style.css']]];
    check(str_starts_with(render($renderSource, $client), '%PDF-'), 'relative render files use caller working directory');
    check(str_starts_with(renderJob($renderSource + ['contractVersion' => 0, 'operation' => 'render'], $client), '%PDF-'), 'relative neutral render files use caller working directory');
    check(str_starts_with(renderBatch([$renderSource], $client), '%PDF-'), 'relative renderBatch files use caller working directory');
    check(str_starts_with(repeat(['count' => 1, 'source' => $renderSource], $client), '%PDF-'), 'relative repeat count files use caller working directory');
    check(str_starts_with(repeat(['data' => [1], 'template' => static fn () => $renderSource], $client), '%PDF-'), 'relative repeat callback files use caller working directory');
    check(str_starts_with(render($renderSource + ['baseDir' => 'assets'], $client), '%PDF-'), 'relative baseDir resolves from caller working directory');
    $managedEnv = [];
    foreach (['YAMPDF_HOME', 'YAMPDF_ENGINE', 'YAMPDF_CHROME', 'CARGO_MANIFEST_DIR', 'YAMPDF_WORKER'] as $name) {
        $value = getenv($name);
        if ($value !== false) { $managedEnv[$name] = $value; }
        putenv($name);
    }
    try {
        $managedSource = [
            'htmlFile' => 'source.html', 'baseDir' => 'assets',
            'styles' => [['type' => 'css', 'file' => 'style.css']],
            'size' => ['80mm', '40mm'],
        ];
        check(str_starts_with(render($managedSource, new Client()), '%PDF-'), 'managed engine resolves from package home outside the checkout CWD');
    } finally {
        foreach (['YAMPDF_HOME', 'YAMPDF_ENGINE', 'YAMPDF_CHROME', 'CARGO_MANIFEST_DIR', 'YAMPDF_WORKER'] as $name) {
            putenv($name);
            if (array_key_exists($name, $managedEnv)) { putenv($name . '=' . $managedEnv[$name]); }
        }
    }
    $relativeMerged = merge(['input.pdf', 'input.pdf'], $client);
    file_put_contents('merged.pdf', $relativeMerged);
    check(inspect('merged.pdf', $client)['pages'] === 2, 'relative merge and inspect use caller working directory');
    check(count(split('merged.pdf', ['1', '2'], $client)) === 2, 'relative split uses caller working directory');
    check(str_starts_with(compose(['input.pdf'], 'A4', client: $client), '%PDF-'), 'relative compose uses caller working directory');
} finally {
    chdir($previousDirectory);
}

$r30 = repeat(['count' => 30, 'source' => $label], $client);
$r30Path = $dir . '/r30.pdf';
save($r30, $r30Path);
check(inspect($r30Path, $client)['pages'] === 30, 'repeat count=30 -> 30 pages');

$seen = [];
$cb = repeat(['data' => [4, 5, 6], 'template' => function ($item, $i) use (&$seen) {
    $seen[] = $item;
    return ['html' => "<p>{$item}</p>", 'size' => 'A5'];
}], $client);
check($seen === [4, 5, 6], 'host callback ran in PHP, in order');
$cbPath = $dir . '/cb.pdf';
save($cb, $cbPath);
check(inspect($cbPath, $client)['pages'] === 3, 'callback repeat -> 3 pages');

try {
    repeat(['data' => [1], 'template' => function () { throw new \RuntimeException('hostboom'); }], $client);
    check(false, 'callback error -> CANCELLED');
} catch (YamPdfException $e) {
    check($e->errorCode === 'CANCELLED', 'callback error -> CANCELLED');
}

$merged = merge([$labelPath, $labelPath, $labelPath], $client);
// The generated label contains binary stream bytes, including NUL.
$labelSource = file_get_contents($labelPath);
check(is_string($labelSource) && str_contains($labelSource, "\0"), 'binary fixture contains a NUL byte');
check(mergeBytes([$labelSource, $labelSource, $labelSource], $client) === $merged, 'byte and path merge return identical PDFs');
foreach ([[42, 'INVALID_INPUT', 'inputsBase64[1]'], ["broken\0pdf", 'PDF_INVALID', 'input 1']] as [$input, $code, $field]) {
    try {
        mergeBytes([$labelSource, $input], $client);
        check(false, "binary merge refusal {$code}");
    } catch (YamPdfException $error) {
        check($error->errorCode === $code && str_contains($error->getMessage(), $field), "binary merge refusal {$code}");
    }
}
$fileMergePath = $dir . '/file-merge.pdf';
$fileMergeSources = [$a5Path, $labelPath];
$fileMergeBoxes = array_map(fn ($path) => inspect($path, $client)['boxesMm'][0], $fileMergeSources);
check(mergeFiles($fileMergeSources, $fileMergePath, client: $client) === $fileMergePath, 'file merge returns the destination');
check(inspect($fileMergePath, $client)['boxesMm'] === $fileMergeBoxes, 'file merge preserves page order');
$fileMergePrevious = file_get_contents($fileMergePath);
try {
    mergeFiles([$labelPath], $fileMergePath, client: $client);
    check(false, 'file merge respects no-clobber');
} catch (YamPdfException $error) {
    check($error->errorCode === 'IO_ERROR' && $error->operation === 'mergeFiles', 'file merge respects no-clobber');
}
check(file_get_contents($fileMergePath) === $fileMergePrevious, 'no-clobber preserves destination bytes');
check(mergeFiles(array_reverse($fileMergeSources), $fileMergePath, overwrite: true, client: $client) === $fileMergePath, 'file merge permits explicit overwrite');
check(inspect($fileMergePath, $client)['boxesMm'] === array_reverse($fileMergeBoxes), 'overwrite publishes the new order');

$inlineCap = str_repeat("\0", 32 * 1024 * 1024);
foreach ([
    [array_fill(0, 65, 'x'), 'inputsBase64[64]'],
    [[str_repeat('x', strlen($inlineCap) + 1)], 'decodedPdfBytes'],
    [[...array_fill(0, 4, $inlineCap), 'x'], 'aggregateDecodedBytes'],
] as [$inputs, $field]) {
    try {
        mergeBytes($inputs, $client);
        check(false, "binary merge preflight {$field}");
    } catch (YamPdfException $error) {
        check($error->errorCode === 'INVALID_INPUT' && str_contains($error->getMessage(), $field), "binary merge preflight {$field}");
    }
}
unset($inlineCap, $inputs);
$mergedPath = $dir . '/merged.pdf';
save($merged, $mergedPath);
$parts = split($mergedPath, ['1', '2-3'], $client);
check(count($parts) === 2, 'split returns one PDF per range');
$p1 = $dir . '/s1.pdf'; $p2 = $dir . '/s2.pdf';
save($parts[0], $p1); save($parts[1], $p2);
check(inspect($p1, $client)['pages'] === 1 && inspect($p2, $client)['pages'] === 2, 'split ranges 1 / 2-3');

$composed = compose(array_fill(0, 8, $labelPath), 'A4', '5mm', '2mm', $client);
check(substr($composed, 0, 5) === '%PDF-', 'compose returns real PDF');

try {
    render([], $client);
    check(false, 'invalid job -> INVALID_INPUT');
} catch (YamPdfException $e) {
    check($e->errorCode === 'INVALID_INPUT', 'invalid job -> INVALID_INPUT');
}

try {
    save('x', $labelPath);
    check(false, 'save refuses overwrite');
} catch (YamPdfException $e) {
    check($e->errorCode === 'IO_ERROR', 'save refuses overwrite');
}

// A RELATIVE path must land where the CALLER is, not where the worker runs:
// the worker is started in the package root, so the binding resolves the path
// before it hands it over. The file does not exist yet — that is the whole
// point of a save — so `realpath` cannot be the resolver.
$relDir = $dir . '/relative';
mkdir($relDir, 0777, true);
$callerDir = getcwd();
chdir($relDir);
$relativeSaved = save($labelPdf, 'relative.pdf');
chdir((string) $callerDir);
check(file_exists($relDir . '/relative.pdf'), 'a relative path lands in the caller directory');
check(str_starts_with($relativeSaved, DIRECTORY_SEPARATOR), 'the saved path is absolute');

$v = version();
check($v['binding'] === 'php', 'version(): binding is php');
check($v['contractVersion'] === 0, 'version(): contract version is 0');
check($v['workerProtocolVersion'] === 0, 'version(): worker protocol version is 0');
check($v['abiVersion'] === 0, 'version(): abi version is 0');
$compatibility = json_decode(file_get_contents($repoRoot . '/releases/compatibility.json'), true, 512, JSON_THROW_ON_ERROR);
$expectedVersion = $compatibility['components']['php'];
check($v['bindingVersion'] === $expectedVersion['version'], 'version(): binding version matches the compatibility manifest');
check($v['coreVersion'] === $expectedVersion['coreVersion'], 'version(): adopted core matches the compatibility manifest');
check($v['coreVersionRange'] !== '', 'version(): declares the core range it requires');
check((bool)preg_match('/^[a-z]+-[a-z0-9]+$/', $v['platform']), 'version(): platform id');

// The timeout is REAL: a worker that never answers is killed after the
// declared deadline instead of blocking the caller forever. The fake worker
// sleeps for a minute and writes nothing, so only the deadline can end the
// call.
$fake = $dir . '/fake-worker.sh';
file_put_contents($fake, "#!/bin/sh\nsleep 60\n");
chmod($fake, 0755);
$timedClient = new Client($engine, 1.0);
$started = hrtime(true);
$timedOut = false;
$code = '';
try {
    // Point the client at the fake worker: the constructor reads
    // YAMPDF_WORKER, so the fake answers nothing.
    putenv('YAMPDF_WORKER=' . $fake);
    $timedClient = new Client($engine, 1.0);
    $timedClient->call([['contractVersion' => 0, 'operation' => 'render', 'html' => '<p>x</p>']]);
} catch (YamPdfException $e) {
    $timedOut = $e->errorCode === 'RENDER_TIMEOUT';
    $code = $e->errorCode;
} finally {
    putenv('YAMPDF_WORKER');
}
$elapsed = (hrtime(true) - $started) / 1_000_000_000;
check($timedOut, 'the timeout is a real deadline: the hung worker is refused (' . $code . ')');
check($elapsed < 20, 'the hung worker is killed at the deadline, not waited on (' . round($elapsed, 1) . 's)');

// The deadline covers the WRITE too. The fake worker never reads its
// stdin, and the job below is far bigger than the 64 KB a pipe holds, so
// the write blocks until the deadline ends it. A small job would fit in
// the pipe and would prove nothing.
$bigJob = str_repeat('x', 300000);
$writeTimedOut = false;
$writeCode = '';
$writeStarted = hrtime(true);
try {
    putenv('YAMPDF_WORKER=' . $fake);
    $writeClient = new Client($engine, 1.0);
    $writeClient->call([[
        'contractVersion' => 0,
        'operation' => 'render',
        'html' => '<p>' . $bigJob . '</p>',
    ]]);
} catch (YamPdfException $e) {
    $writeTimedOut = $e->errorCode === 'RENDER_TIMEOUT';
    $writeCode = $e->errorCode;
} finally {
    putenv('YAMPDF_WORKER');
}
$writeElapsed = (hrtime(true) - $writeStarted) / 1_000_000_000;
check($writeTimedOut, 'the deadline covers the write: a job the worker never reads is refused (' . $writeCode . ')');
check($writeElapsed < 5, 'the blocked write is refused at the deadline, not waited on (' . round($writeElapsed, 1) . 's)');

// A test-only namespaced wall clock jumps forward after the timeout is armed.
// The call must still consume its monotonic timeout rather than expiring as
// soon as wall time changes.
$clockJumpFake = $dir . '/fake-worker-wall-clock-jump.sh';
file_put_contents($clockJumpFake, "#!/bin/sh\nsleep 60\n");
chmod($clockJumpFake, 0755);
$clockJumpTimedOut = false;
$clockJumpStarted = hrtime(true);
try {
    putenv('YAMPDF_WORKER=' . $clockJumpFake);
    // Let the deadline arm against real wall time, then jump on the first
    // subsequent wall-clock read, deterministically independent of startup.
    $GLOBALS['yampdfTestWallClockJumpReadsRemaining'] = 1;
    (new Client($engine, 1.0))->call([['contractVersion' => 0, 'operation' => 'render', 'html' => '<p>x</p>']]);
} catch (YamPdfException $e) {
    $clockJumpTimedOut = $e->errorCode === 'RENDER_TIMEOUT';
} finally {
    putenv('YAMPDF_WORKER');
    unset($GLOBALS['yampdfTestWallClockJumpReadsRemaining']);
}
$clockJumpElapsed = (hrtime(true) - $clockJumpStarted) / 1_000_000_000;
check($clockJumpTimedOut, 'a wall-clock jump does not disable the monotonic worker timeout');
check($clockJumpElapsed >= 0.8 && $clockJumpElapsed < 20, 'a wall-clock jump cannot expire the timeout early (' . round($clockJumpElapsed, 2) . 's)');

function timeoutChildStat(string $stat): ?array
{
    // comm is parenthesized and can contain spaces or closing parentheses.
    // After its last delimiter, state (field 3) is at index 0 and start
    // time (field 22, clock ticks since boot) is at index 19.
    $commEnd = strrpos($stat, ') ');
    if ($commEnd === false || preg_match('/^([1-9][0-9]*) \(/', $stat, $pid) !== 1) {
        return null;
    }
    $fields = explode(' ', substr($stat, $commEnd + 2));
    if (preg_match('/^[A-Za-z]$/', $fields[0]) !== 1 || !ctype_digit($fields[19] ?? '')) {
        return null;
    }
    return [(int) $pid[1], $fields[0], $fields[19]];
}

function waitForTimeoutChildExit(int $pid, string $startTime): array
{
    $proc = "/proc/$pid";
    $started = hrtime(true);
    $deadline = $started + 2_000_000_000;
    $lastState = 'unknown';
    do {
        $stat = @file_get_contents($proc . '/stat');
        if ($stat === false) {
            clearstatcache(true, $proc);
            $gone = !is_dir($proc);
            $result = $gone ? 'absent' : "unreadable stat (last state=$lastState)";
            break;
        }
        $observed = timeoutChildStat($stat);
        if ($observed === null || $observed[0] !== $pid) {
            $gone = false;
            $result = "invalid stat (last state=$lastState)";
            break;
        }
        [, $lastState, $observedStart] = $observed;
        $gone = $observedStart !== $startTime || str_contains('ZXx', $lastState);
        $result = $observedStart !== $startTime
            ? "replaced (start=$observedStart, state=$lastState)"
            : "state=$lastState";
        $remaining = $deadline - hrtime(true);
        if ($gone || $remaining <= 0) {
            break;
        }
        usleep((int) min(20_000, ceil($remaining / 1000)));
    } while (true);

    $elapsedMs = (hrtime(true) - $started) / 1_000_000;
    return [$gone, sprintf('pid=%d start=%s %s elapsed=%.1fms', $pid, $startTime, $result, $elapsedMs)];
}

// Keep a child with the same PID and start time alive through the full
// observation deadline. The finite check must reject it and report why.
$liveControl = proc_open(['sleep', '300'], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $liveControlPipes);
$liveControlPid = is_resource($liveControl) ? (int) (proc_get_status($liveControl)['pid'] ?? 0) : 0;
foreach ($liveControlPipes ?? [] as $pipe) {
    if (is_resource($pipe)) {
        fclose($pipe);
    }
}
try {
    $liveControlIdentity = null;
    $liveControlStarted = false;
    $liveControlDeadline = microtime(true) + 2.0;
    while ($liveControlPid > 0 && microtime(true) < $liveControlDeadline) {
        $liveControlIdentity = timeoutChildStat((string) @file_get_contents('/proc/' . $liveControlPid . '/stat'));
        $liveControlStarted = $liveControlIdentity !== null
            && $liveControlIdentity[0] === $liveControlPid
            && !str_contains('ZXx', $liveControlIdentity[1]);
        if ($liveControlStarted) {
            break;
        }
        usleep(20000);
    }
    check($liveControlStarted, 'the live timeout control records its running PID and start time');
    if ($liveControlStarted) {
        [, , $liveControlStart] = $liveControlIdentity;
        [$liveControlGone, $liveControlObservation] = waitForTimeoutChildExit($liveControlPid, $liveControlStart);
        $liveControlAfter = timeoutChildStat((string) @file_get_contents('/proc/' . $liveControlPid . '/stat'));
        $liveControlStillSame = $liveControlAfter !== null
            && $liveControlAfter[0] === $liveControlPid
            && $liveControlAfter[2] === $liveControlStart
            && !str_contains('ZXx', $liveControlAfter[1]);
        $observationMatches = preg_match('/^pid=' . preg_quote((string) $liveControlPid, '/') . ' start=' . preg_quote($liveControlStart, '/') . ' state=[A-Za-z] elapsed=([0-9.]+)ms$/', $liveControlObservation, $elapsedMatch) === 1;
        $liveControlElapsed = isset($elapsedMatch[1]) ? (float) $elapsedMatch[1] : 0.0;
        $liveControlRejected = !$liveControlGone
            && $liveControlStillSame
            && $observationMatches
            && $liveControlElapsed >= 1900;
        check($liveControlRejected, 'the finite child check rejects the same live identity at its deadline and reports its last state and elapsed time (' . $liveControlObservation . ')');
    }
} finally {
    if (is_resource($liveControl)) {
        proc_terminate($liveControl, SIGKILL);
        @proc_close($liveControl);
    }
}

// The worker starts a child that records its own identity before it execs
// sleep, keeping the same PID and start time.
$treeFake = $dir . '/fake-worker-with-child.sh';
file_put_contents($treeFake, <<<'SH'
#!/bin/sh
sh -c '
    IFS= read -r identity < "/proc/$$/stat" &&
        printf "%s\n" "$identity" > "$1" &&
        exec sleep 300
' sh "$0.child-stat" &
wait
SH);
chmod($treeFake, 0755);
$treeTimedOut = false;
try {
    putenv('YAMPDF_WORKER=' . $treeFake);
    $treeClient = new Client($engine, 1.0);
    $treeClient->call([['contractVersion' => 0, 'operation' => 'render', 'html' => '<p>x</p>']]);
} catch (YamPdfException $e) {
    $treeTimedOut = $e->errorCode === 'RENDER_TIMEOUT';
} finally {
    putenv('YAMPDF_WORKER');
}
check($treeTimedOut, 'the worker with a child is refused at the deadline');
$child = timeoutChildStat((string) @file_get_contents($treeFake . '.child-stat'));
$childStarted = $child !== null && !str_contains('ZXx', $child[1]);
check($childStarted, 'the worker recorded its live child PID and start time');
if ($childStarted) {
    [$childPid, , $childStart] = $child;
    [$gone, $observation] = waitForTimeoutChildExit($childPid, $childStart);
    check($gone, "the timeout kills the worker's WHOLE TREE ($observation)");
}

// A healthy call is unaffected: the timeout does not cut a render short.
$healthy = new Client($engine, 30.0);
$healthyPdf = render(['html' => '<p>timeout</p>', 'size' => 'A5'], $healthy);
check(substr($healthyPdf, 0, 5) === '%PDF-', 'a healthy call is not cut short by the timeout');

// A big job that a REAL worker reads is delivered whole: the write is
// bounded, not truncated. The bulk is a field the contract ignores, so
// what is proved is the TRANSPORT (the job crosses the pipe whole) and
// not the renderer.
$bigClient = new Client($engine, 60.0);
$bigPdf = render(['html' => '<p>x</p>', 'size' => 'A5', 'padding' => str_repeat('x', 300000)], $bigClient);
check(substr($bigPdf, 0, 5) === '%PDF-', 'a big job is delivered whole to a worker that reads it');

$endOrphans = orphanPidsForScope($engineScope);
$detail = [];
foreach ($endOrphans as $pid) {
    $stat = @file_get_contents("/proc/$pid/stat");
    $state = $stat ? substr($stat, strpos($stat, ')') + 2, 1) : '?';
    $comm = trim((string) @file_get_contents("/proc/$pid/comm"));
    $exe = @readlink("/proc/$pid/exe");
    $detail[] = "{$pid}:{$state}:{$comm}:" . var_export($exe, true);
}
check(count($endOrphans) === 0, 'zero orphan engines at end' . (count($endOrphans) ? ' (found ' . implode(' | ', $detail) . ')' : ''));

// The shared error table (docs/planning/03-api-contract.md): the same
// failure carries the same code in EVERY language. The rows below are the
// SAME rows, with the SAME names, that bindings/ts/test/errors.spec.ts and
// bindings/python/tests/test_errors.py prove. The names are the join:
// 'timeout', 'cannot-be-started' and 'failed-after-start' mean the same
// failure in all three languages.
//
// The codes a caller may rely on are the core's own
// (core/src/contract/errors_constant.rs, classify_engine_failure).
$declaredCodes = [
    'INVALID_INPUT', 'UNSUPPORTED_PLATFORM', 'UNSUPPORTED_CAPABILITY',
    'ENGINE_UNAVAILABLE', 'ENGINE_VERSION_MISMATCH', 'SECURITY_POLICY',
    'RESOURCE_MISSING', 'COMPILE_FAILED', 'RENDER_TIMEOUT', 'OVERFLOW',
    'PDF_INVALID', 'CANCELLED', 'IO_ERROR',
];

// A worker that sleeps: the timeout is REAL, not simulated. The binding
// kills the worker and the tree it spawned when the deadline expires.
//
// The Client reads YAMPDF_WORKER in its CONSTRUCTOR, so a fresh client is
// built for every case: reusing one would keep the FIRST worker and every
// row would prove the same thing.
$sleepWorker = $dir . '/sleeping-worker';
file_put_contents($sleepWorker, "#!/bin/sh\nsleep 30\n");
chmod($sleepWorker, 0755);
putenv('YAMPDF_WORKER=' . $sleepWorker);
$timeoutClient = new Client(null, 0.5);
try {
    render(['html' => '<p>x</p>', 'size' => 'A5'], $timeoutClient);
    check(false, 'timeout -> RENDER_TIMEOUT');
} catch (YamPdfException $e) {
    check($e->errorCode === 'RENDER_TIMEOUT',
        'timeout -> RENDER_TIMEOUT (got ' . $e->errorCode . ')');
    check(in_array($e->errorCode, $declaredCodes, true),
        'RENDER_TIMEOUT is a code the contract declares');
    check($e->operation === 'worker', 'the operation is never lost');
}

// A worker that cannot be STARTED. The core's own rule maps a spawn
// failure to ENGINE_UNAVAILABLE, and TypeScript and Python answer that
// way for this very failure — so the code must be EXACTLY that one.
//
// PHP observes this failure at the RESOLUTION step, not at the spawn:
// proc_open returns a resource even for a file that cannot be executed
// (the shell reports it and the child exits 126), so the only way the
// binding can see "there is no worker to run" is when it resolves none.
// The proof puts the REAL Client class in a tree that has no worker in it
// — the Client derives its root from where the file lives — and lets the
// real constructor decide.
$probeRoot = $dir . '/no-worker-tree';
$probeSources = $probeRoot . '/bindings/php/src';
mkdir($probeSources, 0755, true);
foreach (glob(__DIR__ . '/../src/*.php') ?: [] as $source) {
    if (!copy($source, $probeSources . '/' . basename($source))) {
        throw new RuntimeException('Cannot stage PHP SDK file ' . basename($source));
    }
}
file_put_contents($probeRoot . '/probe.php', <<<'PROBE'
<?php
declare(strict_types=1);
require __DIR__ . '/bindings/php/src/Client.php';
try {
    new YamPdf\Client(null, 1.0);
    echo 'NO-CODE';
} catch (YamPdf\YamPdfException $e) {
    echo $e->errorCode;
}
PROBE
);
// The probe must not find a worker through the environment either.
$workerEnv = getenv('YAMPDF_WORKER');
putenv('YAMPDF_WORKER=' . $dir . '/no-such-worker');
function probeWorkerCode(string $script): string
{
    $probeProc = proc_open([PHP_BINARY, $script], [1 => ['pipe', 'w'], 2 => ['redirect', 1]], $probePipes);
    if (!is_resource($probeProc)) {
        check(false, 'start the worker resolution probe');
        return 'NO-CODE';
    }
    $code = trim((string) stream_get_contents($probePipes[1], 4096));
    fclose($probePipes[1]);
    $exitCode = proc_close($probeProc);
    check($exitCode === 0, "worker resolution probe exits normally ($exitCode): $code");
    return $exitCode === 0 ? $code : 'NO-CODE';
}

try {
    $probeCode = probeWorkerCode($probeRoot . '/probe.php');
    check($probeCode === 'ENGINE_UNAVAILABLE',
        'cannot-be-started -> ENGINE_UNAVAILABLE (got ' . $probeCode . ')');
    check(in_array($probeCode, $declaredCodes, true),
        'ENGINE_UNAVAILABLE is a code the contract declares');

    file_put_contents($probeRoot . '/yampdf-worker', "#!/bin/sh\nexit 0\n");
    chmod($probeRoot . '/yampdf-worker', 0755);
    check(probeWorkerCode($probeRoot . '/probe.php') === 'ENGINE_UNAVAILABLE',
        'invalid explicit worker override cannot select the packaged fallback');
} finally {
    if ($workerEnv === false) { putenv('YAMPDF_WORKER'); } else { putenv('YAMPDF_WORKER=' . $workerEnv); }
}

// The probe tree is deeper than the suite's own cleanup reaches, so it is
// removed here: a test that leaves files behind is a test that makes the
// NEXT run see the previous one.
$removeTree = function (string $path) use (&$removeTree): void {
    if (!is_dir($path)) { if (is_file($path)) { @unlink($path); } return; }
    foreach (glob($path . '/*') ?: [] as $entry) { $removeTree($entry); }
    @rmdir($path);
};
$removeTree($probeRoot);

// A relative worker override belongs to the caller, even when the worker
// starts with the repository or package as its working directory.
$relativeWorker = $dir . '/worker [local]';
file_put_contents($relativeWorker, "#!/bin/sh\necho reached-relative-worker >&2\nexit 127\n");
chmod($relativeWorker, 0755);
$originalDirectory = getcwd();
try {
    chdir($dir);
    putenv('YAMPDF_WORKER=' . basename($relativeWorker));
    $relativeClient = new Client(null, 5.0);
    chdir((string) $originalDirectory);
    try {
        $relativeClient->call([['operation' => 'inspect']]);
        check(false, 'relative worker runs after the caller changes directory');
    } catch (YamPdfException $e) {
        check($e->errorCode === 'IO_ERROR' && str_contains($e->getMessage(), 'worker exit 127: reached-relative-worker'),
            'relative worker runs after the caller changes directory, and worker exit 127 is IO_ERROR');
    }

    $missingInterpreter = $dir . '/worker-with-missing-interpreter';
    file_put_contents($missingInterpreter, "#!/missing-yampdf-interpreter\nexit 0\n");
    chmod($missingInterpreter, 0755);
    putenv('YAMPDF_WORKER=' . $missingInterpreter);
    try {
        (new Client(null, 5.0))->call([['operation' => 'inspect']]);
        check(false, 'an executable whose interpreter is missing cannot be started');
    } catch (YamPdfException $e) {
        check($e->errorCode === 'ENGINE_UNAVAILABLE',
            'an executable whose interpreter is missing cannot be started');
    }
} finally {
    chdir((string) $originalDirectory);
    if ($workerEnv === false) { putenv('YAMPDF_WORKER'); } else { putenv('YAMPDF_WORKER=' . $workerEnv); }
}

// Delete only this run's test tree, with child entries before their parents.
$entries = new \RecursiveIteratorIterator(
    new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS),
    \RecursiveIteratorIterator::CHILD_FIRST
);
foreach ($entries as $entry) {
    $path = $entry->getPathname();
    if ($entry->isLink() || !$entry->isDir()) {
        unlink($path);
    } else {
        rmdir($path);
    }
}
check(rmdir($dir), 'contract scratch tree removed');

require_once __DIR__ . '/signature-signing.php';

$provisioning = proc_open([PHP_BINARY, __DIR__ . '/worker-provision.php'], [STDIN, STDOUT, STDERR], $provisioningPipes);
check(is_resource($provisioning) && proc_close($provisioning) === 0, 'installed worker provisioning contract passes');

echo $failures === 0 ? "ALL PASS\n" : "{$failures} FAILURES\n";
exit($failures === 0 ? 0 : 1);
