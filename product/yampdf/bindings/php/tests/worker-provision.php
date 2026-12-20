<?php
declare(strict_types=1);

// Necessity: standalone PHP worker provisioning contract; no PHPUnit or network fixture is required.

namespace YamPdf;

if (in_array(($argv[1] ?? ''), ['--composer-fixture', '--composer-custom-vendor-fixture', '--composer-legacy-fixture', '--development-fixture'], true)) {
    if (($argv[1] ?? '') === '--composer-custom-vendor-fixture') require_once $argv[3];
    $sourceDirectory = $argv[2] . '/product/yampdf/bindings/php/src';
    require_once $sourceDirectory . '/Client.php';
    $client = new Client();
    $worker = new \ReflectionProperty(Client::class, 'worker');
    $development = new \ReflectionProperty(Client::class, 'developmentCheckout');
    $environment = new \ReflectionMethod(Client::class, 'workerEnvironment');
    $env = $environment->invoke($client, [], null);
    $isDevelopment = ($argv[1] ?? '') === '--development-fixture';
    putenv('YAMPDF_HOME');
    $relativeEnvironment = $environment->invoke($client, [], '.');
    if (array_key_exists('YAMPDF_HOME', $relativeEnvironment) !== $isDevelopment) {
        fwrite(STDERR, "Only a source checkout may synthesize the engine home.\n");
        exit(1);
    }
    if (!$isDevelopment && $worker->getValue($client) !== null) {
        fwrite(STDERR, "Client construction resolved an installed worker before any call.\n");
        exit(1);
    }
    $workerForCall = new \ReflectionMethod(Client::class, 'workerForCall');
    $workingDirectory = new \ReflectionProperty(Client::class, 'workingDirectory');
    if ($workerForCall->invoke($client) !== getenv('YAMPDF_EXPECTED_CACHED_WORKER')
        || $development->getValue($client) !== $isDevelopment
        || $workingDirectory->getValue($client) !== getenv('YAMPDF_EXPECTED_WORKING_DIRECTORY')
        || array_key_exists('YAMPDF_TEST_ENGINE_SCOPE', $env) === !$isDevelopment) {
        fwrite(STDERR, "PHP fixture resolved an unexpected worker or environment policy.\n");
        exit(1);
    }
    if ($isDevelopment) echo "ok development checkout keeps its local worker and development environment\n";
    elseif (($argv[1] ?? '') === '--composer-custom-vendor-fixture') echo "ok Composer InstalledVersions keeps custom vendor-dir source out of development mode\n";
    elseif (($argv[1] ?? '') === '--composer-legacy-fixture') echo "ok Composer autoload files identify a custom vendor-dir without InstalledVersions\n";
    else echo "ok Packagist VCS clone uses its pinned offline worker and caller environment\n";
    exit(0);
}

require_once __DIR__ . '/../src/functions.php';

$failures = 0;
function check(bool $condition, string $name): void
{
    global $failures;
    if ($condition) { echo "ok   {$name}\n"; } else { $failures++; echo "FAIL {$name}\n"; }
}

function expectFailure(callable $action, string $message): bool
{
    try { $action(); } catch (\Throwable $error) { return str_contains($error->getMessage(), $message); }
    return false;
}

$sourceManifestPath = __DIR__ . '/../src/worker-assets.json';
$manifestBytes = file_get_contents($sourceManifestPath);
$manifest = json_decode((string)$manifestBytes, true, 32, JSON_THROW_ON_ERROR);
$resolveManifest = new \ReflectionMethod(WorkerProvisionService::class, 'resolveManifest');
/** Standalone integrity follows the admitted source and immutable qualification, never a second release pin. */
function verifySourceManifest(string $bytes, array $qualifications): void
{
    $source = json_decode($bytes, true, 32, JSON_THROW_ON_ERROR);
    $validate = new \ReflectionMethod(WorkerProvisionService::class, 'validateManifest');
    $validate->invoke(null, $source);
    if ($source['coreVersion'] !== VersionConstant::CORE_VERSION) {
        throw new \RuntimeException('Source manifest targets a different current core version.');
    }
    if (!array_key_exists(VersionConstant::BINDING_VERSION, $qualifications)) return;
    $proof = $qualifications[VersionConstant::BINDING_VERSION];
    if (!is_array($proof) || ($proof['schemaVersion'] ?? null) !== 1
        || ($proof['kind'] ?? null) !== 'php-installed-default-render'
        || ($proof['component'] ?? null) !== VersionConstant::BINDING
        || ($proof['version'] ?? null) !== VersionConstant::BINDING_VERSION
        || !is_string($proof['workerManifestSha256'] ?? null)
        || preg_match('/^[a-f0-9]{64}$/D', $proof['workerManifestSha256']) !== 1
        || !hash_equals($proof['workerManifestSha256'], hash('sha256', $bytes))) {
        throw new \RuntimeException('Source manifest differs from its immutable PHP qualification.');
    }
}

$ledger = json_decode((string)file_get_contents(dirname(__DIR__, 5) . '/releases/state.json'), true, 64, JSON_THROW_ON_ERROR);
$qualifications = $ledger['composerAliasQualifications']['php']['versions'] ?? [];
verifySourceManifest((string)$manifestBytes, $qualifications);
check(true, 'source worker manifest has canonical schema and current core identity, with exact qualified bytes when available');
verifySourceManifest((string)$manifestBytes, []);
check(true, 'unqualified candidate still validates canonical manifest schema and current core identity');
$syntheticQualification = [VersionConstant::BINDING_VERSION => [
    'schemaVersion' => 1, 'kind' => 'php-installed-default-render', 'component' => VersionConstant::BINDING,
    'version' => VersionConstant::BINDING_VERSION, 'workerManifestSha256' => hash('sha256', (string)$manifestBytes),
]];
check(expectFailure(static fn () => verifySourceManifest((string)$manifestBytes . "\n", $syntheticQualification), 'immutable PHP qualification'), 'qualified manifest rejects any changed source bytes');
$invalidQualification = $syntheticQualification;
$invalidQualification[VersionConstant::BINDING_VERSION]['schemaVersion'] = 0;
check(expectFailure(static fn () => verifySourceManifest((string)$manifestBytes, $invalidQualification), 'immutable PHP qualification'), 'available malformed qualification cannot become an unqualified fallback');
$invalidSource = $manifest;
$invalidSource['revision'] = 'invalid';
check(expectFailure(static fn () => verifySourceManifest(json_encode($invalidSource, JSON_THROW_ON_ERROR), []), 'unsupported schema or identity'), 'unqualified candidate rejects malformed source identity');

$targets = [
    ['Linux', 'x86_64', 'glibc', 'linux-x64-glibc'], ['Linux', 'aarch64', 'musl', 'linux-arm64-musl'],
    ['Darwin', 'arm64', null, 'macos-arm64'], ['Windows', 'AMD64', null, 'windows-x64'],
    ['Plan9', 'x86_64', null, null], ['Linux', 'riscv64', 'glibc', null], ['Linux', 'x86_64', 'unknown', null],
];
foreach ($targets as [$os, $arch, $libc, $expected]) {
    check(WorkerProvisionService::targetForRuntime($os, $arch, $libc) === $expected, "target mapping {$os}/{$arch}/" . ($libc ?? 'n/a'));
}

$root = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'yampdf-worker-provision-' . getmypid() . '-' . bin2hex(random_bytes(6));
$cache = $root . '/cache';
$target = WorkerProvisionService::targetForRuntime();
$assetIndex = null;
foreach ($manifest['assets'] as $index => $asset) if ($asset['target'] === $target) $assetIndex = $index;
$fakeBytes = "synthetic verified worker fixture\n";
$manifest['assets'][$assetIndex]['bytes'] = strlen($fakeBytes);
$manifest['assets'][$assetIndex]['sha256'] = hash('sha256', $fakeBytes);
$asset = $manifest['assets'][$assetIndex];
$workerPath = $cache . '/' . $manifest['releaseTag'] . '/' . $asset['sha256'] . '/' . $asset['filename'];
mkdir(dirname($workerPath), 0700, true);
file_put_contents($workerPath, $fakeBytes);
if (PHP_OS_FAMILY !== 'Windows') chmod($workerPath, 0700);

$resolved = $resolveManifest->invoke(null, $cache, true, $manifest);
check($resolved === $workerPath && is_executable($resolved), 'offline warm cache accepts only a verified exact worker');
file_put_contents($workerPath, 'corrupt');
check(expectFailure(static fn () => $resolveManifest->invoke(null, $cache, true, $manifest), 'absent from the offline cache'), 'corrupt cache is removed and an offline miss fails closed without network');
check(!file_exists($workerPath), 'corrupt worker bytes are never retained');

$lockCache = $root . '/locked-cache';
mkdir($lockCache . '/.locks', 0700, true);
$lockFile = $lockCache . '/.locks/' . hash('sha256', $manifest['releaseTag'] . "\0" . $target) . '.lock';
$heldLock = fopen($lockFile, 'c');
flock($heldLock, LOCK_EX | LOCK_NB);
$started = hrtime(true);
check(expectFailure(static fn () => $resolveManifest->invoke(null, $lockCache, true, $manifest, 0.1), 'lock exceeded its deadline')
    && (hrtime(true) - $started) < 1_000_000_000, 'cache lock acquisition has a bounded monotonic deadline');
flock($heldLock, LOCK_UN);
fclose($heldLock);

$symlinkCache = $root . '/symlink-cache';
mkdir($symlinkCache, 0700, true);
mkdir($root . '/outside', 0700, true);
symlink($root . '/outside', $symlinkCache . '/.locks');
check(expectFailure(static fn () => $resolveManifest->invoke(null, $symlinkCache, true, $manifest), 'symbolic link')
    && !file_exists($root . '/outside/' . hash('sha256', $manifest['releaseTag'] . "\0" . $target) . '.lock'), 'a cache lock directory symlink is rejected before use');
$linkedParent = $root . '/linked-parent';
symlink($root . '/outside', $linkedParent);
check(expectFailure(static fn () => $resolveManifest->invoke(null, $linkedParent . '/cache', true, $manifest), 'symbolic link')
    && !file_exists($root . '/outside/cache'), 'cache paths reject a symlink in an existing parent component');

$wrongCore = $manifest;
$wrongCore['coreVersion'] = '0.12.0';
check(expectFailure(static fn () => $resolveManifest->invoke(null, $cache, true, $wrongCore), 'different YamPdf core version'), 'core ABI mismatch fails closed');
$badAsset = $manifest;
$badAsset['assets'][$assetIndex]['filename'] = '../worker';
check(expectFailure(static fn () => $resolveManifest->invoke(null, $cache, true, $badAsset), 'invalid target or filename'), 'manifest path traversal is rejected');

$redirect = new \ReflectionMethod(WorkerProvisionService::class, 'validateRedirect');
check(expectFailure(static fn () => $redirect->invoke(null, 'https://example.invalid/worker', 'https://github.com/CartagoGit/yampdf/releases/download/v0.27.0/yampdf-worker'), 'not approved'), 'unapproved HTTPS redirects are rejected');
$approved = $redirect->invoke(null, 'https://release-assets.githubusercontent.com/objects/signed?token=redacted', 'https://github.com/CartagoGit/yampdf/releases/download/v0.27.0/yampdf-worker');
check($approved === 'https://release-assets.githubusercontent.com/objects/signed?token=redacted', 'official signed asset redirect is accepted without leaking its URL');

$packageRoot = $root . '/vendor/yampdf/yampdf';
$phpRoot = $packageRoot . '/product/yampdf/bindings/php';
$sourceRoot = $phpRoot . '/src';
$consumerRoot = $root . '/consumer';
mkdir($sourceRoot, 0700, true);
mkdir($consumerRoot, 0700, true);
mkdir($packageRoot . '/releases', 0700, true);
mkdir($packageRoot . '/.git', 0700, true);
file_put_contents($root . '/vendor/autoload.php', "<?php // synthetic Composer autoloader\n");
copy(dirname(__DIR__, 5) . '/composer.json', $packageRoot . '/composer.json');
copy(dirname(__DIR__, 5) . '/releases/components.json', $packageRoot . '/releases/components.json');
foreach (['Client.php', 'WorkerProvisionService.php', 'WorkerEnvironmentConstant.php', 'VersionConstant.php'] as $file) {
    copy(__DIR__ . '/../src/' . $file, $sourceRoot . '/' . $file);
}
$fixtureManifest = $manifest;
file_put_contents($sourceRoot . '/worker-assets.json', json_encode($fixtureManifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n");
$fixtureCache = $root . '/composer-cache';
$fixtureWorker = $fixtureCache . '/' . $fixtureManifest['releaseTag'] . '/' . $asset['sha256'] . '/' . $asset['filename'];
mkdir(dirname($fixtureWorker), 0700, true);
file_put_contents($fixtureWorker, $fakeBytes);
if (PHP_OS_FAMILY !== 'Windows') chmod($fixtureWorker, 0700);
putenv('YAMPDF_WORKER');
putenv('YAMPDF_OFFLINE=1');
putenv('YAMPDF_WORKER_CACHE=' . $fixtureCache);
putenv('YAMPDF_EXPECTED_CACHED_WORKER=' . $fixtureWorker);
putenv('YAMPDF_EXPECTED_WORKING_DIRECTORY=' . $consumerRoot);
putenv('YAMPDF_TEST_ENGINE_SCOPE=must-not-cross-package-boundary');
$command = [PHP_BINARY, __FILE__, '--composer-fixture', $packageRoot];
$process = proc_open($command, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, $consumerRoot);
if (!is_resource($process)) {
    check(false, 'Composer source fixture starts');
} else {
    fclose($pipes[0]);
    $stdout = stream_get_contents($pipes[1]); fclose($pipes[1]);
    $stderr = stream_get_contents($pipes[2]); fclose($pipes[2]);
    $exitCode = proc_close($process);
    check($exitCode === 0, 'ordinary Packagist monorepo VCS clone provisions from the embedded manifest with no YAMPDF_WORKER');
    if (trim((string)$stdout) !== '') echo trim((string)$stdout) . "\n";
    if ($exitCode !== 0 && trim((string)$stderr) !== '') fwrite(STDERR, trim((string)$stderr) . "\n");
}

$customComposerRoot = $root . '/custom-composer';
$customPackageRoot = $customComposerRoot . '/vendor-box/yampdf/yampdf';
$customSource = $customPackageRoot . '/product/yampdf/bindings/php/src';
$customConsumer = $customComposerRoot . '/consumer';
mkdir($customSource, 0700, true);
mkdir($customPackageRoot . '/releases', 0700, true);
mkdir($customPackageRoot . '/.git', 0700, true);
mkdir($customConsumer, 0700, true);
file_put_contents($customComposerRoot . '/vendor-box/autoload.php', "<?php // custom Composer vendor-dir autoloader\n");
file_put_contents($customPackageRoot . '/releases/components.json', '{}');
copy(dirname(__DIR__, 5) . '/composer.json', $customPackageRoot . '/composer.json');
foreach (['Client.php', 'WorkerProvisionService.php', 'WorkerEnvironmentConstant.php', 'VersionConstant.php'] as $file) {
    copy(__DIR__ . '/../src/' . $file, $customSource . '/' . $file);
}
file_put_contents($customSource . '/worker-assets.json', json_encode($fixtureManifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n");
$installedVersionsStub = $customComposerRoot . '/installed-versions-stub.php';
$installedVersionsSource = <<<'PHP'
<?php
declare(strict_types=1);
namespace Composer;
final class InstalledVersions
{
    public static function getRootPackage(): array { return ['name' => 'fixture/consumer']; }
    public static function getInstallPath(string $package): ?string { return getenv('YAMPDF_TEST_COMPOSER_INSTALL_PATH') ?: null; }
}
PHP;
file_put_contents($installedVersionsStub, $installedVersionsSource);
putenv('YAMPDF_EXPECTED_CACHED_WORKER=' . $fixtureWorker);
putenv('YAMPDF_EXPECTED_WORKING_DIRECTORY=' . $customConsumer);
putenv('YAMPDF_TEST_COMPOSER_INSTALL_PATH=' . $customPackageRoot);
mkdir($customComposerRoot . '/vendor-box/composer', 0700, true);
file_put_contents($customComposerRoot . '/vendor-box/composer/autoload_real.php', "<?php // synthetic Composer runtime\n");
$customCommands = [
    'InstalledVersions' => [PHP_BINARY, __FILE__, '--composer-custom-vendor-fixture', $customPackageRoot, $installedVersionsStub],
    'legacy autoloader' => [PHP_BINARY, __FILE__, '--composer-legacy-fixture', $customPackageRoot],
];
foreach ($customCommands as $runtime => $command) {
    $process = proc_open($command, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, $customConsumer);
    if (!is_resource($process)) {
        check(false, "Composer custom vendor-dir fixture starts with {$runtime}");
        continue;
    }
    fclose($pipes[0]);
    $stdout = stream_get_contents($pipes[1]); fclose($pipes[1]);
    $stderr = stream_get_contents($pipes[2]); fclose($pipes[2]);
    $exitCode = proc_close($process);
    check($exitCode === 0, "Composer {$runtime} identifies a custom vendor-dir VCS clone");
    if (trim((string)$stdout) !== '') echo trim((string)$stdout) . "\n";
    if ($exitCode !== 0 && trim((string)$stderr) !== '') fwrite(STDERR, trim((string)$stderr) . "\n");
}
putenv('YAMPDF_TEST_COMPOSER_INSTALL_PATH');

$developmentRoot = $root . '/development';
$developmentSource = $developmentRoot . '/product/yampdf/bindings/php/src';
mkdir($developmentSource, 0700, true);
mkdir($developmentRoot . '/releases', 0700, true);
mkdir($developmentRoot . '/.git', 0700, true);
mkdir($developmentRoot . '/product/yampdf/core/target/release', 0700, true);
file_put_contents($developmentRoot . '/releases/components.json', '{}');
$developmentWorker = $developmentRoot . '/product/yampdf/core/target/release/yampdf-worker';
file_put_contents($developmentWorker, "synthetic development worker\n");
if (PHP_OS_FAMILY !== 'Windows') chmod($developmentWorker, 0700);
foreach (['Client.php', 'WorkerProvisionService.php', 'WorkerEnvironmentConstant.php', 'VersionConstant.php'] as $file) {
    copy(__DIR__ . '/../src/' . $file, $developmentSource . '/' . $file);
}
file_put_contents($developmentSource . '/worker-assets.json', (string)$manifestBytes);
putenv('YAMPDF_EXPECTED_CACHED_WORKER=' . $developmentWorker);
putenv('YAMPDF_EXPECTED_WORKING_DIRECTORY=' . $developmentRoot);
putenv('YAMPDF_WORKER_CACHE=' . $root . '/unused-cache');
$command = [PHP_BINARY, __FILE__, '--development-fixture', $developmentRoot];
$process = proc_open($command, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, getcwd() ?: null);
if (!is_resource($process)) {
    check(false, 'development checkout fixture starts');
} else {
    fclose($pipes[0]);
    $stdout = stream_get_contents($pipes[1]); fclose($pipes[1]);
    $stderr = stream_get_contents($pipes[2]); fclose($pipes[2]);
    $exitCode = proc_close($process);
    check($exitCode === 0, 'development checkout keeps the locally built worker ahead of provisioning');
    if (trim((string)$stdout) !== '') echo trim((string)$stdout) . "\n";
    if ($exitCode !== 0 && trim((string)$stderr) !== '') fwrite(STDERR, trim((string)$stderr) . "\n");
}

$override = $root . '/explicit-worker';
file_put_contents($override, "synthetic explicit worker\n");
if (PHP_OS_FAMILY !== 'Windows') chmod($override, 0700);
putenv('YAMPDF_WORKER=' . $override);
$client = new Client();
$selected = new \ReflectionProperty(Client::class, 'worker');
check($selected->getValue($client) === $override, 'explicit YAMPDF_WORKER override keeps precedence');
putenv('YAMPDF_WORKER');
putenv('YAMPDF_WORKER_CACHE');
putenv('YAMPDF_OFFLINE');
putenv('YAMPDF_EXPECTED_CACHED_WORKER');
putenv('YAMPDF_EXPECTED_WORKING_DIRECTORY');
putenv('YAMPDF_TEST_COMPOSER_INSTALL_PATH');
putenv('YAMPDF_TEST_ENGINE_SCOPE');

function removeTree(string $path): void
{
    if (is_link($path) || is_file($path)) { @unlink($path); return; }
    if (!is_dir($path)) return;
    foreach (new \FilesystemIterator($path) as $entry) removeTree($entry->getPathname());
    @rmdir($path);
}
removeTree($root);

if ($failures > 0) { fwrite(STDERR, "{$failures} worker provisioning checks failed\n"); exit(1); }
echo "PHP worker provisioning contract: ALL PASS\n";
