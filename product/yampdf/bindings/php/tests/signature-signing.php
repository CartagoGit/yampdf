<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/functions.php';

$dir = sys_get_temp_dir() . '/yampdf-sign-adapter-' . bin2hex(random_bytes(6));
if (!mkdir($dir, 0700)) { throw new RuntimeException('could not create test directory'); }
$worker = $dir . '/fake-worker.php';
$capture = $dir . '/request.json';
$cwdCapture = $dir . '/cwd.txt';
file_put_contents($worker, <<<'PHPWORKER'
#!/usr/bin/env php
<?php
$line = fgets(STDIN);
file_put_contents(getenv('YAMPDF_CAPTURE'), $line === false ? '' : $line);
file_put_contents(getenv('YAMPDF_CWD_CAPTURE'), getcwd());
if (getenv('YAMPDF_FAKE_FAILURE') === '1') {
    $header = ['ok' => false, 'code' => 'SECURITY_POLICY', 'operation' => 'signPdf', 'message' => 'signer alias is not authorized', 'payloadLength' => 0];
    $payload = '';
} else {
    $payload = '%PDF-signed';
    $header = ['ok' => true, 'kind' => 'pdf', 'payloadLength' => strlen($payload)];
}
$encoded = json_encode($header, JSON_THROW_ON_ERROR);
fwrite(STDOUT, pack('N', strlen($encoded)) . $encoded . $payload);
PHPWORKER
);
chmod($worker, 0700);
$oldWorker = getenv('YAMPDF_WORKER');
$oldCapture = getenv('YAMPDF_CAPTURE');
$oldFailure = getenv('YAMPDF_FAKE_FAILURE');
$oldCwdCapture = getenv('YAMPDF_CWD_CAPTURE');
putenv('YAMPDF_WORKER=' . $worker);
putenv('YAMPDF_CAPTURE=' . $capture);
putenv('YAMPDF_CWD_CAPTURE=' . $cwdCapture);
putenv('YAMPDF_FAKE_FAILURE');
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

    putenv('YAMPDF_FAKE_FAILURE=1');
    try {
        \YamPdf\signPdf('source.pdf', 'missing', client: new \YamPdf\Client());
        throw new RuntimeException('unauthorized alias was accepted');
    } catch (\YamPdf\YamPdfException $error) {
        if ($error->errorCode !== 'SECURITY_POLICY' || $error->operation !== 'signPdf') { throw $error; }
    }
    echo "signature signing adapter contract passed\n";
} finally {
    foreach (['YAMPDF_WORKER' => $oldWorker, 'YAMPDF_CAPTURE' => $oldCapture, 'YAMPDF_FAKE_FAILURE' => $oldFailure, 'YAMPDF_CWD_CAPTURE' => $oldCwdCapture] as $name => $value) {
        putenv($value === false ? $name : $name . '=' . $value);
    }
    @unlink($worker);
    @unlink($capture);
    @unlink($cwdCapture);
    @rmdir($dir);
}
