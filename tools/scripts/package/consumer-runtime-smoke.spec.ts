import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import support from '../../../docs/planning/support-matrix.json';
import pins from './consumer-runtime-pins.json';
import { loadRuntimeInput, readRuntimeInput } from './consumer-runtime-smoke.script.ts';
import { cachedRuntimeArchive } from './language-runtime-provision.service.ts';

test('loads one local artifact and explicit consumer toolchains', () => {
	const dir = mkdtempSync(join(tmpdir(), 'yampdf-runtime-config-'));
	try {
		const archive = join(dir, 'yampdf.tgz');
		const nativeArchive = join(dir, 'worker.tgz');
		const file = join(dir, 'runtime-file');
		writeFileSync(archive, 'fixture');
		writeFileSync(nativeArchive, 'worker fixture');
		writeFileSync(file, 'fixture');
		const node = { executable: file, npm: file };
		const proof = { archive, browser: file, nodes: [node], compilers: [{ node: file, tsc: file, typeRoots: dir, resolution: 'node16' as const }]  };
		expect(readRuntimeInput(proof)).toEqual(proof);
		expect(readRuntimeInput({ ...proof, nativeArchive })).toEqual({ ...proof, nativeArchive });
		expect(() => readRuntimeInput({ ...proof, nativeArchive: archive })).toThrow('distinct local .tgz');
		expect(() => readRuntimeInput({ ...proof, nodes: [] })).toThrow('at least one');
		expect(() => readRuntimeInput({ ...proof, nodes: [node, node] })).toThrow('Duplicate Node runtime');
		expect(() => readRuntimeInput({ ...proof, archive: file })).toThrow('local .tgz');
		expect(() => readRuntimeInput({ ...proof, compilers: [{ node: file, tsc: '', typeRoots: dir }] })).toThrow('Missing TypeScript compiler');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('pins every documented TypeScript profile and exercises verified Linux Node versions', () => {
	expect(pins.compilers.map(({ version }) => version)).toEqual(support.runtimeVersions.typescript.tested);
	expect(pins.nodes.map(({ version }) => Number(version.split('.')[0]))).toEqual([18, 22, 24, 26]);
	for (const { version } of pins.nodes) {
		expect(support.runtimeVersions.js.tested.some((entry) => entry.startsWith(`node ${version} `))).toBe(true);
	}
	expect(pins.compilers.filter(({ resolution }) => resolution === 'node').map(({ version }) => version)).toEqual(['3.8.3', '4.1.6']);
});

test('missing profiles explain how to generate them and offline archives must match their pin', () => {
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-runtime-pins-'));
	try {
		const pin = { url: 'https://example.invalid/runtime.tar.gz', sha256: '0'.repeat(64) };
		expect(() => loadRuntimeInput(join(directory, 'missing.json'))).toThrow('consumer-runtime-profiles.script.ts --help');
		expect(() => cachedRuntimeArchive(directory, pin, true)).toThrow('offline cache');
		writeFileSync(join(directory, 'runtime.tar.gz'), 'unverified fixture');
		expect(() => cachedRuntimeArchive(directory, pin, true)).toThrow('offline cache');
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});
