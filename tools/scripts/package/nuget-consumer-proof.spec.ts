import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseNugetConsumerArgs } from './nuget-consumer-proof.script.ts';
import { proveNugetConsumer, type NugetConsumerDependencies } from './nuget-consumer-proof.service.ts';
import type { AdmittedNugetCandidate } from './nuget-publication.script.ts';

const version = '0.2.9';
const unsigned = { sha256: 'a'.repeat(64), bytes: 42, contentSha256: 'b'.repeat(64), members: 6 };
const signed = { ...unsigned, sha256: 'c'.repeat(64), bytes: 46 };
const artifact = { kind: 'archive' as const, name: `YamPdf.${version}.nupkg`, bytes: unsigned.bytes, sha256: unsigned.sha256 };
const candidate: AdmittedNugetCandidate = { version, tag: `dotnet/v${version}`, commit: 'a'.repeat(40), promotion: 75, certifiedCandidate: 'b'.repeat(40), status: 'awaiting-registry-verification',
	archives: [artifact], directory: '/fixture', path: `/fixture/${artifact.name}`, archive: artifact, identity: unsigned, registryAuthorized: true,
	manifestSha256: 'b'.repeat(64), worker: { release: 'v0.37.0', revision: 'c'.repeat(40), sha256: 'c'.repeat(64), bytes: 42 },
	engine: { version: '158.0.8127.107', archiveSha256: 'd'.repeat(64) } };
const request = { directory: '/fixture', tag: candidate.tag, promotion: candidate.promotion, apply: false } as const;
function fixture(mode: 'valid' | 'missing' | 'changed' | 'wrong-source' | 'warm-bridge' | 'unclean' = 'valid') {
	const events: string[] = [];
	let scratch = '';
	let observed = 0;
	let raw: Buffer | undefined;
	const deps: NugetConsumerDependencies = {
		admit: async () => { events.push('admit'); return candidate; },
		observe: async () => {
			events.push('observe'); observed++;
			return mode === 'missing' ? { status: 'missing' } : { status: 'verified', repositorySignaturesVerified: true,
				archive: mode === 'changed' && observed === 2 ? { ...signed, sha256: 'f'.repeat(64) } : signed };
		},
		git: args => { expect(args).toEqual(['merge-base', '--is-ancestor', candidate.commit, 'refs/remotes/origin/main']); events.push('ancestor'); return ''; },
		fixture: () => (scratch = mkdtempSync(join(tmpdir(), 'yampdf-nuget-consumer-test-'))),
		remove: path => { if (mode !== 'unclean') rmSync(path, { recursive: true, force: true }); },
		runHistorical: (path, admitted, origin) => {
			expect(path).toBe(scratch); expect(admitted).toBe(candidate); events.push(origin);
			const phase = { bytes: 123, sha256: 'e'.repeat(64), milliseconds: 42, mergedPages: 2, mergedSha256: 'f'.repeat(64) };
			raw = Buffer.from(JSON.stringify({ kind: `dotnet-${origin}-installed-default-render-v1`, status: 'passed', version, source: mode === 'wrong-source' ? 'wrong' : candidate.commit,
				packageSha256: origin === 'public' ? signed.sha256 : unsigned.sha256, origin: origin === 'public' ? 'https://api.nuget.org/v3/index.json' : '/proof/feed',
				manifestSha256: candidate.manifestSha256, scratchRemoved: true, runtime: '10.0.405', worker: candidate.worker,
				engine: { ...candidate.engine, binarySha256: 'a'.repeat(64), recordSha256: 'b'.repeat(64) },
				cold: { ...phase, network: 'bridge', log: 'managed cold passed: 123 bytes' }, warm: { ...phase, network: mode === 'warm-bridge' ? 'bridge' : 'none', log: 'managed warm passed: 123 bytes' } }, null, 2) + '\n');
			return raw;
		},
	};
	return { deps, events, bytes: () => raw, scratch: () => scratch, dispose: () => { if (scratch) rmSync(scratch, { recursive: true, force: true }); } };
}

for (const origin of ['private', 'public'] as const) test(`shared NuGet ${origin} proof retains exact historical bytes and removes clone`, async () => {
	const { deps, events, bytes, scratch, dispose } = fixture();
	try {
		const result = await proveNugetConsumer(origin, request, '/fixture', deps);
		expect(result.archive).toEqual(origin === 'public' ? signed : unsigned);
		expect(result.bytes).toEqual(bytes()!);
		expect(result.proof).toMatchObject({ version, source: candidate.commit, scratchRemoved: true });
		expect(events).toEqual(origin === 'public' ? ['admit', 'ancestor', 'observe', 'public', 'observe'] : ['admit', 'ancestor', 'private']);
		expect(existsSync(scratch())).toBe(false);
	} finally { dispose(); }
});

for (const mode of ['missing', 'changed', 'wrong-source', 'warm-bridge', 'unclean'] as const) test(`shared NuGet public proof rejects ${mode}`, async () => {
	const { deps, scratch, dispose } = fixture(mode);
	try {
		await expect(proveNugetConsumer('public', request, '/fixture', deps)).rejects.toThrow();
		if (mode !== 'unclean') expect(existsSync(scratch())).toBe(false);
	} finally { dispose(); }
});

test('NuGet wrapper cannot write a registry and requires explicit live invocation', async () => {
	const { deps, events } = fixture();
	await expect(proveNugetConsumer('public', { ...request, apply: true }, '/fixture', deps)).rejects.toThrow('read-only');
	expect(events).toEqual([]);
	const args = ['--live', '--candidate=/fixture', '--tag=dotnet/v0.2.9', '--promotion=75', '--origin=public', '--output=/fixture/proof.json'];
	expect(parseNugetConsumerArgs(args)).toEqual({ origin: 'public', output: '/fixture/proof.json', request });
	expect(() => parseNugetConsumerArgs(args.slice(1))).toThrow();
	expect(() => parseNugetConsumerArgs([...args, '--apply'])).toThrow();
});
