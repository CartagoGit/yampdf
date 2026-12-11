<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/functions.php';

$product = dirname(__DIR__, 3);
$fixtures = $product . '/core/tests/fixtures/signatures';
$pdfPath = $fixtures . '/certification.pdf';
$root = file_get_contents($fixtures . '/operator-root.pem');
if (!is_string($root)) { throw new RuntimeException('fixture root unavailable'); }
$client = new \YamPdf\Client();
$callerDirectory = getcwd();
if (!is_string($callerDirectory) || !chdir($fixtures)) { throw new RuntimeException('fixture directory unavailable'); }
try {
    $pathResult = \YamPdf\verifySignatures(basename($pdfPath), [$root], $client);
} finally {
    chdir($callerDirectory);
}
$bytes = file_get_contents($pdfPath);
if (!is_string($bytes)) { throw new RuntimeException('fixture PDF unavailable'); }
$byteResult = \YamPdf\verifySignaturesBytes($bytes, [$root], $client);
if ($pathResult !== $byteResult || count($pathResult['signatures']) !== 1) {
    throw new RuntimeException('path and byte verification differed');
}
$signature = $pathResult['signatures'][0];
if ($signature['signedRevisionBytes'] !== strlen($bytes)
    || $signature['coversCurrentRevision'] !== true
    || $signature['cryptographicallyValid'] !== true
    || $signature['trustedChain'] !== true
    || !preg_match('/^[a-f0-9]{64}$/', $signature['signerCertificateFingerprintsSha256'][0] ?? '')) {
    throw new RuntimeException('verified signature report did not match expected typed contract');
}
foreach ([array_fill(0, 17, 'x'), [str_repeat('x', 65537)]] as $invalidRoots) {
    try {
        \YamPdf\verifySignatures($pdfPath, $invalidRoots, $client);
        throw new RuntimeException('over-limit trust anchors were accepted');
    } catch (\YamPdf\YamPdfException $error) {
        if ($error->errorCode !== 'INVALID_INPUT') { throw $error; }
    }
}
echo "signature path/bytes parity passed\n";
