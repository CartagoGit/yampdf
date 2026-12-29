import { afterEach, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { assertNugetContent, awaitNugetPublication, classifyNugetUploadFailure, NugetUploadFailure, inspectNugetArchive, nugetRepositoryFingerprints, NugetTransientError, observeNugetVersion } from './nuget-publication.service.ts';

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });
const version = '0.2.9';
const fingerprint = 'a'.repeat(64);
const nuspec = `<package><metadata><id>YamPdf</id><version>${version}</version></metadata></package>`;
const unsigned: [string, string][] = [['YamPdf.nuspec', nuspec], ['lib/net8.0/YamPdf.dll', 'synthetic DLL'], ['LICENSE', 'synthetic license']];
const signed: [string, string][] = [...unsigned, ['.signature.p7s', 'synthetic signature']];
function packageFile(entries: [string, string][], name = 'YamPdf.0.2.9.nupkg') {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-nuget-test-'));
	roots.push(root);
	const path = join(root, name);
	execFileSync('python3', ['-c', 'import json,sys,zipfile; z=zipfile.ZipFile(sys.argv[1],"w"); [z.writestr(n,v) for n,v in json.loads(sys.argv[2])]; z.close()', path, JSON.stringify(entries)], { stdio: 'pipe' });
	return path;
}

test('NuGet repository signature changes ZIP bytes while exact package content remains equal', () => {
	const candidate = inspectNugetArchive(packageFile(unsigned), version, false);
	const published = inspectNugetArchive(packageFile(signed), version, true);
	expect(candidate.sha256).not.toBe(published.sha256);
	expect(candidate.contentSha256).toBe(published.contentSha256);
	expect(() => assertNugetContent(candidate, published)).not.toThrow();
	const tampered = inspectNugetArchive(packageFile([...signed, ['extra.txt', 'unexpected']]), version, true);
	expect(() => assertNugetContent(candidate, tampered)).toThrow('conflicts');
});

test('archive inspection rejects absent signature, duplicate, traversal, extra nuspec and wrong version', () => {
	expect(() => inspectNugetArchive(packageFile(unsigned), version, true)).toThrow('inventory differs');
	expect(() => inspectNugetArchive(packageFile(signed), version, false)).toThrow('inventory differs');
	for (const entries of [
		[...unsigned, ['lib/net8.0/YAMPDF.dll', 'case collision']],
		[...unsigned, ['../escape', 'x']],
		[...unsigned, ['lib\\escape', 'x']],
		[...unsigned, ['other.nuspec', nuspec]],
		[['YamPdf.nuspec', nuspec.replace(version, '0.1.0')]],
	] as [string, string][][]) expect(() => inspectNugetArchive(packageFile(entries), version, false)).toThrow('inventory differs');
});

test('public observation compares all candidate content and verifies current NuGet repository fingerprint, without writes', async () => {
	const candidate = inspectNugetArchive(packageFile(unsigned), version, false);
	const archive = readFileSync(packageFile(signed));
	const reads: string[] = [];
	const request = (async (input: string) => {
		reads.push(input);
		if (input.includes('repository-signatures')) return Response.json({ allRepositorySigned: true, signingCertificates: [{ fingerprints: { '2.16.840.1.101.3.4.2.1': fingerprint } }] });
		return new Response(archive);
	}) as typeof fetch;
	let path = '';
	const observed = await observeNugetVersion(version, candidate, request, (scratch, fingerprints) => {
		path = join(scratch, 'public.nupkg');
		expect(readFileSync(path)).toEqual(archive);
		expect(fingerprints).toEqual([fingerprint]);
	});
	expect(observed.status).toBe('verified');
	expect(reads).toEqual([`https://api.nuget.org/v3-flatcontainer/yampdf/${version}/yampdf.${version}.nupkg`, 'https://api.nuget.org/v3-index/repository-signatures/5.0.0/index.json']);
	expect(() => readFileSync(path)).toThrow();
});

test('missing version is a read-only outcome while unsafe signatures and conflicts fail closed', async () => {
	const candidate = inspectNugetArchive(packageFile(unsigned), version, false);
	const missing = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
	expect(await observeNugetVersion(version, candidate, missing)).toEqual({ status: 'missing' });
	const unavailable = (async () => new Response('', { status: 503 })) as unknown as typeof fetch;
	await expect(observeNugetVersion(version, candidate, unavailable)).rejects.toBeInstanceOf(NugetTransientError);
	const badPolicy = (async () => Response.json({ allRepositorySigned: false, signingCertificates: [] })) as unknown as typeof fetch;
	await expect(nugetRepositoryFingerprints(badPolicy)).rejects.toThrow('policy differs');
	const archive = readFileSync(packageFile([...signed, ['extra.txt', 'unexpected']]));
	const conflict = (async () => new Response(archive)) as unknown as typeof fetch;
	await expect(observeNugetVersion(version, candidate, conflict)).rejects.toThrow('conflicts');
});

test('publication observer retries transient absence, but never retries conflicting content', async () => {
	const archive = inspectNugetArchive(packageFile(signed), version, true);
	let calls = 0;
	const pauses: number[] = [];
	const success = { status: 'verified' as const, archive, repositorySignaturesVerified: true as const };
	expect(await awaitNugetPublication(async () => {
		calls++;
		if (calls === 1) throw new NugetTransientError('temporarily unavailable');
		return calls === 2 ? { status: 'missing' } : success;
	}, async ms => { pauses.push(ms); })).toEqual(success);
	expect(pauses).toEqual([2000, 4000]);
	calls = 0;
	await expect(awaitNugetPublication(async () => { calls++; throw new Error('conflicting bytes'); }, async () => {})).rejects.toThrow('conflicting bytes');
	expect(calls).toBe(1);
});

test('post-upload observation preserves the historical timeout and caps missing or transient reads', async () => {
	let calls = 0;
	let elapsed = 0;
	const pauses: number[] = [];
	await expect(awaitNugetPublication(async () => {
		calls++;
		if (calls % 2 === 0) throw new NugetTransientError('temporarily unavailable');
		return { status: 'missing' };
	}, async ms => { pauses.push(ms); elapsed += ms; }, () => elapsed))
		.rejects.toThrow(/^Exact public NuGet package did not become visible within the bounded observation window$/);
	expect(calls).toBe(34);
	expect(pauses).toEqual([2000, 4000, 8000, 16000, ...Array(29).fill(30_000)]);
	expect(elapsed).toBe(900_000);
});

test('slow registry reads count against the deadline and a late timer never starts another request', async () => {
	let elapsed = 0, calls = 0;
	const pauses: number[] = [];
	await expect(awaitNugetPublication(async () => {
		calls++;
		elapsed += 20_000;
		return { status: 'missing' };
	}, async ms => { pauses.push(ms); elapsed += ms + 1; }, () => elapsed)).rejects.toThrow('bounded observation window');
	expect(calls).toBeLessThan(34);
	expect(pauses.at(-1)).toBeLessThan(30_000);
	expect(elapsed).toBe(900_001);
});

import { publishNugetCandidate, validateNugetConsumerProof, type AdmittedNugetCandidate, type NugetPublicationDependencies } from './nuget-publication.script.ts';

function publicationFixture() {
	const path = packageFile(unsigned);
	const identity = inspectNugetArchive(path, version, false);
	const candidate: AdmittedNugetCandidate = {
		version, tag: `dotnet/v${version}`, commit: 'a'.repeat(40), promotion: 75, certifiedCandidate: 'b'.repeat(40), status: 'awaiting-registry-verification',
		archives: [{ kind: 'archive', name: `YamPdf.${version}.nupkg`, bytes: identity.bytes, sha256: identity.sha256 }],
		directory: join(path, '..'), path, archive: { kind: 'archive', name: `YamPdf.${version}.nupkg`, bytes: identity.bytes, sha256: identity.sha256 }, identity,
		registryAuthorized: true, manifestSha256: 'b'.repeat(64), worker: { release: 'v0.37.0', revision: 'c'.repeat(40), sha256: 'c'.repeat(64), bytes: 42 },
		engine: { version: '158.0.8127.107', archiveSha256: 'd'.repeat(64) },
	};
	const phase = { bytes: 123, sha256: 'e'.repeat(64), milliseconds: 42, mergedPages: 2, mergedSha256: 'f'.repeat(64) };
	const proof = { kind: 'dotnet-private-installed-default-render-v1', status: 'passed', version, source: candidate.commit,
		packageSha256: identity.sha256, origin: '/proof/feed', manifestSha256: candidate.manifestSha256, scratchRemoved: true, runtime: '10.0.405',
		worker: candidate.worker, engine: { ...candidate.engine, binarySha256: 'a'.repeat(64), recordSha256: 'b'.repeat(64) },
		cold: { ...phase, network: 'bridge', log: 'managed cold passed: 123 bytes' }, warm: { ...phase, network: 'none', log: 'managed warm passed: 123 bytes' } };
	const observed = { status: 'verified' as const, archive: inspectNugetArchive(packageFile(signed), version, true), repositorySignaturesVerified: true as const };
	const request = { directory: candidate.directory, tag: candidate.tag, promotion: candidate.promotion, proof: '/fixture/proof.json', submissionProof: join(candidate.directory, 'submission.json'), apply: false };
	const calls: string[] = [];
	const messages: string[] = [];
	const deps: NugetPublicationDependencies = { admit: async () => candidate, observe: async () => observed,
		report: message => { messages.push(message); },
		context: () => { calls.push('context'); return { commit: 'd'.repeat(40), run: 1, attempt: 2 }; },
		source: commit => { calls.push('authority'); return { commit, promotion: 76, certifiedCandidate: 'e'.repeat(40), authorized: true }; },
		proof: () => { calls.push('proof'); validateNugetConsumerProof(proof, candidate, 'private', identity.sha256); return 'a'.repeat(64); },
		ancestor: () => { calls.push('ancestor'); }, credential: () => { calls.push('credential'); return 'synthetic-temporary-token'; },
		upload: (scratch, file) => { calls.push('upload'); expect(readFileSync(join(scratch, file))).toEqual(readFileSync(candidate.path)); }, pause: async () => {} };
	return { candidate, proof, observed, request, calls, messages, deps };
}

test('actual NuGet proof requires exact installed manifest, package, worker, engine, operations and physically offline warm', () => {
	const { candidate, proof } = publicationFixture();
	expect(validateNugetConsumerProof(proof, candidate, 'private', candidate.identity.sha256)).toEqual(proof);
	for (const wrong of [{ ...proof, source: 'wrong' }, { ...proof, packageSha256: 'wrong' }, { ...proof, scratchRemoved: false }, { ...proof, warm: { ...proof.warm, network: 'bridge' } }, { ...proof, cold: { ...proof.cold, mergedPages: 1 } }, { ...proof, engine: { ...proof.engine, archiveSha256: 'wrong' } }])
		expect(() => validateNugetConsumerProof(wrong, candidate, 'private', candidate.identity.sha256)).toThrow('differs');
});

test('valid NuGet plan and verified existing signed public version never obtain credentials', async () => {
	const { request, deps, calls } = publicationFixture();
	expect(await publishNugetCandidate(request, undefined, deps)).toMatchObject({ registryWrites: 0, needsWrite: false });
	expect(calls).toEqual(['proof']);
	expect(await publishNugetCandidate({ ...request, apply: true }, undefined, deps)).toMatchObject({ uploaded: false, observation: { status: 'verified' } });
	expect(calls).toEqual(['proof', 'proof', 'context', 'authority', 'ancestor']);
});

test('an apply without an absolute journal destination fails before credentials or upload', async () => {
	const { request, deps, calls } = publicationFixture();
	deps.observe = async () => ({ status: 'missing' });
	await expect(publishNugetCandidate({ ...request, apply: true, submissionProof: 'relative.json' }, undefined, deps)).rejects.toThrow('submission proof output');
	expect(calls).toEqual(['proof']);
});

test('missing public package obtains one credential only after exact approval and observes immutable signed content', async () => {
	const { request, deps, calls, observed } = publicationFixture();
	let reads = 0;
	deps.pause = async () => { throw new Error('Already visible package must not wait'); };
	deps.observe = async () => ++reads === 1 ? { status: 'missing' } : observed;
	expect(await publishNugetCandidate({ ...request, apply: true }, undefined, deps)).toMatchObject({ uploaded: true, observation: { status: 'verified' } });
	expect(calls).toEqual(['proof', 'context', 'authority', 'ancestor', 'authority', 'credential', 'upload']);
	expect(reads).toBe(2);
});

test('an accepted submission can take nine minutes to become public with just one upload', async () => {
	const { request, deps, calls, messages, observed } = publicationFixture();
	let elapsed = 0;
	deps.pause = async ms => { elapsed += ms; };
	deps.observe = async () => {
		if (elapsed >= 540_000) return observed;
		if (elapsed > 0) expect(JSON.parse(readFileSync(request.submissionProof, 'utf8')).status).toBe('accepted');
		return { status: 'missing' };
	};
	expect(await publishNugetCandidate({ ...request, apply: true }, undefined, deps)).toMatchObject({ uploaded: true, observation: observed });
	expect(elapsed).toBe(540_000);
	expect(calls.filter(action => action === 'credential' || action === 'upload')).toEqual(['credential', 'upload']);
	expect(messages).toEqual([expect.stringContaining(`NuGet accepted YamPdf ${version}. Waiting for the signed public package.`)]);
});

test('NuGet denied proof or unauthorized main never obtains credentials or uploads', async () => {
	const { request, deps, calls } = publicationFixture();
	deps.observe = async () => ({ status: 'missing' });
	deps.source = commit => ({ commit, promotion: 76, certifiedCandidate: 'e'.repeat(40), authorized: false });
	await expect(publishNugetCandidate({ ...request, apply: true }, undefined, deps)).rejects.toThrow('unauthorized');
	expect(calls).toEqual(['proof', 'context']);
	deps.proof = () => { throw new Error('proof differs'); };
	await expect(publishNugetCandidate({ ...request, apply: true }, undefined, deps)).rejects.toThrow('proof differs');
	expect(calls).toEqual(['proof', 'context']);
});

test('only allowlisted upload failure diagnostics survive raw secret-bearing subprocess output', () => {
	const error = classifyNugetUploadFailure({ stdout: 'token secret-123', stderr: 'Response status code does not indicate success: 403 (Forbidden). token secret-123' });
	expect(error.diagnostic).toBe('http-403'); expect(error.definitive).toBe(true);
	expect(error.message).not.toContain('secret-123');
	expect(classifyNugetUploadFailure({ code: 'ETIMEDOUT', message: 'secret-123' }).diagnostic).toBe('timeout');
	expect(classifyNugetUploadFailure(new Error('secret-123')).diagnostic).toBe('unknown');
});

for (const status of ['accepted', 'uncertain', 'rejected', 'already-public'] as const) test(`trusted NuGet durable submission journal ${status} before visibility wait`, async () => {
	const { request, deps, observed, candidate, messages } = publicationFixture();
	const path = join(candidate.directory, 'submission.json');
	let reads = 0, uploads = 0;
	deps.observe = async () => {
		reads++;
		if (status === 'already-public') return observed;
		if (reads === 1) return { status: 'missing' };
		expect(JSON.parse(readFileSync(path, 'utf8')).status).toBe(status);
		return status === 'rejected' || status === 'accepted' ? { status: 'missing' } : observed;
	};
	deps.upload = () => {
		expect(JSON.parse(readFileSync(path, 'utf8')).status).toBe('prepared');
		uploads++;
		if (status === 'uncertain') throw new NugetUploadFailure('timeout');
		if (status === 'rejected') throw new NugetUploadFailure('http-403');
	};
	const work = publishNugetCandidate({ ...request, apply: true, submissionProof: path }, undefined, deps);
	if (status === 'rejected') await expect(work).rejects.toThrow('http-403');
	else if (status === 'accepted') await expect(work).rejects.toThrow('bounded observation window');
	else await expect(work).resolves.toMatchObject({ observation: { status: 'verified' } });
	const raw = readFileSync(path, 'utf8');
	expect(raw).not.toContain('synthetic-temporary-token');
	expect(JSON.parse(raw)).toMatchObject({ kind: 'nuget-submission', schemaVersion: 1, status, candidateArchive: candidate.identity, privateProofSha256: 'a'.repeat(64), run: 1, attempt: 2 });
	expect(uploads).toBe(status === 'already-public' ? 0 : 1);
	if (status === 'accepted') expect(messages).toEqual([expect.stringContaining('recover this attempt without resubmitting')]);
	else if (status === 'uncertain') expect(messages).toEqual([expect.stringContaining('outcome uncertain (timeout)')]);
	else expect(messages).toEqual([]);
});
