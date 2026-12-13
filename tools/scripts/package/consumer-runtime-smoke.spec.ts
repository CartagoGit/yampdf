import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readRuntimeInput } from './consumer-runtime-smoke.script.ts';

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
