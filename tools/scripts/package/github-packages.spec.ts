import { readCertifiedArchive, maxArtifactBytes } from './certified-download.service.ts';
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { artifacts, assertPublicMirror } from './github-packages.script.ts';

const { publicationReceipts, published } = JSON.parse(readFileSync('releases/state.json', 'utf8'));

for (const channel of ['java', 'dotnet', 'ruby'] as const) {
	test(channel + ' uses only certified primary identities and immutable files', async () => {
		const receipt = publicationReceipts[channel];
		const version = published[channel];
		const files = artifacts(channel, receipt, version);
		expect(files).toHaveLength(channel === 'java' ? 4 : 1);
		for (const file of files) {
			expect(file.name).not.toContain('/');
			expect(file.url).toEndWith('/' + file.name);
			await expect(readCertifiedArchive(new Response(new Uint8Array(file.bytes)), file)).rejects.toThrow('conflicts');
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

const abc = { bytes: 3, sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' };

test('only staging retains the complete certified archive across chunk boundaries', async () => {
	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(Uint8Array.of(97));
			controller.enqueue(Uint8Array.of(98, 99));
			controller.close();
		},
	});
	expect(await readCertifiedArchive(new Response(stream), abc, true)).toEqual(Uint8Array.of(97, 98, 99));
	expect(stream.locked).toBe(false);
	expect(await readCertifiedArchive(new Response('abc'), abc)).toBeUndefined();
});

test('rejects missing, short, corrupt, partial or oversized responses before staging', async () => {
	for (const response of [new Response(null), new Response('ab'), new Response('abd'), new Response('abc', { status: 206 }),
		new Response('abc', { headers: { 'Content-Length': '4' } })]) {
		await expect(readCertifiedArchive(response, abc, true)).rejects.toThrow();
	}
	for (const bytes of [0, -1, 1.5, maxArtifactBytes + 1, NaN]) {
		await expect(readCertifiedArchive(new Response('abc'), { ...abc, bytes }, true)).rejects.toThrow('conflicts');
	}
});

test('cancels a chunked overrun immediately even if the server never closes', async () => {
	let cancelled = false;
	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(Uint8Array.of(97, 98));
			controller.enqueue(Uint8Array.of(99, 100));
		},
		cancel() { cancelled = true; },
	});
	await expect(readCertifiedArchive(new Response(stream), abc, true)).rejects.toThrow('conflicts');
	expect(cancelled).toBe(true);
	expect(stream.locked).toBe(false);
});
