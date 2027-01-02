import { expect, test } from 'bun:test';
import { channelPlan } from './distribution-channels.script.ts';

test('local plan never needs an authenticated registry or an upload command', () => {
	const fetch = globalThis.fetch;
	let requests = 0;
	try {
		globalThis.fetch = Object.assign(async () => { requests++; throw new Error('offline'); }, fetch);
		expect(channelPlan(['--help'])).toContain('Read-only');
		const rows = JSON.parse(channelPlan(['--json', '--component', 'php']));
		expect(rows.map((item: { id: string }) => item.id)).toEqual(['symfony', 'laravel']);
		for (const row of rows) {
			expect(row).toMatchObject({ status: 'planned', packageName: 'yampdf/yampdf', authorized: false });
			expect(row.nextStep).toBeTruthy();
		}
		expect(channelPlan(['--component', 'ts'])).toContain('GitHub Actions OIDC');
		expect(channelPlan(['--component', 'python'])).toContain('build 0');
		expect(() => channelPlan(['--publish'])).toThrow();
		expect(() => channelPlan(['--component', 'unknown'])).toThrow();
		expect(requests).toBe(0);
	} finally { globalThis.fetch = fetch; }
});
