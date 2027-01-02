import { expect, test } from 'bun:test';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { finishPhpMatrixScratch, phpMatrixPosixProcessIds, scratchProcessIds } from './php-runtime-matrix.script.ts';

const root = join(import.meta.dir, '../../..');

test('PHP runtime matrix declares the empirical version and platform lanes', async () => {
	const workflow = await readFile(join(root, '.github/workflows/php-runtime-matrix.yml'), 'utf8');
	for (const version of ['7.4', '8.0', '8.1', '8.2', '8.3', '8.4', '8.5', '8.6']) {
		expect(workflow).toContain(`php: '${version}'`);
	}
	for (const platform of ['ubuntu-22.04', 'macos-15', 'macos-15-intel', 'windows-2022']) expect(workflow).toContain(platform);
	expect(workflow).toContain('shivammathur/setup-php@c91f2a269170e088f7ac26baf75b2ed61772ce8a');
	expect(workflow).toContain('verbose: true');
	expect(workflow).toContain('fetch-depth: 0');
	expect(workflow).toContain('fetch-tags: true');
	expect(workflow).not.toContain('YAMPDF_EXPECTED_WORKER_TAG');
	expect(workflow).not.toContain('YAMPDF_EXPECTED_CORE_VERSION');
});

test('PHP matrix proof installs the local Composer fixture and verifies default output', async () => {
	const script = await readFile(join(root, 'tools/scripts/package/php-runtime-matrix.script.ts'), 'utf8');
	for (const evidence of [
		"run(composerCommand, ['install'",
		"packageRow?.dist?.reference !== sourceCommit",
		"packageRow?.dist?.url !== expectedArchiveUrl",
		"const repository = root",
		"type: 'package'",
		"pathToFileURL(archive).href",
		"workerRevision !== workerManifest.revision",
		"cat-file', '-t', `refs/tags/${workerManifest.releaseTag}`",
		"activation.sha256 !== browserTarget.sha256",
		"pdfBytes.subarray(0, 5)",
		"String.raw`<?php",
		"YamPdf\\inspect",
		"warmIsolation: 'offline-policy-and-managed-cache-reuse",
		"workerTransport: 'managed-manifest-default'",
		"warmOffline: true",
	]) expect(script).toContain(evidence);
	expect(script).not.toContain('YAMPDF_EXPECTED_WORKER_TAG');
	expect(script).not.toContain('YAMPDF_EXPECTED_CORE_VERSION');
	expect(script).toContain('delete env.YAMPDF_NO_SANDBOX');
	expect(script).toContain('--no-scripts');
	expect(script).toContain('--no-plugins');
	expect(script).toContain('delete env.YAMPDF_ENGINE');
	expect(script).toContain('delete env.YAMPDF_WORKER');
});

test('PHP 7.4 production sources avoid PHP 8-only shims and parameter commas', async () => {
	const functionsSource = await readFile(join(root, 'product/yampdf/bindings/php/src/functions.php'), 'utf8');
	const workerSource = await readFile(join(root, 'product/yampdf/bindings/php/src/WorkerProvisionService.php'), 'utf8');
	expect(functionsSource).not.toContain("function str_contains(");
	expect(functionsSource).not.toContain("function str_starts_with(");
	expect(functionsSource).not.toMatch(/\?Client \$client = null,\s*\)\s*:/u);
	expect(workerSource).not.toContain('str_starts_with(');
	expect(workerSource).toContain("$normalized[1] === ':'");
	expect(workerSource).toContain("$normalized[2] === DIRECTORY_SEPARATOR");
});


test('process evidence identifies only live commands under the lane scratch path', () => {
	const scratch = '/tmp/php proof';
	const snapshot = [
		' 100 S /tmp/php proof/consumer/.cache/yampdf/worker',
		' 101 S /usr/bin/php /tmp/php proof/default-render.php',
		' 102 R /tmp/php proof-neighbor/worker',
		' 103 Z /tmp/php proof/consumer/browser',
		' 104 S /usr/bin/php /tmp/another/consumer.php',
	].join('\n');
	expect(phpMatrixPosixProcessIds(snapshot, scratch)).toEqual([100, 101]);
});

test('cleanup waits for an observed exit and removes the scratch before returning evidence', async () => {
	const scratch = mkdtempSync(join(tmpdir(), 'php-matrix-test-'));
	try {
		const samples = [[100], []];
		const evidence = await finishPhpMatrixScratch(scratch, () => {
			expect(existsSync(scratch)).toBe(true);
			return samples.shift()!;
		});
		expect(evidence).toMatchObject({ scratchRemoved: true, ownedLiveProcesses: 0, samples: 2 });
		expect(existsSync(scratch)).toBe(false);
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
});

test('a failed observation cannot certify or remove the fixture', async () => {
	const scratch = mkdtempSync(join(tmpdir(), 'php-matrix-test-'));
	try {
		await expect(finishPhpMatrixScratch(scratch, () => {
			throw new Error('process observation unavailable');
		})).rejects.toThrow('process observation unavailable');
		expect(existsSync(scratch)).toBe(true);
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
});


test('the host process query observes a live fixture-owned child', async () => {
	const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'php-matrix-host-test-')));
	const entry = join(scratch, 'hold.js');
	writeFileSync(entry, "console.log('owned process ready'); setInterval(() => {}, 1000);");
	const child = spawn(process.execPath, [entry], { stdio: ['ignore', 'pipe', 'inherit'] });
	const exited = once(child, 'close');
	try {
		try {
			const ready = await Promise.race([
				once(child.stdout!, 'data').then(([data]) => String(data)),
				exited.then(([status]) => { throw new Error(`Fixture child exited before announcing readiness: ${status}`); }),
			]);
			expect(ready).toContain('owned process ready');
			const pids = scratchProcessIds(scratch, 10_000);
			if (process.platform === 'win32' && !pids.includes(child.pid!)) {
				const command = `Get-CimInstance Win32_Process -Filter 'ProcessId = ${child.pid}' | Select-Object ProcessId, ExecutablePath, CommandLine | ConvertTo-Json -Compress`;
				const encoded = Buffer.from(command, 'utf16le').toString('base64');
				const actual = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
					{ encoding: 'utf8', timeout: 10_000 });
				throw new Error(`Fixture process absent from path filter for ${scratch}; exact child: ${actual.trim()}`);
			}
			expect(pids).toContain(child.pid!);
		} finally {
			child.kill();
			await exited;
		}
		expect(await finishPhpMatrixScratch(scratch)).toMatchObject({ scratchRemoved: true, ownedLiveProcesses: 0 });
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
}, 30_000);
