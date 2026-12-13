#!/usr/bin/env bun
// Validate two installed Linux archives and reuse the native synthetic-authority fixture.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCoreCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { parseFrames } from '../../../product/yampdf/bindings/ts/src/worker-frame.service.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const CORE = join(ROOT, 'product/yampdf/core');
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string };

function execute(command: string, args: string[], cwd: string, input?: string): Buffer {
	const environment = { ...process.env };
	delete environment.YAMPDF_SIGNER_CONFIG;
	const result = spawnSync(command, args, { cwd, env: environment, input, timeout: 180_000, maxBuffer: 8 * 1024 * 1024 });
	if (result.status !== 0) throw new Error(`${command} ${args[0]} failed: ${result.error ?? result.stderr.toString()}`);
	return result.stdout;
}

function unpack(temporary: string, variant: string): string {
	const name = `yampdf-linux-x64-${version}-${variant}`;
	const archive = join(ROOT, 'dist', `${name}.tar.gz`);
	const entries = execute('tar', ['-tzf', archive], temporary).toString().split('\n');
	if (entries.some((entry) => /(?:\.(?:p12|pfx|pem|key)$|signer-config\.json$)/iu.test(entry))) {
		throw new Error(`${variant} unexpectedly contains signer material`);
	}
	execute('tar', ['-xzf', archive], temporary);
	const installed = join(temporary, name);
	execute('sha256sum', ['-c', 'SHA256SUMS'], installed);
	return installed;
}

function verifyUnconfiguredCapabilities(installed: string, verify: boolean): void {
	const worker = join(installed, 'yampdf-worker');
	const response = execute(worker, [], installed, JSON.stringify({ contractVersion: 0, operation: 'capabilities' }));
	const capabilities = parseCoreCatalog(parseFrames(response, 1)[0]);
	const available = (id: string) => capabilities.operations.find((operation) => operation.id === id)?.available;
	if (available('signPdf') !== false || available('verifySignatures') !== verify) {
		throw new Error(`Unexpected unconfigured signing capabilities in ${installed}`);
	}
}

const temporary = mkdtempSync(join(tmpdir(), 'yampdf-signing-install-'));
try {
	const standard = unpack(temporary, 'slim');
	const signing = unpack(temporary, 'slim-signing');
	verifyUnconfiguredCapabilities(standard, false);
	verifyUnconfiguredCapabilities(signing, true);
	const result = spawnSync('cargo', [
		'test', '--locked', '--offline', '--release', '--manifest-path', join(CORE, 'Cargo.toml'),
		'--target-dir', join(CORE, 'target/package-signing'), '--features', 'pdf-signatures', '--test', 'worker_signing_spec',
		'launched_worker_loads_owner_only_config_and_performs_certification_then_distinct_approval', '--', '--exact',
	], {
		cwd: temporary,
		env: { ...process.env, YAMPDF_SIGNING_TEST_WORKER: join(signing, 'yampdf-worker') },
		stdio: 'inherit',
		timeout: 240_000,
	});
	if (result.status !== 0) throw new Error('Configured installed signing worker smoke failed');
	console.log('Optional signing archive smoke passed with synthetic authorities');
} finally {
	rmSync(temporary, { recursive: true, force: true });
}
