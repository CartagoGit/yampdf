<?php
// YamPdf PHP consumption smoke via the private worker (proc_open).
// NECESSITY EXCEPTION (policy §3.1): this file is PHP on purpose — it exercises
// the PHP runtime as a consumer, which TypeScript cannot do.
// NOT production: no Composer package, no global CLI, no service. The worker
// is spawned per job with explicit stdio pipes; stdout carries only PDF bytes.
// Run: bun tools/scripts/toolbox/toolbox.script.ts run php tools/scripts/spike/smoke-php.php
$root = dirname(__DIR__, 3);
$worker = $root . '/tools/scripts/spike/worker.script.ts';
$html = $root . '/.cache/yampdf/spike/label.html';
if (!file_exists($html)) { fwrite(STDERR, "run bun tools/scripts/spike/render.script.ts first\n"); exit(2); }

$job = json_encode(['htmlPath' => $html, 'preferCssPageSize' => true, 'js' => false]);
// The toolbox image has node; the worker is TS. Bun is not in the toolbox yet,
// so the PHP smoke runs the worker through node --experimental-strip-types.
$cmd = sprintf('node --experimental-strip-types %s', escapeshellarg($worker));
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