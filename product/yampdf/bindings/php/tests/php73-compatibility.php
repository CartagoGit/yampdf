<?php

declare(strict_types=1);

$source = dirname(__DIR__) . '/src';
$syntax = [];
foreach (glob($source . '/*.php') as $path) {
    try {
        token_get_all(file_get_contents($path), TOKEN_PARSE);
        $syntax[basename($path)] = true;
    } catch (ParseError $error) {
        $syntax[basename($path)] = false;
    }
}

// The child uses only core functions because -n disables extension loading.
$child = 'echo base64_encode($argv[1]), ":", base64_encode(stream_get_contents(STDIN));';
$argument = 'direct argv test';
$payload = "YamPdf legacy runtime probe\0\n";
$process = false;
$processError = null;
set_error_handler(static function (int $severity, string $message) use (&$processError): bool {
    $processError = $message;
    return true;
});
try {
    $process = proc_open([PHP_BINARY, '-n', '-r', $child, '--', $argument], [
        0 => ['pipe', 'r'],
        1 => ['pipe', 'w'],
        2 => ['pipe', 'w'],
    ], $pipes);
} catch (TypeError $error) {
    $processError = $error->getMessage();
} finally {
    restore_error_handler();
}

$directArgv = is_resource($process);
$roundTrip = false;
$childStatus = null;
$childError = null;
if ($directArgv) {
    $sent = fwrite($pipes[0], $payload);
    fclose($pipes[0]);
    $result = stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    $childError = stream_get_contents($pipes[2]);
    fclose($pipes[2]);
    $childStatus = proc_close($process);
    $roundTrip = $childStatus === 0 && $sent === strlen($payload)
        && $result === base64_encode($argument) . ':' . base64_encode($payload);
}

$monotonicClock = function_exists('hrtime');
$jsonExceptionMode = defined('JSON_THROW_ON_ERROR');
$syntaxAccepted = $syntax !== [] && !in_array(false, $syntax, true);
echo json_encode([
    'schemaVersion' => 1,
    'phpVersion' => PHP_VERSION,
    'osFamily' => PHP_OS_FAMILY,
    'directArgv' => $directArgv,
    'argumentAndPayloadRoundTrip' => $roundTrip,
    'processError' => $processError,
    'childStatus' => $childStatus,
    'childError' => $childError,
    'sdkSyntaxAccepted' => $syntaxAccepted,
    'sdkFiles' => $syntax,
    'monotonicClock' => $monotonicClock,
    'jsonExceptionMode' => $jsonExceptionMode,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . PHP_EOL;

// This is a comparison probe. It does not initialize or provision a YamPdf worker.
$expectedFloor = PHP_VERSION_ID >= 70400;
exit($monotonicClock && $jsonExceptionMode
    && $directArgv === $expectedFloor && $roundTrip === $expectedFloor && $syntaxAccepted === $expectedFloor ? 0 : 1);
