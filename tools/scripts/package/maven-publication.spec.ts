import { afterEach, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { inspectPublicMaven, mavenBearer, mavenPublicationIdentity, prepareMavenCandidate, publishCertifiedMaven, signMavenBundle, validateMavenAuthority, type MavenJournal } from './maven-publication.service.ts';
import { mavenBundleLayout } from './registry-candidate.script.ts';

const digest = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
const fingerprint = 'A'.repeat(40);
const deployment = '12345678-1234-1234-1234-123456789abc';
const scratch: string[] = [];
afterEach(() => { for (const path of scratch.splice(0)) rmSync(path, { recursive: true, force: true }); });
function fixture(group = 'io.github.cartagogit') {
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-maven-publication-test-')); scratch.push(directory);
	const version = '0.99.0', packageName = `${group}:yampdf-java`;
	const bytes = new Map<string, Buffer>(mavenBundleLayout(version, packageName).files.map(name => [name, Buffer.from(name.endsWith('.pom')
		? `<project><groupId>${group}</groupId><artifactId>yampdf-java</artifactId><version>${version}</version></project>` : `test-${name}`)]));
	const archives = [...bytes].map(([name, content]) => {
		writeFileSync(join(directory, name), content);
		return { name, bytes: content.length, sha256: digest(content) };
	});
	const candidate = prepareMavenCandidate(directory, packageName, version, 'a'.repeat(40), archives);
	return { candidate, directory, archives, bytes };
}

test('namespace and fingerprint must exactly match approved package and certified POM', () => {
	const item = fixture();
	expect(validateMavenAuthority(item.candidate.package, 'io.github.cartagogit', fingerprint)).toBe(fingerprint);
	expect(item.candidate.coordinate).toBe('io/github/cartagogit/yampdf-java/0.99.0');
	expect(() => validateMavenAuthority(item.candidate.package, 'io.yampdf', fingerprint)).toThrow('namespace');
	expect(() => validateMavenAuthority(item.candidate.package, 'io.github.cartagogit', 'A'.repeat(41))).toThrow('fingerprint');
	expect(() => prepareMavenCandidate(item.directory, 'io.yampdf:yampdf-java', item.candidate.version, item.candidate.commit, item.archives)).toThrow('POM coordinate');
	const historical = fixture('io.yampdf');
	expect(historical.candidate.coordinate).toBe('io/yampdf/yampdf-java/0.99.0');
	writeFileSync(join(item.directory, item.archives[0]!.name), 'tampered');
	expect(() => prepareMavenCandidate(item.directory, item.candidate.package, item.candidate.version, item.candidate.commit, item.archives)).toThrow('size');
});

test('public coordinate observation verifies every artifact and never accepts partial or mismatched bytes', async () => {
	const item = fixture();
	const fetcher = (mode: 'missing' | 'matching' | 'partial' | 'conflict') => (async (url: string) => {
		const bytes = item.bytes.get(url.split('/').at(-1)!);
		if (mode === 'missing' || mode === 'partial' && url.endsWith('.pom')) return new Response(null, { status: 404 });
		return new Response(new Uint8Array(mode === 'conflict' ? Buffer.from('different') : bytes!));
	}) as typeof fetch;
	expect(await inspectPublicMaven(item.candidate, fetcher('missing'))).toBe('missing');
	expect(await inspectPublicMaven(item.candidate, fetcher('matching'))).toBe('matching');
	await expect(inspectPublicMaven(item.candidate, fetcher('partial'))).rejects.toThrow('incomplete');
	await expect(inspectPublicMaven(item.candidate, fetcher('conflict'))).rejects.toThrow('conflicts');
});

test('automatic deployment writes durable journal before upload, resumes status without re-upload, and verifies all public bytes', async () => {
	const item = fixture();
	let journal: MavenJournal | null = null, uploads = 0, authenticated = 0, published = false;
	let statusFails = true;
	const request = (async (url: string, init?: RequestInit) => {
		if (url.includes('/upload?')) {
			uploads++;
			expect(journal?.state).toBe('uploading');
			expect(init?.headers).toEqual({ Authorization: 'Bearer fixture' });
			expect(url).toContain('publishingType=AUTOMATIC');
			return new Response(deployment, { status: 201 });
		}
		if (url.includes('/status?')) {
			if (statusFails) return new Response(null, { status: 503 });
			published = true;
			return Response.json({ deploymentId: deployment, deploymentState: 'PUBLISHED', purls: ['pkg:maven/io.github.cartagogit/yampdf-java@0.99.0'] });
		}
		return published ? new Response(new Uint8Array(item.bytes.get(url.split('/').at(-1)!)!)) : new Response(null, { status: 404 });
	}) as typeof fetch;
	const deps = { request, sleep: async () => {}, readJournal: () => journal,
		writeJournal: (value: MavenJournal) => { journal = value; }, signedBundle: () => Buffer.from('test bundle'),
		authorization: () => { authenticated++; return 'Bearer fixture'; } };
	await expect(publishCertifiedMaven(item.candidate, fingerprint, deps)).rejects.toThrow('resume');
	expect(journal).toMatchObject({ state: 'submitted', deploymentId: deployment, identity: mavenPublicationIdentity(item.candidate, fingerprint) });
	statusFails = false;
	expect(await publishCertifiedMaven(item.candidate, fingerprint, deps)).toEqual({ changed: true, deploymentId: deployment });
	expect(uploads).toBe(1);
	expect(journal).toMatchObject({ state: 'verified' });
	expect(await publishCertifiedMaven(item.candidate, fingerprint, deps)).toEqual({ changed: false, deploymentId: deployment });
	expect(authenticated).toBe(2);
});

test('submitted deployment survives delayed indexing and remains bounded without another upload', async () => {
	const item = fixture();
	const identity = mavenPublicationIdentity(item.candidate, fingerprint);
	const submitted: MavenJournal = { identity, bundleSha256: 'd'.repeat(64), state: 'submitted', deploymentId: deployment };
	let journal: MavenJournal = submitted;
	let polls = 0;
	let visibleAfter = 34;
	const pauses: number[] = [];
	const request = (async (url: string) => {
		expect(url).not.toContain('/upload?');
		if (url.includes('/status?')) {
			polls++;
			return Response.json({ deploymentId: deployment, deploymentState: 'PUBLISHED', purls: ['pkg:maven/io.github.cartagogit/yampdf-java@0.99.0'] });
		}
		return polls >= visibleAfter ? new Response(new Uint8Array(item.bytes.get(url.split('/').at(-1)!)!)) : new Response(null, { status: 404 });
	}) as typeof fetch;
	const deps = { request, sleep: async (ms: number) => { pauses.push(ms); }, readJournal: () => journal,
		writeJournal: (value: MavenJournal) => { journal = value; }, signedBundle: () => { throw new Error('Already submitted'); },
		authorization: () => 'Bearer fixture' };
	expect(await publishCertifiedMaven(item.candidate, fingerprint, deps)).toEqual({ changed: true, deploymentId: deployment });
	expect(polls).toBe(34);
	expect(journal.state).toBe('verified');
	journal = submitted;
	polls = 0;
	pauses.length = 0;
	visibleAfter = Infinity;
	await expect(publishCertifiedMaven(item.candidate, fingerprint, deps)).rejects.toThrow('remains pending');
	expect(polls).toBe(60);
	expect(pauses).toHaveLength(59);
	expect(pauses.every(ms => ms > 0 && ms <= 10_000)).toBe(true);
	expect(journal).toEqual(submitted);
});

test('ambiguous upload retains journal and redacts provider errors, never repeats an uncertain upload', async () => {
	const item = fixture();
	let journal: MavenJournal | null = null, uploads = 0;
	const request = (async (url: string) => {
		if (url.includes('/upload?')) { uploads++; throw new Error('credential fixture-secret'); }
		return new Response(null, { status: 404 });
	}) as typeof fetch;
	const deps = { request, sleep: async () => {}, readJournal: () => journal, writeJournal: (value: MavenJournal) => { journal = value; },
		signedBundle: () => Buffer.from('test bundle'), authorization: () => mavenBearer('fixture', 'fixture-secret') };
	await expect(publishCertifiedMaven(item.candidate, fingerprint, deps)).rejects.toThrow('Portal request failed');
	expect(journal).toMatchObject({ state: 'uploading' });
	await expect(publishCertifiedMaven(item.candidate, fingerprint, deps)).rejects.toThrow('unresolved');
	expect(uploads).toBe(1);
	expect(() => mavenBearer('a\nb', 'x')).toThrow('credential');
});

test.skipIf(!Bun.which('gpg') || !Bun.which('jar'))('disposable isolated OpenPGP key signs only exact certified artifacts', () => {
	const item = fixture();
	const home = join(item.directory, 'fixture-gnupg');
	mkdirSync(home, { mode: 0o700 });
	const passphrase = 'disposable-fixture-passphrase';
	const pgp = ['--no-options', '--homedir', home, '--batch', '--pinentry-mode', 'loopback', '--passphrase', passphrase];
	try {
		execFileSync('gpg', [...pgp, '--quick-generate-key', 'YamPdf test fixture <fixture@example.invalid>', 'ed25519', 'sign', '0'], { stdio: 'ignore' });
		const listing = execFileSync('gpg', [...pgp, '--with-colons', '--fingerprint', '--list-secret-keys']).toString();
		const actualFingerprint = listing.split('\n').find(line => line.startsWith('fpr:'))!.split(':')[9]!;
		const key = execFileSync('gpg', [...pgp, '--armor', '--export-secret-keys', actualFingerprint]).toString();
		expect(() => signMavenBundle(item.directory, item.candidate, { fingerprint, privateKey: key, passphrase })).toThrow('fingerprint');
		const bundle = signMavenBundle(item.directory, item.candidate, { fingerprint: actualFingerprint, privateKey: key, passphrase });
		const path = join(item.directory, 'fixture.zip');
		writeFileSync(path, bundle);
		expect(execFileSync('unzip', ['-Z1', path]).toString().trim().split('\n').sort()).toEqual(mavenBundleLayout(item.candidate.version, item.candidate.package).entries.sort());
		for (const artifact of item.archives) {
			const name = `${item.candidate.coordinate}/${artifact.name}`;
			expect(digest(execFileSync('unzip', ['-p', path, name]))).toBe(artifact.sha256);
			expect(execFileSync('unzip', ['-p', path, `${name}.asc`]).toString()).toContain('BEGIN PGP SIGNATURE');
		}
	} finally { execFileSync('gpgconf', ['--homedir', home, '--kill', 'gpg-agent']); }
});

test('previous upload-bearing workflow attempts must have exact recoverable journal', async () => {
	const { recoverMavenJournal } = await import('./maven-publication.script.ts');
	const item = fixture();
	const identity = mavenPublicationIdentity(item.candidate, fingerprint);
	const tag = 'java/v0.99.0';
	const history = { total_count: 2, workflow_runs: [
		{ id: 8, run_attempt: 1, display_title: `Maven Central ${tag} (publish)`, head_sha: 'a'.repeat(40), status: 'completed' },
		{ id: 9, run_attempt: 2, display_title: `Maven Central ${tag} (publish)`, head_sha: 'b'.repeat(40), status: 'in_progress' },
	] };
	const read = (path: string) => path.includes('workflows') ? history : { total_count: 1, jobs: [
		{ name: 'publish', steps: [{ name: 'Publish Maven artifacts', conclusion: path.includes('/runs/8/') ? 'skipped' : 'failure' }] },
	] };
	const receipt: MavenJournal = { identity, bundleSha256: 'd'.repeat(64), state: 'submitted', deploymentId: deployment };
	expect(recoverMavenJournal(tag, 9, 2, identity, '2026-01-01', read,
		(run, attempt) => { expect(run).toBe(9); expect(attempt).toBe(1); return Buffer.from(JSON.stringify(receipt)); })).toEqual(receipt);
	expect(() => recoverMavenJournal(tag, 9, 2, identity, '2026-01-01', read, () => { throw new Error('missing'); })).toThrow('lacks a recoverable');
	expect(() => recoverMavenJournal(tag, 9, 2, identity, '2026-01-01', read, () => Buffer.from(JSON.stringify({ ...receipt, identity: 'incorrect' })))).toThrow('conflict');
});

test('failure before upload leaves durable ready journal and can retry signing without uncertainty', async () => {
	const item = fixture();
	let journal: MavenJournal | null = null, uploads = 0, published = false;
	let signingFails = true;
	const request = (async (url: string) => {
		if (url.includes('/upload?')) { uploads++; return new Response(deployment, { status: 201 }); }
		if (url.includes('/status?')) { published = true; return Response.json({ deploymentId: deployment, deploymentState: 'PUBLISHED', purls: ['pkg:maven/io.github.cartagogit/yampdf-java@0.99.0'] }); }
		return published ? new Response(new Uint8Array(item.bytes.get(url.split('/').at(-1)!)!)) : new Response(null, { status: 404 });
	}) as typeof fetch;
	const deps = { request, sleep: async () => {}, readJournal: () => journal, writeJournal: (value: MavenJournal) => { journal = value; },
		authorization: () => 'Bearer fixture', signedBundle: () => { if (signingFails) throw new Error('Fixture signer failure'); return Buffer.from('bundle'); } };
	await expect(publishCertifiedMaven(item.candidate, fingerprint, deps)).rejects.toThrow('Fixture signer');
	expect(journal).toMatchObject({ state: 'ready', bundleSha256: null });
	expect(uploads).toBe(0);
	signingFails = false;
	expect(await publishCertifiedMaven(item.candidate, fingerprint, deps)).toEqual({ changed: true, deploymentId: deployment });
	expect(uploads).toBe(1);
});

test('transient public observation failure is recorded as no upload and never reads credentials', async () => {
	const item = fixture();
	let journal: MavenJournal | null = null, authenticated = 0;
	const request = (async (_url: string) => new Response(null, { status: 503 })) as typeof fetch;
	const deps = { request, sleep: async () => {}, readJournal: () => journal, writeJournal: (value: MavenJournal) => { journal = value; },
		authorization: () => { authenticated++; return 'Bearer fixture'; }, signedBundle: () => Buffer.from('unused') };
	await expect(publishCertifiedMaven(item.candidate, fingerprint, deps)).rejects.toThrow('public repository unavailable');
	expect(journal).toMatchObject({ state: 'ready', bundleSha256: null });
	expect(authenticated).toBe(0);
});
