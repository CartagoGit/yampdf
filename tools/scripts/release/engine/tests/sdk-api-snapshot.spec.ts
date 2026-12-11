import { expect, test } from 'bun:test';
import { diffApi } from '../analyzer.model.ts';
import { sdkSnapshotSymbols } from '../surface.analyzer.ts';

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
