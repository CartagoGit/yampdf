<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/functions.php';

$dir = sys_get_temp_dir() . '/yampdf-sign-adapter-' . bin2hex(random_bytes(6));
if (!mkdir($dir, 0700)) { throw new RuntimeException('could not create test directory'); }
$worker = $dir . '/fake-worker.php';
$capture = $dir . '/request.json';
$cwdCapture = $dir . '/cwd.txt';
$envCapture = $dir . '/env.json';
$workerSource = <<<'PHPWORKER'
#!/usr/bin/env php
<?php
$line = fgets(STDIN);
file_put_contents(__CAPTURE__, $line === false ? '' : $line);
file_put_contents(__CWD_CAPTURE__, getcwd());
$keys = ['YAMPDF_TEST_UNRELATED_PARENT', 'NODE_OPTIONS', 'GITHUB_TOKEN', 'PATH', 'YAMPDF_SIGNER_CONFIG', 'YAMPDF_OFFLINE'];
$observed = [];
foreach ($keys as $key) {
    $observed[$key] = getenv($key) !== false;
}
file_put_contents(__ENV_CAPTURE__, json_encode($observed, JSON_THROW_ON_ERROR));
$job = json_decode((string) $line, true, 512, JSON_THROW_ON_ERROR);
if (($job['signerAlias'] ?? null) === 'missing') {
    $header = ['ok' => false, 'code' => 'SECURITY_POLICY', 'operation' => 'signPdf', 'message' => 'signer alias is not authorized', 'payloadLength' => 0];
    $payload = '';
} else {
    $payload = '%PDF-signed';
    $header = ['ok' => true, 'kind' => 'pdf', 'payloadLength' => strlen($payload)];
}
$encoded = json_encode($header, JSON_THROW_ON_ERROR);
fwrite(STDOUT, pack('N', strlen($encoded)) . $encoded . $payload);
PHPWORKER;
file_put_contents($worker, strtr($workerSource, [
    '__CAPTURE__' => var_export($capture, true),
    '__CWD_CAPTURE__' => var_export($cwdCapture, true),
    '__ENV_CAPTURE__' => var_export($envCapture, true),
]));
chmod($worker, 0700);
$environment = [
    'YAMPDF_WORKER' => $worker,
    'YAMPDF_SIGNER_CONFIG' => '/synthetic/config.json',
    'YAMPDF_TEST_UNRELATED_PARENT' => 'synthetic-marker',
    'NODE_OPTIONS' => 'synthetic-marker',
    'GITHUB_TOKEN' => 'synthetic-marker',
    'YAMPDF_OFFLINE' => '1',
];
$previous = [];
foreach ($environment as $key => $value) {
    $previous[$key] = getenv($key);
    putenv($key . '=' . $value);
}
try {
    $client = new \YamPdf\Client();
    $signed = \YamPdf\signPdf('source.pdf', 'operator', 'approval', 'product', 'signed.pdf', true, $client);
    if ($signed !== '%PDF-signed') { throw new RuntimeException('signPdf did not return PDF bytes'); }
    $pathJob = json_decode((string) file_get_contents($capture), true, 512, JSON_THROW_ON_ERROR);
    if (($pathJob['operation'] ?? null) !== 'signPdf' || ($pathJob['inputs'] ?? null) !== ['source.pdf']
        || ($pathJob['signerAlias'] ?? null) !== 'operator' || ($pathJob['certifierAlias'] ?? null) !== 'product'
        || ($pathJob['outputPath'] ?? null) !== 'signed.pdf' || ($pathJob['overwrite'] ?? null) !== true) {
        throw new RuntimeException('path signing request did not preserve the alias-only contract');
    }

    $signed = \YamPdf\signPdfBytes('%PDF', 'operator', outputPath: 'signed-bytes.pdf', client: $client);
    if ((string) file_get_contents($cwdCapture) !== getcwd()) { throw new RuntimeException('bytes output path did not use the caller working directory'); }
    if ($signed !== '%PDF-signed') { throw new RuntimeException('signPdfBytes did not return PDF bytes'); }
    $byteJob = json_decode((string) file_get_contents($capture), true, 512, JSON_THROW_ON_ERROR);
    if (($byteJob['bytesBase64'] ?? null) !== base64_encode('%PDF') || ($byteJob['outputPath'] ?? null) !== 'signed-bytes.pdf' || ($byteJob['overwrite'] ?? null) !== false || isset($byteJob['privateKey'], $byteJob['configPath'])) {
        throw new RuntimeException('byte signing request leaked configuration or lost the PDF bytes');
    }

    $observed = json_decode((string) file_get_contents($envCapture), true, 512, JSON_THROW_ON_ERROR);
    if ($observed !== [
        'YAMPDF_TEST_UNRELATED_PARENT' => false, 'NODE_OPTIONS' => false, 'GITHUB_TOKEN' => false,
        'PATH' => true, 'YAMPDF_SIGNER_CONFIG' => true, 'YAMPDF_OFFLINE' => true,
    ]) {
        throw new RuntimeException('worker environment did not preserve the signing allowlist');
    }
    \YamPdf\renderJob(['contractVersion' => 0, 'operation' => 'render', 'content' => ['operation' => 'signPdf']], $client);
    $observed = json_decode((string) file_get_contents($envCapture), true, 512, JSON_THROW_ON_ERROR);
    if ($observed['YAMPDF_SIGNER_CONFIG'] !== false) {
        throw new RuntimeException('nested signing data exposed signer configuration');
    }

    $operations = json_decode(
        (string) file_get_contents(__DIR__ . '/../../../core/contract/fixtures/render-job-operations.json'),
        true,
        512,
        JSON_THROW_ON_ERROR,
    );
    unlink($capture);
    foreach ($operations['invalid'] as $job) {
        try {
            \YamPdf\renderJob($job, $client);
            throw new RuntimeException('invalid renderJob operation reached worker transport');
        } catch (\YamPdf\YamPdfException $error) {
            if ($error->errorCode !== 'INVALID_INPUT') { throw $error; }
        }
        if (is_file($capture)) { throw new RuntimeException('invalid renderJob operation contacted worker'); }
    }
    putenv('YAMPDF_WORKER=' . $dir . '/missing-worker');
    try {
        \YamPdf\renderJob(['contractVersion' => 0]);
        throw new RuntimeException('missing renderJob operation was accepted');
    } catch (\YamPdf\YamPdfException $error) {
        if ($error->errorCode !== 'INVALID_INPUT') { throw $error; }
    } finally {
        putenv('YAMPDF_WORKER=' . $worker);
    }
    foreach ($operations['valid'] as $job) {
        $pdf = \YamPdf\renderJob($job, $client);
        $captured = json_decode((string) file_get_contents($capture), true, 512, JSON_THROW_ON_ERROR);
        if ($pdf !== '%PDF-signed' || $captured !== $job) {
            throw new RuntimeException('renderJob did not preserve the neutral request and return PDF bytes');
        }
    }

    try {
        \YamPdf\signPdf('source.pdf', 'missing', client: new \YamPdf\Client());
        throw new RuntimeException('unauthorized alias was accepted');
    } catch (\YamPdf\YamPdfException $error) {
        if ($error->errorCode !== 'SECURITY_POLICY' || $error->operation !== 'signPdf') { throw $error; }
    }
    echo "signature signing adapter contract passed\n";
} finally {
    foreach ($previous as $name => $value) {
        putenv($value === false ? $name : $name . '=' . $value);
    }
    @unlink($worker);
    @unlink($capture);
    @unlink($cwdCapture);
    @unlink($envCapture);
    @rmdir($dir);
}
