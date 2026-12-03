<?php
// YamPdf S0 spike — PHP consumption smoke via the private worker (proc_open).
// NOT production: no Composer package, no global CLI, no service. The worker
// is spawned per job with explicit stdio pipes; stdout carries only PDF bytes.
// Run inside the toolbox: php spike/smoke-php.php
$root = dirname(__DIR__);
$worker = $root . '/spike/worker.mjs';
$html = $root . '/.cache/yampdf/spike/label.html';
if (!file_exists($html)) { fwrite(STDERR, "run node spike/render.mjs first\n"); exit(2); }

$job = json_encode(['htmlPath' => $html, 'preferCssPageSize' => true, 'js' => false]);
$cmd = sprintf('node %s', escapeshellarg($worker));
$spec = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
$t0 = microtime(true);
$proc = proc_open($cmd, $spec, $pipes, $root);
if (!is_resource($proc)) { fwrite(STDERR, "ENGINE_UNAVAILABLE: proc_open failed\n"); exit(1); }
fwrite($pipes[0], $job); fclose($pipes[0]);
$pdf = stream_get_contents($pipes[1]); fclose($pipes[1]);
$err = stream_get_contents($pipes[2]); fclose($pipes[2]);
$status = proc_close($proc);
$ms = round((microtime(true) - $t0) * 1000);
if ($status !== 0 || substr($pdf, 0, 5) !== '%PDF-') {
    fwrite(STDERR, "worker failed ($status): $err\n"); exit(1);
}
$out = $root . '/.cache/yampdf/spike/php-smoke.pdf';
file_put_contents($out, $pdf);
echo json_encode(['ok' => true, 'bytes' => strlen($pdf), 'ms' => $ms, 'out' => $out, 'php' => PHP_VERSION]) . "\n";