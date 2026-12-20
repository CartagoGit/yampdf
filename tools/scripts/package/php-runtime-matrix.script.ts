#!/usr/bin/env bun
/**
 * Empirical Composer + default-render proof for one selected PHP runtime.
 * The workflow supplies PHP, Composer, the exact worker and pinned browser;
 * this script never downloads a runtime and never substitutes a worker.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const php = process.env.YAMPDF_PHP_RUNTIME ?? 'php';
const composer = process.env.YAMPDF_COMPOSER ?? 'composer';
const worker = resolve(process.env.YAMPDF_PHP_CANDIDATE_WORKER ?? join(root, 'product/yampdf/core/target/release/yampdf-worker'));
const engine = process.env.YAMPDF_ENGINE;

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

const scratch = mkdtempSync(join(tmpdir(), 'yampdf-php-runtime-'));
try {
	requireFile(worker, 'candidate worker');
	if (!engine) throw new Error('YAMPDF_ENGINE must point to the already provisioned pinned browser');
	const repository = join(scratch, 'repo');
	const consumer = join(scratch, 'consumer');
	const cache = join(consumer, '.cache');
	mkdirSync(join(repository, 'product/yampdf/bindings/php'), { recursive: true });
	mkdirSync(consumer, { recursive: true });
	cpSync(join(root, 'composer.json'), join(repository, 'composer.json'));
	cpSync(join(root, 'product/yampdf/bindings/php/composer.json'), join(repository, 'product/yampdf/bindings/php/composer.json'));
	cpSync(join(root, 'product/yampdf/bindings/php/src'), join(repository, 'product/yampdf/bindings/php/src'), { recursive: true });
	cpSync(worker, join(repository, 'product/yampdf/bindings/php/yampdf-worker'));
	const manifest = JSON.parse(readFileSync(join(repository, 'product/yampdf/bindings/php/composer.json'), 'utf8')) as { version: string };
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
		YAMPDF_ENGINE: engine,
		YAMPDF_NO_SANDBOX: process.env.YAMPDF_NO_SANDBOX ?? '1',
	};
	run(composer, ['install', '--working-dir=' + consumer, '--no-interaction', '--no-scripts', '--no-plugins', '--no-cache'], scratch, env);
	const lock = JSON.parse(readFileSync(join(consumer, 'composer.lock'), 'utf8')) as { packages: Array<{ name: string; source?: { reference?: string } }> };
	const packageRow = lock.packages.find(({ name }) => name === 'yampdf/yampdf');
	if (packageRow?.source?.reference !== revision) throw new Error(`Composer lock source ${packageRow?.source?.reference ?? 'missing'} != fixture ${revision}`);
	const installedWorker = join(consumer, 'vendor/yampdf/yampdf/product/yampdf/bindings/php/yampdf-worker');
	const workerSha256 = digest(worker);
	if (digest(installedWorker) !== workerSha256) throw new Error('Composer-installed worker differs from the candidate worker');
	const phpScript = join(scratch, 'default-render.php');
	writeFileSync(phpScript, `<?php
declare(strict_types=1);
require ${JSON.stringify(join(consumer, 'vendor/autoload.php'))};
$pdf = \YamPdf\render(['html' => '<main>PHP RUNTIME MATRIX</main>', 'size' => 'A5']);
if (!is_string($pdf) || substr($pdf, 0, 5) !== '%PDF-') { exit(18); }
file_put_contents(${JSON.stringify(join(consumer, 'default.pdf'))}, $pdf);
`);
	run(php, [phpScript], consumer, env);
	const pdf = join(consumer, 'default.pdf');
	const pdfBytes = readFileSync(pdf);
	if (pdfBytes.length < 5 || pdfBytes.subarray(0, 5).toString() !== '%PDF-') throw new Error('Default render did not produce a PDF');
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
		workerSha256,
		pdfSha256: digest(pdf),
		pdfBytes: pdfBytes.length,
		workerTransport: 'installed-package-default',
		engine: 'workflow-pinned-managed-engine',
	};
	writeFileSync(process.env.YAMPDF_RUNTIME_RECEIPT ?? join(root, '.cache/yampdf/php-runtime-matrix.json'), JSON.stringify(receipt, null, 2));
	console.log(JSON.stringify(receipt, null, 2));
} finally {
	rmSync(scratch, { recursive: true, force: true });
}
