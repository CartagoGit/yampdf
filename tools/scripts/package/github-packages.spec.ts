import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { artifacts, assertPublicMirror, checkBytes } from './github-packages.script.ts';

const { publicationReceipts, published } = JSON.parse(readFileSync('releases/state.json', 'utf8'));

for (const channel of ['java', 'dotnet', 'ruby'] as const) {
	test(channel + ' uses only certified primary identities and immutable files', () => {
		const receipt = publicationReceipts[channel];
		const version = published[channel];
		const files = artifacts(channel, receipt, version);
		expect(files).toHaveLength(channel === 'java' ? 4 : 1);
		for (const file of files) {
			expect(file.name).not.toContain('/');
			expect(file.url).toEndWith('/' + file.name);
			expect(() => checkBytes(new Uint8Array(file.bytes), file)).toThrow('differs');
		}
		expect(() => artifacts(channel, receipt, version + '.1')).toThrow();
		for (const patch of [{ package: 'other' }, { componentTag: 'main' }, { publicConsumer: null }, { commit: 'HEAD' },
			{ archives: [], publicArchive: { name: '../other' } }]) {
			expect(() => artifacts(channel, { ...receipt, ...patch }, version)).toThrow();
		}
	});
}

test('the mirror reacts to verified version changes and keeps recovery separate', () => {
	const workflow = Bun.YAML.parse(readFileSync('.github/workflows/github-packages.yml', 'utf8')) as {
		on: { push: unknown; schedule?: unknown };
		jobs: { select: { steps: [unknown, { run: string }] }; mirror: { permissions: unknown; steps: { if?: string }[] } };
	};
	expect(workflow.on.push).toEqual({ branches: ['develop'], paths: ['releases/state.json'] });
	expect(workflow.on.schedule).toBeUndefined();
	expect(workflow.jobs.select.steps[1].run).toContain('$now[.] != $previous[0].published[.]');
	expect(workflow.jobs.mirror.permissions).toEqual({ contents: 'read', packages: 'write' });
	expect(workflow.jobs.mirror.steps.filter((step: { if?: string }) => step.if?.includes('matrix.channel =='))).toHaveLength(3);
});

test('authenticated package metadata must prove public visibility and repository ownership', () => {
	const repository = { full_name: 'CartagoGit/yampdf' };
	expect(() => assertPublicMirror({ repository, visibility: 'public' })).not.toThrow();
	for (const visibility of ['private', 'internal', undefined]) {
		expect(() => assertPublicMirror({ repository, visibility })).toThrow('visibility');
	}
	for (const other of [null, { full_name: 'another/repository' }]) {
		expect(() => assertPublicMirror({ repository: other, visibility: 'public' })).toThrow('not linked');
	}
});
