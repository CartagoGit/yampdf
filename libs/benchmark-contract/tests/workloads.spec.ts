import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { expect, test } from 'bun:test';
import { compileCapabilityCatalog } from '../../capabilities/capability-compiler.service.ts';
import { compareEligibility } from '../comparability.service.ts';
import { describeCorpus, fixtureMembers, generatePdfCorpus } from '../corpus.service.ts';
import type { BenchmarkRun, BenchmarkSample } from '../evidence.model.ts';
import { BENCHMARK_SCHEMA_VERSION } from '../workload.model.ts';
import type { BenchmarkWorkload } from '../workload.model.ts';
import { benchmarkWorkloads } from '../workloads.registry.ts';

const root = join(import.meta.dir, '../../..');
const catalog = await compileCapabilityCatalog(root);
const workloads = benchmarkWorkloads(catalog);

function workload(id: string): BenchmarkWorkload {
	const entry = workloads.find((entry) => entry.id === id);
	if (!entry) throw new Error(`Unknown test workload: ${id}`);
	return entry;
}

const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

test('loads benchmark operations from the product catalog, including optional and transport-specific operations', () => {
	expect(new Set(workloads.map(({ id }) => id)).size).toBe(workloads.length);
	expect(workload('verify-synthetic-signatures').target).toEqual({ kind: 'sdk', operation: 'verifySignatures' });
	expect(workload('select-and-arrange').target).toEqual({ kind: 'sdk', operation: 'arrangePages' });
	expect(workload('view-first-page-of-large-pdf').fixture).toEqual({ kind: 'derived', fromWorkload: 'repeat-400000-pages' });
	expect(() => benchmarkWorkloads({ operations: catalog.operations.filter(({ id }) => id !== 'mergeFiles') })).toThrow('Unknown capability mergeFiles');
});

test('represents file and memory cohorts independently, with explicit scale and repeat controls', () => {
	for (const io of ['files', 'memory']) {
		for (const [scale, documents] of [['smoke', 10], ['standard', 1_000], ['extended', 150_000]] as const) {
			const distinct = workload(`merge-${io}-distinct-${documents}`);
			const repeated = workload(`merge-${io}-repeated-${documents}`);
			expect(distinct).toMatchObject({ io, scale, fixture: { documents, distribution: 'distinct' }, expectation: { pageCount: documents, preserveAnnotations: true, preserveFormFields: true } });
			expect(repeated).toMatchObject({ io, scale, fixture: { documents, distribution: 'repeated', variant: 'plain' }, expectation: { pageCount: documents, preserveAnnotations: false, preserveFormFields: false } });
		}
	}
	expect(workload('repeat-400000-pages')).toMatchObject({ io: 'files', scale: 'extended', expectation: { copies: 200_000, sourcePages: 2 } });
	expect(workload('view-first-page-of-large-pdf')).toMatchObject({ io: 'range', expectation: { pageCount: 400_000, visiblePage: 1 } });
});

test('generates real deterministic PDF bytes with different marks, boxes, rotation, links and form fields', async () => {
	const entry = workload('merge-files-distinct-10');
	if (entry.fixture.kind !== 'pdf') throw new Error('Merge corpus requires PDFs');
	const members = [...generatePdfCorpus(entry.fixture)];
	const raw = members.map(({ bytes }) => Buffer.from(bytes).toString('ascii'));
	expect(members).toHaveLength(10);
	expect(new Set(members.map(({ bytes }) => hash(bytes))).size).toBe(10);
	expect(raw.join('\n')).toContain('/Rotate 270');
	expect(raw.join('\n')).toContain('/CropBox [');
	expect(raw.join('\n')).toContain('/Subtype /Link');
	expect(raw.join('\n')).toContain('/AcroForm << /Fields');
	for (const [index, document] of raw.entries()) {
		const xref = Number(/startxref\n(\d+)/u.exec(document)?.[1]);
		expect(document.slice(xref, xref + 4)).toBe('xref');
		expect(document).toContain(`document ${index + 1} page 1`);
	}
	const receipt = await describeCorpus(entry, members);
	expect(await describeCorpus(entry, fixtureMembers(root, entry.fixture))).toEqual(receipt);
	expect((await describeCorpus(entry, [...members].reverse())).sha256).not.toBe(receipt.sha256);
	expect((await describeCorpus(entry, generatePdfCorpus({ ...entry.fixture, seed: entry.fixture.seed + 1 }))).sha256).not.toBe(receipt.sha256);
	await expect(describeCorpus(entry, members.slice(0, -1))).rejects.toThrow('Expected 10 members');
});

test('streams all 150,000 byte-distinct inputs and keeps repeated inputs as a separate exact control', async () => {
	const entry = workload('merge-files-distinct-150000');
	if (entry.fixture.kind !== 'pdf') throw new Error('Merge corpus requires PDFs');
	const names: string[] = [];
	const observed = new Set<string>();
	const recipe = entry.fixture;
	function* observe() {
		for (const member of generatePdfCorpus(recipe)) {
			if (observed.size === 0 || observed.size === recipe.documents - 1) names.push(member.name);
			observed.add(hash(member.bytes));
			yield member;
		}
	}
	const receipt = await describeCorpus(entry, observe());
	expect(receipt.members).toBe(150_000);
	expect(observed.size).toBe(150_000);
	expect(names).toEqual(['document-000001.pdf', 'document-150000.pdf']);
	const repeated = workload('merge-files-repeated-10');
	if (repeated.fixture.kind !== 'pdf') throw new Error('Merge corpus requires PDFs');
	const control = [...generatePdfCorpus(repeated.fixture)];
	expect(new Set(control.map(({ bytes }) => hash(bytes))).size).toBe(1);
	expect(Buffer.from(control[0]!.bytes).toString('ascii')).not.toContain('/Annots');
	const original = control[1]!.bytes[0];
	control[0]!.bytes[0] = 0;
	expect(control[1]!.bytes[0]).toBe(original);
}, 30_000);

test('uses real local HTML assets and synthetic signed verification input', async () => {
	for (const id of ['html-invoice', 'html-label', 'html-report', 'html-multilingual', 'verify-synthetic-signatures']) {
		const entry = workload(id);
		const receipt = await describeCorpus(entry, fixtureMembers(root, entry.fixture));
		expect(receipt.bytes).toBeGreaterThan(300);
		expect(receipt.sha256).toMatch(/^[a-f0-9]{64}$/u);
	}
	const label = workload('html-label');
	const [html, image] = await Array.fromAsync(fixtureMembers(root, label.fixture));
	expect(Buffer.from(html!.bytes).toString()).toContain(`src="${image!.name}"`);
	expect([...image!.bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
	const derived = workload('view-first-page-of-large-pdf');
	await expect(Array.fromAsync(fixtureMembers(root, derived.fixture))).rejects.toThrow('repeat-400000-pages');
});

const sha = 'a'.repeat(64);
const peerSha = 'b'.repeat(64);
const scene = workload('merge-memory-distinct-10');
const corpus = await describeCorpus(scene, fixtureMembers(root, scene.fixture));
const sample: BenchmarkSample = {
	status: 'valid', trial: 0, orderInTrial: 0, outputSha256: sha,
	metrics: { wallMs: 200, firstOutputMs: 100, startupMs: null, cpuMs: 100, processTreeMemoryBytes: null, scratchBytes: null, outputBytes: 512 },
	oracles: [{ oracle: 'independent PDF inspector', kind: 'semantic', outcome: 'pass', evidenceSha256: sha }],
};
const run: BenchmarkRun & { readonly status: 'full' } = {
	schemaVersion: BENCHMARK_SCHEMA_VERSION, status: 'full', generatedAt: '2026-12-13T00:00:00Z', pairingSha256: sha, workload: scene, corpus, samples: [sample],
	adapter: {
		id: 'candidate-ts', implementation: 'YamPdf', version: '0.20.0', language: 'ts', runtime: 'Node.js 22', engine: null, license: 'BSD-3-Clause', installedBytes: 512,
		source: { kind: 'candidate', commit: 'a'.repeat(40), archiveSha256: sha }, install: ['test install'], invocation: ['test run'], sourceExample: 'mergeBytes(inputs)',
	},
	environment: {
		operatingSystem: 'Linux', architecture: 'x64', cpu: 'test CPU', isolation: 'exclusive core', corpusStorage: 'test disk',
		toolchainSha256: sha, fontInventorySha256: sha,
		profile: { mode: 'warm', fileCache: 'warm', measure: 'operation', concurrency: 1, wallLimitMs: 10_000, memoryLimitBytes: 1024, warmups: 1, trials: 1 },
	},
	settings: { preserveLinks: true, preserveForms: true },
};
const peer = {
	...run,
	adapter: { ...run.adapter, id: 'alternate-ts', implementation: 'Test comparator', version: '8.0.0', source: { kind: 'registry', registry: 'test', archiveSha256: peerSha } as const },
	samples: [{ ...sample, orderInTrial: 1, outputSha256: peerSha }],
};

test('compares valid paired observations despite implementation and PDF byte differences', () => {
	expect(compareEligibility(run, peer)).toEqual({ status: 'comparable' });
	expect(compareEligibility(run, { ...peer, pairingSha256: peerSha }).status).toBe('unpaired');
	expect(compareEligibility(run, { ...peer, settings: { ...peer.settings, preserveLinks: false } }).status).toBe('workload-mismatch');
	expect(compareEligibility(run, { ...peer, corpus: { ...peer.corpus, sha256: peerSha } }).status).toBe('workload-mismatch');
	expect(compareEligibility(run, { ...peer, adapter: { ...peer.adapter, language: 'python' } }).status).toBe('language-mismatch');
	expect(compareEligibility(run, { ...peer, environment: { ...peer.environment, architecture: 'arm64' } }).status).toBe('environment-mismatch');
	expect(compareEligibility(run, { ...peer, environment: { ...peer.environment, profile: { ...peer.environment.profile, mode: 'cold' } } }).status).toBe('environment-mismatch');
	expect(compareEligibility(run, { ...peer, samples: [sample] }).status).toBe('incomplete-evidence');
	expect(compareEligibility(run, { ...peer, samples: [{ ...sample, orderInTrial: 1, oracles: [] }] }).status).toBe('incomplete-evidence');
	if (sample.status !== 'valid') throw new Error('Sample fixture requires successful oracle observations');
	const oracle = sample.oracles[0]!;
	expect(compareEligibility(run, { ...peer, samples: [{ ...sample, orderInTrial: 1, oracles: [oracle, oracle] }] }).status).toBe('incomplete-evidence');
	expect(compareEligibility(run, { ...peer, samples: [{ ...sample, orderInTrial: 1, oracles: [oracle, { ...oracle, oracle: 'Signature oracle', kind: 'signature' }] }] }).status).toBe('incomplete-evidence');
});

test('keeps missing, unsupported, partial, skipped, timed out and invalid observations out of comparisons', () => {
	expect(compareEligibility(run, undefined)).toEqual({ status: 'missing' });
	const { samples, ...identity } = peer;
	for (const status of ['unsupported', 'not-run'] as const) {
		expect(compareEligibility(run, { ...identity, status, reason: 'classified' })).toEqual({ status: 'unavailable', left: 'full', right: status });
	}
	for (const status of ['partial', 'timed-out', 'invalid'] as const) {
		expect(compareEligibility(run, { ...identity, status, reason: 'classified', samples })).toEqual({ status: 'unavailable', left: 'full', right: status });
	}
});
