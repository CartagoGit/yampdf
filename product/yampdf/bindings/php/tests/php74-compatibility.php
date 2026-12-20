<?php
declare(strict_types=1);

// Side-effect-free compatibility gate. It audits the shipped PHP source and
// manifests without launching a worker, touching a cache, or making a network
// request. Runtime execution remains a separate matrix concern.

function check(bool $condition, string $message): void
{
    if (!$condition) {
        fwrite(STDERR, "FAIL: {$message}\n");
        exit(1);
    }
    echo "ok {$message}\n";
}

$root = dirname(__DIR__, 5);
$source = $root . '/product/yampdf/bindings/php/src';
$files = ['Client.php', 'WorkerProvisionService.php', 'functions.php'];
$contents = '';
foreach ($files as $file) {
    $path = $source . '/' . $file;
    check(is_file($path), "PHP source exists: {$file}");
    $contents .= file_get_contents($path) . "\n";
}

check(strpos($contents, 'match (') === false, 'SDK source does not use PHP 8 match expressions');
check(preg_match('/\bmixed\s+\$/', $contents) !== 1, 'SDK source does not use PHP 8 mixed parameter types');
check(preg_match('/\b(?:string|int|float|bool|array)\s*\|\s*\w+/', $contents) !== 1, 'SDK source does not use PHP 8 union types');
check(preg_match('/function\s+__construct\s*\(\s*(?:public|private|protected)\b/', $contents) !== 1, 'SDK source does not use constructor property promotion');
check(strpos($contents, 'workingDirectory:') === false, 'SDK source does not use PHP 8 named arguments');
check(strpos($contents, 'proc_open(') !== false && strpos($contents, '$cmd = [$worker]') !== false, 'worker launch remains argv-array based');
check(strpos($contents, 'YAMPDF_WORKER') !== false && strpos($contents, 'is_executable') !== false, 'explicit worker validation remains enabled');
check(strpos($contents, 'hash_equals') !== false && strpos($contents, 'isVerifiedWorker') !== false, 'worker integrity verification remains enabled');

foreach ([$root . '/composer.json', $root . '/product/yampdf/bindings/php/composer.json'] as $manifestPath) {
    $manifest = json_decode((string) file_get_contents($manifestPath), true);
    check(is_array($manifest), 'Composer manifest is valid JSON');
    check(($manifest['require']['php'] ?? null) === '>=7.4', 'Composer manifest declares PHP >=7.4 without an upper bound');
}

check(version_compare(PHP_VERSION, '7.4.0', '>='), 'running PHP is at least the declared 7.4 syntax floor');
echo "PHP 7.4 compatibility probe passed; this probe is not a hosted runtime certification.\n";
