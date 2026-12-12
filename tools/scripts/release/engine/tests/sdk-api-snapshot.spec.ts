import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { diffApi } from '../analyzer.model.ts';
import { extractSurface, sdkSnapshotSymbols } from '../surface.analyzer.ts';

function git(root: string, args: string[]): void {
	const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
	if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr ?? result.error}`);
}

const signatures = [
	{ name: 'Client.Load', signature: 'method *Client func(string) error', deprecated: false },
	{ name: 'method:Reader.Load(System.Int32)', signature: 'public Reader Load(System.Int32 id)', deprecated: false },
];

test('SDK snapshots accept deterministic Go and .NET symbol identities', () => {
	const symbols = sdkSnapshotSymbols(JSON.stringify(signatures), 'api.snapshot.json');
	expect(symbols.map(({ name }) => name)).toEqual([
		'symbol:Client.Load', 'method:Reader.Load(System.Int32)',
	]);
	const before = { component: 'sdk', symbols };
	const after = { component: 'sdk', symbols: symbols.map((symbol) => ({
		...symbol,
		signature: symbol.name.startsWith('method:') ? symbol.signature.replace('public Reader', 'public Reader?') : symbol.signature,
	})) };
	expect(diffApi(before, after)).toMatchObject({
		kind: 'changed', changed: ['method:Reader.Load(System.Int32)'],
	});
});

test('missing, malformed and ambiguous SDK snapshots fail closed', () => {
	for (const source of ['', '[]', '{}', JSON.stringify([{ name: 'Load' }])]) {
		expect(() => sdkSnapshotSymbols(source, 'api.snapshot.json')).toThrow('api.snapshot.json');
	}
	expect(() => sdkSnapshotSymbols(JSON.stringify([signatures[0], signatures[0]]), 'api.snapshot.json'))
		.toThrow('duplicate SDK API symbol Client.Load');
});

test('Java Release Engine surface reads checked snapshot identities and classifies new overloads', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-java-api-surface-'));
	const file = 'product/yampdf/bindings/java/api.snapshot.json';
	const snapshot = [
		{ name: 'constructor:demo.Reader()', signature: 'public demo.Reader()', deprecated: false },
		{ name: 'method:demo.Reader.read(java.lang.String)', signature: 'public byte[] demo.Reader.read(java.lang.String)', deprecated: false },
		{ name: 'method:demo.Reader.read(java.nio.file.Path)', signature: 'public byte[] demo.Reader.read(java.nio.file.Path)', deprecated: true },
	];
	try {
		const path = join(root, file);
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, `${JSON.stringify(snapshot, null, 2)}\n`);
		git(root, ['init', '--quiet']);
		git(root, ['config', 'user.name', 'YamPdf test']);
		git(root, ['config', 'user.email', 'test@example.invalid']);
		git(root, ['add', file]);
		git(root, ['commit', '--quiet', '-m', 'Java API fixture']);

		const surface = extractSurface('HEAD', 'java', 'java', [file], undefined, undefined, root);
		expect(surface.symbols.map(({ name }) => name)).toEqual(snapshot.map(({ name }) => `bindings/java/api.snapshot.json::${name}`));
		expect(surface.symbols.find(({ name }) => name.includes('java.nio.file.Path'))?.deprecated).toBe(true);
		const added = { ...surface, symbols: [...surface.symbols, {
			name: 'bindings/java/api.snapshot.json::method:demo.Reader.read(int)',
			signature: 'public byte[] demo.Reader.read(int)', deprecated: false,
		}] };
		expect(diffApi(surface, added)).toMatchObject({ kind: 'added', added: ['bindings/java/api.snapshot.json::method:demo.Reader.read(int)'] });
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
