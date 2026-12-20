import { expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = join(import.meta.dir, '../../..');

test('PHP runtime matrix declares the empirical version and platform lanes', async () => {
	const workflow = await readFile(join(root, '.github/workflows/php-runtime-matrix.yml'), 'utf8');
	for (const version of ['7.4', '8.0', '8.1', '8.2', '8.3', '8.4', '8.5', '8.6']) {
		expect(workflow).toContain(`php: '${version}'`);
	}
	for (const platform of ['ubuntu-24.04', 'macos-15', 'macos-15-intel', 'windows-2022']) expect(workflow).toContain(platform);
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
		"git', ['clone', '--quiet', '--no-hardlinks'",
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
