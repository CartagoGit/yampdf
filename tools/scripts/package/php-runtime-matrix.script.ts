#!/usr/bin/env bun
/**
 * Empirical Composer + default-render proof for one selected PHP runtime.
 * The workflow supplies PHP and Composer. The installed package provisions its
 * certified worker and managed browser from the checked-in release manifests;
 * this script never supplies YAMPDF_ENGINE or YAMPDF_WORKER overrides.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const php = process.env.YAMPDF_PHP_RUNTIME ?? 'php';
const composer = process.env.YAMPDF_COMPOSER ?? 'composer';
const expectedWorkerTag = process.env.YAMPDF_EXPECTED_WORKER_TAG ?? 'v0.37.0';
const expectedCoreVersion = process.env.YAMPDF_EXPECTED_CORE_VERSION ?? '0.15.0';

function run(command: string, args: readonly string[], cwd: string, env: NodeJS.ProcessEnv = process.env): string {
	const result = spawnSync(command, [...args], { cwd, env, encoding: 'utf8', timeout: 180_000, maxBuffer: 1024 * 1024 });
	if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed: ${result.error ?? result.stderr.trim()}`);
	return result.stdout.trim();
}

function digest(path: string): string {
	return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function requireFile(path: string, label: string): void {
	if (!existsSync(path)) throw new Error(`Missing ${label}: ${path}`);
}

function filesUnder(directory: string): string[] {
	if (!existsSync(directory)) return [];
	const files: string[] = [];
	for (const entry of readdirSync(directory, { withFileTypes: true })) {
		const path = join(directory, entry.name);
		if (entry.isDirectory() && !entry.isSymbolicLink()) files.push(...filesUnder(path));
		else if (entry.isFile()) files.push(path);
	}
	return files;
}

const scratch = mkdtempSync(join(tmpdir(), 'yampdf-php-runtime-'));
try {
	const repository = join(scratch, 'repo');
	const consumer = join(scratch, 'consumer');
	const cache = join(consumer, '.cache');
	mkdirSync(join(repository, 'product/yampdf/bindings/php'), { recursive: true });
	mkdirSync(consumer, { recursive: true });
	cpSync(join(root, 'composer.json'), join(repository, 'composer.json'));
	cpSync(join(root, 'product/yampdf/bindings/php/composer.json'), join(repository, 'product/yampdf/bindings/php/composer.json'));
	cpSync(join(root, 'product/yampdf/bindings/php/src'), join(repository, 'product/yampdf/bindings/php/src'), { recursive: true });
	const manifest = JSON.parse(readFileSync(join(repository, 'product/yampdf/bindings/php/composer.json'), 'utf8')) as { version: string };
	const workerManifestPath = join(repository, 'product/yampdf/bindings/php/src/worker-assets.json');
	const workerManifest = JSON.parse(readFileSync(workerManifestPath, 'utf8')) as {
		releaseTag: string; coreVersion: string; assets: Array<{ target: string; filename: string; bytes: number; sha256: string }>;
	};
	if (workerManifest.releaseTag !== expectedWorkerTag || workerManifest.coreVersion !== expectedCoreVersion) {
		throw new Error(`Worker manifest ${workerManifest.releaseTag}/${workerManifest.coreVersion} is not the certified ${expectedWorkerTag}/${expectedCoreVersion}`);
	}
	writeFileSync(join(consumer, 'composer.json'), JSON.stringify({
		name: 'fixture/php-runtime-consumer',
		repositories: [{ 'packagist.org': false }, { type: 'vcs', url: '/work/repo' }],
		require: { 'yampdf/yampdf': manifest.version },
	}, null, 2));
	run('git', ['init', '-q', '-b', 'main'], repository);
	run('git', ['config', 'user.name', 'PHP runtime matrix'], repository);
	run('git', ['config', 'user.email', 'php-runtime@example.invalid'], repository);
	run('git', ['add', '.'], repository);
	run('git', ['commit', '-qm', 'candidate PHP runtime fixture'], repository);
	const revision = run('git', ['rev-parse', 'HEAD'], repository);
	run('git', ['tag', manifest.version], repository);
	const env: NodeJS.ProcessEnv = {
		...process.env,
		HOME: consumer,
		XDG_CACHE_HOME: cache,
		COMPOSER_HOME: join(scratch, 'composer-home'),
		YAMPDF_NO_SANDBOX: process.env.YAMPDF_NO_SANDBOX ?? '1',
	};
	delete env.YAMPDF_ENGINE;
	delete env.YAMPDF_CHROME;
	delete env.YAMPDF_WORKER;
	delete env.YAMPDF_OFFLINE;
	delete env.YAMPDF_HOME;
	run(composer, ['install', '--working-dir=' + consumer, '--no-interaction', '--no-scripts', '--no-plugins', '--no-cache'], scratch, env);
	const lock = JSON.parse(readFileSync(join(consumer, 'composer.lock'), 'utf8')) as { packages: Array<{ name: string; source?: { reference?: string } }> };
	const packageRow = lock.packages.find(({ name }) => name === 'yampdf/yampdf');
	if (packageRow?.source?.reference !== revision) throw new Error(`Composer lock source ${packageRow?.source?.reference ?? 'missing'} != fixture ${revision}`);
	const phpScript = join(scratch, 'default-render.php');
	writeFileSync(phpScript, `<?php
declare(strict_types=1);
require ${JSON.stringify(join(consumer, 'vendor/autoload.php'))};
$pdf = \YamPdf\render(['html' => '<main>PHP RUNTIME MATRIX COLD</main>', 'size' => 'A5']);
if (!is_string($pdf) || substr($pdf, 0, 5) !== '%PDF-') { exit(18); }
file_put_contents(${JSON.stringify(join(consumer, 'default.pdf'))}, $pdf);
`);
	run(php, [phpScript], consumer, env);
	const pdf = join(consumer, 'default.pdf');
	const pdfBytes = readFileSync(pdf);
	if (pdfBytes.length < 5 || pdfBytes.subarray(0, 5).toString() !== '%PDF-') throw new Error('Default render did not produce a PDF');
	const workerCache = join(consumer, '.cache/yampdf/workers');
	const downloadedWorkers = filesUnder(workerCache).filter((path) => path.includes('yampdf-worker-'));
	if (downloadedWorkers.length !== 1) throw new Error(`Expected one managed worker, found ${downloadedWorkers.length}`);
	const installedWorker = downloadedWorkers[0]!;
	const workerAsset = workerManifest.assets.find((asset) => asset.filename === installedWorker.split(/[\\/]/u).pop());
	if (!workerAsset || statSize(installedWorker) !== workerAsset.bytes || digest(installedWorker) !== workerAsset.sha256) {
		throw new Error('Managed worker differs from the certified worker manifest');
	}
	const lockFiles = filesUnder(join(consumer, '.cache/yampdf/engine')).filter((path) => path.endsWith('engine.lock.json'));
	if (lockFiles.length !== 1) throw new Error(`Expected one managed engine activation, found ${lockFiles.length}`);
	const lockPath = lockFiles[0]!;
	const activation = JSON.parse(readFileSync(lockPath, 'utf8')) as { version: string; sha256: string; binarySha256: string };
	const toolchain = JSON.parse(readFileSync(join(root, 'product/yampdf/core/toolchain/chrome-headless-shell.json'), 'utf8')) as { version: string; targets: Record<string, { sha256: string }> };
	if (activation.version !== toolchain.version || !Object.values(toolchain.targets).some((target) => target.sha256 === activation.sha256)) {
		throw new Error('Managed engine activation does not match the checked-in browser pin');
	}
	const engineBinaries = filesUnder(join(consumer, '.cache/yampdf/engine')).filter((path) => !path.endsWith('engine.lock.json'));
	const engineExecutable = engineBinaries.find((path) => digest(path) === activation.binarySha256);
	if (!engineExecutable) throw new Error('Managed engine activation binary digest does not match any isolated executable');
	const lockBeforeWarm = readFileSync(lockPath, 'utf8');
	const warmScript = join(scratch, 'warm-render.php');
	writeFileSync(warmScript, `<?php
declare(strict_types=1);
require ${JSON.stringify(join(consumer, 'vendor/autoload.php'))};
$pdf = \YamPdf\render(['html' => '<main>PHP RUNTIME MATRIX WARM OFFLINE</main>', 'size' => 'A5', 'enginePolicy' => 'offline']);
if (!is_string($pdf) || substr($pdf, 0, 5) !== '%PDF-') { exit(19); }
file_put_contents(${JSON.stringify(join(consumer, 'warm.pdf'))}, $pdf);
`);
	const warmEnv = { ...env, YAMPDF_OFFLINE: '1' };
	run(php, [warmScript], consumer, warmEnv);
	if (!existsSync(join(consumer, 'warm.pdf')) || readFileSync(lockPath, 'utf8') !== lockBeforeWarm) throw new Error('Warm offline render changed the managed activation');
	const qpdf = spawnSync('qpdf', ['--check', pdf], { encoding: 'utf8', timeout: 30_000 });
	if (qpdf.error === undefined && qpdf.status !== 0) throw new Error(`qpdf rejected default render: ${qpdf.stderr.trim()}`);
	const runtime = run(php, ['-r', 'echo PHP_VERSION;'], consumer, env);
	const receipt = {
		schemaVersion: 1,
		kind: 'php-runtime-matrix',
		runtime,
		phpExecutable: php,
		platform: process.platform + '-' + process.arch,
		composerSourceRevision: revision,
		workerSha256: workerAsset.sha256,
		pdfSha256: digest(pdf),
		pdfBytes: pdfBytes.length,
		workerTransport: 'managed-manifest-default',
		engine: 'managed-manifest-default',
		engineActivation: { version: activation.version, archiveSha256: activation.sha256, binarySha256: activation.binarySha256, lockPath: lockPath.replace(consumer, '<consumer>'), executablePath: engineExecutable.replace(consumer, '<consumer>') },
		warmOffline: true,
	};
	writeFileSync(process.env.YAMPDF_RUNTIME_RECEIPT ?? join(root, '.cache/yampdf/php-runtime-matrix.json'), JSON.stringify(receipt, null, 2));
	console.log(JSON.stringify(receipt, null, 2));
} finally {
	rmSync(scratch, { recursive: true, force: true });
}

function statSize(path: string): number {
	return readFileSync(path).byteLength;
}
