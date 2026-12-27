// Necessity: this offline npm install must be exercised by plain Node 18.
// The consumer has no source checkout, Bun, Docker or runtime dependencies.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { cp, mkdtemp, mkdir, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

if (process.versions.node.split('.')[0] !== '18') {
	throw new Error(`Node 18 is required for this smoke, got ${process.versions.node}`);
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const components = JSON.parse(await readFile(join(root, 'releases/components.json'), 'utf8')).components;
const sourcePackage = resolve(root, components.ts.path);
const sourceWorker = join(resolve(root, components.core.path), 'target/release/yampdf-worker');
const engine = process.env.YAMPDF_CHROME;
if (!engine) throw new Error('set YAMPDF_CHROME to the explicitly provisioned engine');
const temp = await mkdtemp(join(tmpdir(), 'yampdf-node18-npm-smoke-'));
const nodeBin = dirname(process.execPath);
const npm = join(nodeBin, 'npm');

function run(command, args, cwd, extra = {}) {
	const result = spawnSync(command, args, {
		cwd,
		encoding: 'utf8',
		timeout: 120_000,
		env: {
			HOME: temp,
			TMPDIR: temp,
			PATH: nodeBin,
			YAMPDF_OFFLINE: '1',
			...extra,
		},
	});
	if (result.status !== 0) {
		throw new Error(`${command} ${args.join(' ')} failed (${result.error ?? result.status}):\n${result.stdout}\n${result.stderr}`);
	}
	return result.stdout;
}

async function pack(stage, { withWorker }) {
	await mkdir(join(stage, 'dist'), { recursive: true });
	await cp(join(sourcePackage, 'package.json'), join(stage, 'package.json'));
	await cp(join(sourcePackage, 'dist'), join(stage, 'dist'), { recursive: true });
	if (withWorker) await cp(sourceWorker, join(stage, 'yampdf-worker'), { dereference: true });
	const output = join(temp, `${withWorker ? 'with' : 'without'}-worker`);
	await mkdir(output, { recursive: true });
	const packed = JSON.parse(run(npm, ['pack', '--offline', '--ignore-scripts', '--json', '--pack-destination', output], stage));
	assert.equal(packed.length, 1);
	assert.equal(packed[0].files.some(({ path }) => path === 'yampdf-worker'), withWorker);
	return join(output, packed[0].filename);
}

async function install(tarball, consumer) {
	await mkdir(consumer, { recursive: true });
	run(npm, ['install', '--offline', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund',
		'--package-lock=false', '--prefix', consumer, tarball], temp);
	const installed = join(consumer, 'node_modules/yampdf');
	const manifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
	assert.deepEqual(manifest.dependencies ?? {}, {}, 'the runtime package must declare no dependencies');
	const installedEntries = await readdir(dirname(installed), { withFileTypes: true });
	const packages = installedEntries.filter((entry) => (entry.isDirectory() || entry.isSymbolicLink()) && entry.name !== '.bin');
	assert.deepEqual(packages.map((entry) => entry.name), ['yampdf'],
		'the offline runtime install must not install transitive packages');
	const cli = join(dirname(installed), '.bin/yampdf');
	assert.equal(await realpath(cli), await realpath(join(installed, manifest.bin.yampdf)),
		'npm must link the SDK executable');
	const help = run(process.execPath, [cli, '--help'], consumer);
	for (const command of ['setup', 'version', 'downloads']) {
		assert.match(help, new RegExp(`\\b${command}\\b`), `CLI help must list ${command}`);
	}
	const version = JSON.parse(run(process.execPath, [cli, 'version'], consumer));
	assert.equal(version.applications['npm-cli'], manifest.version, 'the CLI must report the installed package version');
	assert.equal(existsSync(join(installed, 'node_modules')), false);
	return installed;
}

const exercisePackage = `
assert.equal(typeof Bun, 'undefined');
const pdf = y.render({ html: '<p>Node 18 installed package</p>', size: 'A4' },
	{ enginePath: process.env.YAMPDF_CHROME });
writeFileSync('input.pdf', pdf);
assert.equal(y.inspect('input.pdf').pages, 1);
const merged = y.merge(['input.pdf', 'input.pdf']);
writeFileSync('merged.pdf', merged);
assert.equal(y.inspect('merged.pdf').pages, 2);
const binary = y.mergeBytes([pdf, Uint8Array.from(pdf).buffer]);
assert.deepEqual(binary, merged);
`;

try {
	const withWorkerTarball = await pack(join(temp, 'pack-with-worker'), { withWorker: true });
	const consumer = join(temp, 'consumer');
	await install(withWorkerTarball, consumer);
	await writeFile(join(consumer, 'esm.mjs'), `
		import assert from 'node:assert/strict';
		import { writeFileSync } from 'node:fs';
		import * as y from 'yampdf';
		${exercisePackage}
	`);
	await writeFile(join(consumer, 'cjs.cjs'), `
		const assert = require('node:assert/strict');
		const { writeFileSync } = require('node:fs');
		const y = require('yampdf');
		${exercisePackage}
	`);
	const cleanEnv = {
		YAMPDF_CHROME: engine, YAMPDF_HOME: consumer,
		...(process.env.YAMPDF_NO_SANDBOX === '1' ? { YAMPDF_NO_SANDBOX: '1' } : {}),
	};
	run(process.execPath, ['esm.mjs'], consumer, cleanEnv);
	run(process.execPath, ['cjs.cjs'], consumer, cleanEnv);

	// An explicit wrapper marks its invocation and delegates to the real worker.
	// The package-local worker remains present, so the marker proves priority.
	const explicitWorker = join(temp, 'explicit-worker');
	const explicitMarker = `${explicitWorker}.called`;
	const explicitTarget = `${explicitWorker}.target`;
	await symlink(await realpath(sourceWorker), explicitTarget);
	await writeFile(explicitWorker, '#!/bin/sh\nprintf called > "$0.called"\nexec "$0.target" "$@"\n',
		{ mode: 0o755 });
	run(process.execPath, ['esm.mjs'], consumer, { ...cleanEnv, YAMPDF_WORKER: explicitWorker });
	assert.equal(await readFile(explicitMarker, 'utf8'), 'called');

	// A render without an explicitly provisioned engine fails closed with the
	// stable worker diagnostic; no system or checkout engine is searched.
	const missingEngine = `
		const assert = require('node:assert/strict');
		const y = require('yampdf');
		try { y.render({html:'<p>no engine</p>'}); process.exit(1); }
		catch (error) { assert.equal(error.diagnostic?.code, 'ENGINE_UNAVAILABLE'); }
	`;
	run(process.execPath, ['-e', missingEngine], consumer, { YAMPDF_HOME: consumer });

	// Pack/install a second package without its worker. Fake workers in both
	// the consumer checkout layout and PATH must remain untouched.
	const noWorkerTarball = await pack(join(temp, 'pack-without-worker'), { withWorker: false });
	const noWorkerConsumer = join(temp, 'no-worker-consumer');
	const noWorkerPackage = await install(noWorkerTarball, noWorkerConsumer);
	const fake = '#!/bin/sh\nprintf called > "$0.called"\nexit 0\n';
	const fakePath = join(temp, 'fake-path');
	const checkoutWorker = join(noWorkerConsumer, 'node_modules/core/target/release/yampdf-worker');
	const cwdWorker = join(noWorkerConsumer, 'core/target/release/yampdf-worker');
	const pathWorker = join(fakePath, 'yampdf-worker');
	const fallbackMarkers = [checkoutWorker, cwdWorker, pathWorker].map((worker) => `${worker}.called`);
	await mkdir(dirname(checkoutWorker), { recursive: true });
	await mkdir(dirname(cwdWorker), { recursive: true });
	await mkdir(fakePath, { recursive: true });
	for (const worker of [checkoutWorker, cwdWorker, pathWorker]) {
		await writeFile(worker, fake, { mode: 0o755 });
	}
	const missingProbe = `
		const assert = require('node:assert/strict');
		const y = require('yampdf');
		try { y.inspect('/missing.pdf'); process.exit(1); }
		catch (error) { assert.equal(error.diagnostic?.code, 'ENGINE_UNAVAILABLE'); }
	`;
	run(process.execPath, ['-e', missingProbe], noWorkerConsumer, {
		PATH: [nodeBin, fakePath].join(delimiter),
	});
	for (const marker of fallbackMarkers) {
		assert.equal(existsSync(marker), false, `fallback worker must remain untouched: ${marker}`);
	}
	assert.equal(existsSync(join(noWorkerPackage, 'yampdf-worker')), false);
	console.log('Node 18 offline npm pack/install: ESM/CJS render, inspect, path merge, byte merge, explicit worker, and fail-closed paths passed');
} finally {
	await rm(temp, { recursive: true, force: true });
}
