#!/usr/bin/env bun
/**
 * Empirical Composer + default-render proof for one selected PHP runtime.
 * The workflow supplies PHP and Composer. The installed package provisions its
 * certified worker and managed browser from the checked-in release manifests;
 * this script never supplies YAMPDF_ENGINE or YAMPDF_WORKER overrides.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dir, '../../..');
const php = process.env.YAMPDF_PHP_RUNTIME ?? 'php';

function run(command: string, args: readonly string[], cwd: string, env: NodeJS.ProcessEnv = process.env, timeout = 180_000): string {
	const result = spawnSync(command, [...args], { cwd, env, encoding: 'utf8', timeout, maxBuffer: 1024 * 1024,
		shell: process.platform === 'win32' && /\.(?:bat|cmd)$/iu.test(command) });
	if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed: ${result.error ?? result.stderr.trim()}`);
	return result.stdout.trim();
}

function digest(path: string): string {
	return createHash('sha256').update(readFileSync(path)).digest('hex');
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

function managedCacheRoot(consumer: string): string {
	if (process.platform === 'win32') return join(consumer, 'LocalAppData');
	return join(consumer, '.cache');
}

function targetForPlatform(): string {
	const target = `${process.platform}-${process.arch}`;
	const mapped = ({
		'linux-x64': 'linux-x64-glibc',
		'linux-arm64': 'linux-arm64-glibc',
		'darwin-x64': 'macos-x64',
		'darwin-arm64': 'macos-arm64',
		'win32-x64': 'windows-x64',
	} as Record<string, string>)[target];
	if (!mapped) throw new Error(`Unsupported runtime matrix target ${target}`);
	return mapped;
}

function optional(command: string, args: readonly string[], cwd: string, env: NodeJS.ProcessEnv): { output: string; available: boolean } {
	const result = spawnSync(command, [...args], { cwd, env, encoding: 'utf8', timeout: 30_000, maxBuffer: 1024 * 1024 });
	if (result.error) {
		if ((result.error as NodeJS.ErrnoException).code === 'ENOENT') return { output: '', available: false };
		throw result.error;
	}
	if (result.status !== 0) throw new Error(`${command} failed: ${result.stderr.trim()}`);
	return { output: result.stdout.trim(), available: true };
}

export function phpMatrixPosixProcessIds(snapshot: string, scratch: string): number[] {
	const prefix = scratch + '/';
	return snapshot.split('\n').flatMap(line => {
		const match = /^\s*(\d+)\s+(\S+)\s+(.*)$/u.exec(line);
		if (!match || match[2]!.startsWith('Z') || !match[3]!.includes(prefix)) return [];
		return [Number(match[1])];
	});
}

const windowsScratchProcesses = String.raw`
	$ErrorActionPreference = 'Stop'
	function Normalize-ProcessPath([string] $path) {
		$path.Replace('/', '\').Replace('\\?\', '')
	}
	$scratch = $env:YAMPDF_MATRIX_SCRATCH
	# Windows runners can pass the temporary directory using either 8.3 or long names.
	$roots = @(
		(Normalize-ProcessPath $scratch) + '\'
		(Normalize-ProcessPath ([IO.Path]::GetFullPath($scratch))) + '\'
	)
	Get-CimInstance -ClassName Win32_Process -Property ProcessId,ExecutablePath,CommandLine | ForEach-Object {
		$row = $_
		foreach ($candidate in @($row.ExecutablePath, $row.CommandLine)) {
			if ($null -eq $candidate) { continue }
			$path = Normalize-ProcessPath $candidate
			$matched = $false
			foreach ($prefix in $roots) {
				if ($path.IndexOf($prefix, [StringComparison]::OrdinalIgnoreCase) -ge 0) {
					$matched = $true
					break
				}
			}
			if ($matched) {
				$row.ProcessId
				break
			}
		}
	}
`;

export function scratchProcessIds(scratch: string, timeout: number): number[] {
	if (process.platform === 'win32') {
		const command = Buffer.from(windowsScratchProcesses, 'utf16le').toString('base64');
		const output = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', command],
			root, { ...process.env, YAMPDF_MATRIX_SCRATCH: scratch }, timeout);
		if (output === '') return [];
		return output.split(/\s+/u).map(value => {
			if (!/^\d+$/u.test(value)) throw new Error('Invalid Windows process observation');
			return Number(value);
		});
	}
	return phpMatrixPosixProcessIds(run('/bin/ps', ['-axww', '-o', 'pid=,state=,command='], root, process.env, timeout), scratch);
}

export async function finishPhpMatrixScratch(scratch: string, observe = scratchProcessIds) {
	const deadline = performance.now() + 15_000;
	let samples = 0;
	let live: number[];
	do {
		const remaining = Math.ceil(deadline - performance.now());
		if (remaining <= 0) throw new Error('Timed out observing PHP runtime processes');
		live = observe(scratch, remaining);
		samples++;
		if (live.length === 0) break;
		await Bun.sleep(100);
	} while (performance.now() < deadline);
	if (live.length !== 0) throw new Error(`PHP runtime left owned processes alive: ${live.join(', ')}`);
	rmSync(scratch, { recursive: true, force: true });
	if (lstatSync(scratch, { throwIfNoEntry: false })) throw new Error('PHP runtime scratch survived cleanup');
	return { scratchRemoved: true as const, ownedLiveProcesses: 0 as const, samples,
		scope: 'isolated executable paths and process command lines' };
}

function qualifyPhpRuntime(scratch: string) {
	const sourceCommit = run('git', ['rev-parse', 'HEAD'], root);
	const repository = root;
	const consumer = join(scratch, 'consumer');
	mkdirSync(consumer, { recursive: true });
	const manifest = JSON.parse(readFileSync(join(repository, 'product/yampdf/bindings/php/composer.json'), 'utf8')) as { version: string };
	const rootManifest = JSON.parse(readFileSync(join(repository, 'composer.json'), 'utf8')) as Record<string, unknown>;
	const workerManifestPath = join(repository, 'product/yampdf/bindings/php/src/worker-assets.json');
	const workerManifest = JSON.parse(readFileSync(workerManifestPath, 'utf8')) as {
		releaseTag: string; revision: string; coreVersion: string; assets: Array<{ target: string; filename: string; bytes: number; sha256: string }>;
	};
	const workerRevision = run('git', ['rev-parse', `${workerManifest.releaseTag}^{commit}`], repository);
	if (run('git', ['cat-file', '-t', `refs/tags/${workerManifest.releaseTag}`], repository) !== 'tag') throw new Error('Adopted worker release tag is not annotated');
	if (workerRevision !== workerManifest.revision) throw new Error('Adopted worker manifest revision does not match its release tag');
	const targetName = targetForPlatform();
	const workerAsset = workerManifest.assets.find(asset => asset.target === targetName);
	if (!workerAsset) throw new Error(`Adopted worker manifest has no asset for ${targetName}`);
	const toolchain = JSON.parse(run('git', ['show', `${workerManifest.revision}:product/yampdf/core/toolchain/chrome-headless-shell.json`], repository)) as { version: string; targets: Record<string, { sha256: string }> };
	const browserTarget = toolchain.targets[targetName];
	if (!browserTarget) throw new Error(`Adopted browser pin has no target for ${targetName}`);
	const cache = managedCacheRoot(consumer);
	const temporary = join(scratch, 'tmp');
	mkdirSync(temporary);
	const archive = join(scratch, 'yampdf-composer.zip');
	run('git', ['archive', '--format=zip', `--output=${archive}`, sourceCommit], repository);
	if (readFileSync(archive).subarray(0, 4).toString('hex') !== '504b0304') throw new Error('Candidate is not a ZIP archive');
	writeFileSync(join(consumer, 'composer.json'), JSON.stringify({
		name: 'fixture/php-runtime-consumer',
		repositories: [{ type: 'package', package: { ...rootManifest, version: manifest.version, dist: { type: 'zip', url: pathToFileURL(archive).href.replace(/%7E/giu, '~'), reference: sourceCommit } } }, { 'packagist.org': false }],
		require: { 'yampdf/yampdf': manifest.version },
	}, null, 2));
	const composerCommand = process.env.YAMPDF_COMPOSER ?? (process.platform === 'win32' ? 'composer.bat' : 'composer');
	const env: NodeJS.ProcessEnv = {
		...process.env,
		HOME: consumer,
		USERPROFILE: consumer,
		TMPDIR: temporary,
		TMP: temporary,
		TEMP: temporary,
		XDG_CACHE_HOME: cache,
		...(process.platform === 'win32' ? { LOCALAPPDATA: cache } : {}),
		COMPOSER_HOME: join(scratch, 'composer-home'),
		COMPOSER_CACHE_DIR: join(scratch, 'composer-cache'),
	};
	delete env.YAMPDF_ENGINE;
	delete env.YAMPDF_CHROME;
	delete env.YAMPDF_WORKER;
	delete env.YAMPDF_WORKER_CACHE;
	delete env.YAMPDF_ENGINE_URL;
	delete env.YAMPDF_ENGINE_SHA256;
	delete env.YAMPDF_OFFLINE;
	delete env.YAMPDF_HOME;
	delete env.YAMPDF_NO_SANDBOX;
	run(composerCommand, ['install', '--working-dir=' + consumer, '--no-interaction', '--no-scripts', '--no-plugins', '--no-cache'], scratch, env);
	const lock = JSON.parse(readFileSync(join(consumer, 'composer.lock'), 'utf8')) as {
		packages: Array<{ name: string; source?: { reference?: string }; dist?: { type?: string; url?: string; reference?: string } }>;
	};
	const packageRow = lock.packages.find(({ name }) => name === 'yampdf/yampdf');
	const expectedArchiveUrl = pathToFileURL(archive).href.replace(/%7E/giu, '~');
	if (packageRow?.dist?.reference !== sourceCommit || packageRow?.dist?.type !== 'zip' || packageRow?.dist?.url !== expectedArchiveUrl) {
		throw new Error(`Composer lock dist ${JSON.stringify(packageRow?.dist ?? null)} != candidate ${sourceCommit} archive ${expectedArchiveUrl}`);
	}
	if (packageRow.source?.reference && packageRow.source.reference !== sourceCommit) {
		throw new Error(`Composer lock source ${packageRow.source.reference} != candidate ${sourceCommit}`);
	}
	const phpScript = join(scratch, 'default-render.php');
	writeFileSync(phpScript, String.raw`<?php
declare(strict_types=1);
require ${JSON.stringify(join(consumer, 'vendor/autoload.php'))};
$pdf = \YamPdf\render(['html' => '<main>PHP RUNTIME MATRIX COLD</main>', 'size' => 'A5']);
if (!is_string($pdf) || substr($pdf, 0, 5) !== '%PDF-') { exit(18); }
file_put_contents(${JSON.stringify(join(consumer, 'default.pdf'))}, $pdf);
$info = \YamPdf\inspect(${JSON.stringify(join(consumer, 'default.pdf'))});
if (($info['pages'] ?? 0) !== 1 || abs(($info['boxesMm'][0]['w'] ?? 0) - 148) > 1 || abs(($info['boxesMm'][0]['h'] ?? 0) - 210) > 1) { exit(20); }
`);
	run(php, [phpScript], consumer, env);
	const pdf = join(consumer, 'default.pdf');
	const pdfBytes = readFileSync(pdf);
	if (pdfBytes.length < 5 || pdfBytes.subarray(0, 5).toString() !== '%PDF-') throw new Error('Default render did not produce a PDF');
	const managedRoot = join(cache, 'yampdf');
	const workerCache = join(managedRoot, 'workers');
	const downloadedWorkers = filesUnder(workerCache).filter((path) => path.includes('yampdf-worker-'));
	if (downloadedWorkers.length !== 1) throw new Error(`Expected one managed worker, found ${downloadedWorkers.length}`);
	const installedWorker = downloadedWorkers[0]!;
	if (installedWorker.split(/[\\/]/u).pop() !== workerAsset.filename || statSize(installedWorker) !== workerAsset.bytes || digest(installedWorker) !== workerAsset.sha256) {
		throw new Error('Managed worker differs from the certified worker manifest');
	}
	const engineRoot = process.platform === 'darwin' ? join(consumer, 'Library', 'Caches', 'yampdf') : managedRoot;
	const engineCache = join(engineRoot, 'engine');
	const lockFiles = filesUnder(engineCache).filter((path) => path.endsWith('engine.lock.json'));
	if (lockFiles.length !== 1) throw new Error(`Expected one managed engine activation, found ${lockFiles.length}`);
	const lockPath = lockFiles[0]!;
	const activation = JSON.parse(readFileSync(lockPath, 'utf8')) as { version: string; sha256: string; binarySha256: string };
	if (activation.version !== toolchain.version || activation.sha256 !== browserTarget.sha256) {
		throw new Error('Managed engine activation does not match the checked-in browser pin');
	}
	const engineBinaries = filesUnder(engineCache).filter((path) => !path.endsWith('engine.lock.json'));
	const engineExecutable = engineBinaries.find((path) => digest(path) === activation.binarySha256);
	if (!engineExecutable) throw new Error('Managed engine activation binary digest does not match any isolated executable');
	const lockBeforeWarm = readFileSync(lockPath, 'utf8');
	const warmScript = join(scratch, 'warm-render.php');
	writeFileSync(warmScript, String.raw`<?php
declare(strict_types=1);
require ${JSON.stringify(join(consumer, 'vendor/autoload.php'))};
$pdf = \YamPdf\render(['html' => '<main>PHP RUNTIME MATRIX WARM OFFLINE</main>', 'size' => 'A5', 'enginePolicy' => 'offline']);
if (!is_string($pdf) || substr($pdf, 0, 5) !== '%PDF-') { exit(19); }
file_put_contents(${JSON.stringify(join(consumer, 'warm.pdf'))}, $pdf);
`);
	const warmEnv = { ...env, YAMPDF_OFFLINE: '1' };
	run(php, [warmScript], consumer, warmEnv);
	if (!existsSync(join(consumer, 'warm.pdf')) || readFileSync(lockPath, 'utf8') !== lockBeforeWarm) throw new Error('Warm offline render changed the managed activation');
	optional('qpdf', ['--check', pdf], consumer, env);
	const pdftotext = optional('pdftotext', [pdf, '-'], consumer, env);
	if (pdftotext.available && !pdftotext.output.includes('PHP RUNTIME MATRIX COLD')) throw new Error('pdftotext text oracle failed');
	const runtime = run(php, ['-r', 'echo PHP_VERSION;'], consumer, env);
	return {
		schemaVersion: 1,
		kind: 'php-runtime-matrix',
		runtime,
		phpExecutable: php,
		platform: process.platform + '-' + process.arch,
		composerSourceRevision: sourceCommit,
		workerSha256: workerAsset.sha256,
		pdfSha256: digest(pdf),
		pdfBytes: pdfBytes.length,
		workerTransport: 'managed-manifest-default',
		engine: 'managed-manifest-default',
		engineActivation: { version: activation.version, archiveSha256: activation.sha256, binarySha256: activation.binarySha256, lockPath: lockPath.replace(consumer, '<consumer>'), executablePath: engineExecutable.replace(consumer, '<consumer>') },
		warmOffline: true,
		warmIsolation: 'offline-policy-and-managed-cache-reuse; host network isolation not independently asserted',
	};
}

if (import.meta.main) {
	const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'yampdf-php-runtime-')));
	let receipt: ReturnType<typeof qualifyPhpRuntime>;
	try {
		receipt = qualifyPhpRuntime(scratch);
	} catch (error) {
		await finishPhpMatrixScratch(scratch).catch(cleanupError => {
			throw new AggregateError([error, cleanupError], 'PHP runtime qualification and cleanup both failed');
		});
		throw error;
	}
	const cleanup = await finishPhpMatrixScratch(scratch);
	const output = JSON.stringify({ ...receipt, cleanup }, null, 2);
	const destination = process.env.YAMPDF_RUNTIME_RECEIPT ?? join(root, '.cache/yampdf/php-runtime-matrix.json');
	mkdirSync(dirname(destination), { recursive: true });
	writeFileSync(destination, output);
	console.log(output);
}

function statSize(path: string): number {
	return readFileSync(path).byteLength;
}
