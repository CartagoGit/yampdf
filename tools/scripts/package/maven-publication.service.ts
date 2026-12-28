import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { lstatSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mavenBundleLayout } from './registry-candidate.script.ts';
import { parseMavenPackage, parseMavenPomCoordinates } from '../../../libs/native/maven-coordinates.helper.ts';

const registry = 'https://repo.maven.apache.org/maven2/';
const portal = 'https://central.sonatype.com/api/v1/publisher/';
const shaPattern = /^[a-f0-9]{64}$/u;
const fingerprintPattern = /^(?:[A-F0-9]{40}|[A-F0-9]{64})$/u;
const deploymentPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
const deploymentStates = ['PENDING', 'VALIDATING', 'VALIDATED', 'PUBLISHING', 'PUBLISHED', 'FAILED'] as const;
const maxArtifactBytes = 64 * 1024 * 1024;
type Archive = { name: string; bytes: number; sha256: string };
export type MavenCandidate = { package: string; version: string; commit: string; coordinate: string; archives: Archive[] };
export type MavenSigningIdentity = { fingerprint: string; privateKey: string; passphrase: string };
export type MavenJournal = { identity: string; bundleSha256: null; state: 'ready'; deploymentId?: never }
	| { identity: string; bundleSha256: string; state: 'uploading' | 'submitted' | 'verified' | 'failed'; deploymentId?: string };
export interface MavenPublicationDependencies {
	request: typeof fetch;
	sleep: (milliseconds: number) => Promise<void>;
	readJournal: () => MavenJournal | null;
	writeJournal: (journal: MavenJournal) => void;
	signedBundle: () => Buffer;
	authorization: () => string;
}
const digest = (content: Uint8Array) => createHash('sha256').update(content).digest('hex');

export function mavenDeploymentState(status: unknown, deploymentId: string, candidate: Pick<MavenCandidate, 'package' | 'version'>) {
	const response = status as { deploymentId?: unknown; deploymentState?: unknown; purls?: unknown } | null;
	if (response?.deploymentId !== deploymentId) throw new Error('Maven Portal returned another deployment');
	const state = deploymentStates.find(value => value === response.deploymentState);
	if (!state) throw new Error('Maven Portal returned an unknown deployment state');
	if (state === 'PUBLISHED') {
		const purl = `pkg:maven/${candidate.package.replace(':', '/')}@${candidate.version}`;
		if (!Array.isArray(response.purls) || !response.purls.includes(purl)) {
			throw new Error('Maven deployment lacks the expected public coordinate');
		}
	}
	return state;
}

export function validateMavenAuthority(packageName: string, verifiedNamespace: unknown, fingerprint: unknown): string {
	const { group } = parseMavenPackage(packageName);
	if (verifiedNamespace !== group) throw new Error('Verified Maven namespace does not match the certified package coordinate');
	if (typeof fingerprint !== 'string' || !fingerprintPattern.test(fingerprint)) throw new Error('Approved Maven signing fingerprint is unavailable');
	return fingerprint;
}

export function prepareMavenCandidate(directory: string, packageName: string, version: string, commit: string, archives: readonly Archive[]): MavenCandidate {
	const layout = mavenBundleLayout(version, packageName);
	if (!/^[a-f0-9]{40}$/u.test(commit)) throw new Error('Maven package coordinate differs from the certified candidate layout');
	const admitted = layout.files.map(name => {
		const matches = archives.filter(item => item.name === name);
		if (matches.length !== 1) throw new Error('Missing or duplicated Maven artifact');
		const item = matches[0]!;
		if (!Number.isSafeInteger(item.bytes) || item.bytes < 1 || item.bytes > maxArtifactBytes || !shaPattern.test(item.sha256))
			throw new Error('Invalid Maven archive identity');
		readAdmittedArchive(directory, item);
		return item;
	});
	const pom = readAdmittedArchive(directory, admitted.find(file => file.name.endsWith('.pom'))!).toString('utf8');
	const { packageName: declaredPackage, version: declaredVersion } = parseMavenPomCoordinates(pom);
	if (declaredPackage !== packageName || declaredVersion !== version) throw new Error('Maven candidate POM coordinate differs');
	return { package: packageName, version, commit, coordinate: layout.coordinate, archives: admitted };
}

function readAdmittedArchive(directory: string, artifact: Archive): Buffer {
	if (!/^[\w.-]+$/u.test(artifact.name)) throw new Error('Unsafe Maven archive name');
	const path = join(directory, artifact.name);
	const metadata = lstatSync(path);
	if (!metadata.isFile() || metadata.isSymbolicLink() || metadata.size !== artifact.bytes) throw new Error('Maven archive size disagrees with certified receipt');
	const content = readFileSync(path);
	if (content.length !== artifact.bytes || digest(content) !== artifact.sha256) throw new Error('Maven archive digest disagrees with certified receipt');
	return content;
}

/** Only an exact full set of public artifacts qualifies an already published version. */
export async function inspectPublicMaven(candidate: MavenCandidate, request: typeof fetch = fetch): Promise<'missing' | 'matching'> {
	let present = 0;
	for (const item of candidate.archives) {
		const response = await request(`${registry}${candidate.coordinate}/${item.name}`, { redirect: 'error', signal: AbortSignal.timeout(30_000) });
		if (response.status === 404) continue;
		if (!response.ok || !response.body) throw new Error('Maven Central public repository unavailable');
		const reader = response.body.getReader();
		const hash = createHash('sha256');
		let count = 0;
		try {
			while (true) {
				const chunk = await reader.read();
				if (chunk.done) break;
				count += chunk.value.length;
				if (count > item.bytes) throw new Error('Public Maven artifact conflicts with certified bytes');
				hash.update(chunk.value);
			}
		} finally { await reader.cancel().catch(() => undefined); }
		if (count !== item.bytes || hash.digest('hex') !== item.sha256) throw new Error('Public Maven artifact conflicts with certified bytes');
		present++;
	}
	if (present === 0) return 'missing';
	if (present !== candidate.archives.length) throw new Error('Public Maven coordinate is incomplete; retry verification without uploading');
	return 'matching';
}

/** GPG credentials are passed via stdin in an isolated disposable home. */
export function signMavenBundle(directory: string, candidate: MavenCandidate, identity: MavenSigningIdentity): Buffer {
	if (!fingerprintPattern.test(identity.fingerprint) || !identity.privateKey.startsWith('-----BEGIN PGP PRIVATE KEY BLOCK-----')
		|| identity.privateKey.length > 256 * 1024 || !identity.passphrase || /[\r\n]/u.test(identity.passphrase))
		throw new Error('Maven signing identity is unavailable or malformed');
	const layout = mavenBundleLayout(candidate.version, candidate.package);
	if (candidate.coordinate !== layout.coordinate) throw new Error('Maven signing layout differs from the certified coordinate');
	const scratch = mkdtempSync(join(tmpdir(), 'yampdf-maven-sign-'));
	const home = join(scratch, 'gnupg');
	const bundle = join(scratch, 'bundle');
	const location = join(bundle, layout.coordinate);
	const archive = join(scratch, 'central.zip');
	const env = { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: scratch, GNUPGHOME: home, LC_ALL: 'C' };
	const command = (name: string, args: string[], input?: string) => {
		try {
			return execFileSync(name, args, { cwd: bundle, env, input, timeout: 30_000, maxBuffer: 8 * 1024 * 1024,
				stdio: ['pipe', 'pipe', 'pipe'] });
		} catch { throw new Error('Maven signing or bundle assembly failed'); }
	};
	const pgp = ['--no-options', '--homedir', home, '--batch', '--no-tty', '--pinentry-mode', 'loopback'];
	try {
		mkdirSync(home, { mode: 0o700 });
		mkdirSync(location, { recursive: true, mode: 0o700 });
		command('gpg', [...pgp, '--import'], identity.privateKey);
		const listing = command('gpg', [...pgp, '--with-colons', '--fingerprint', '--list-secret-keys']).toString();
		const primaryFingerprints = listing.split('\n').flatMap((line, index, list) =>
			line.startsWith('sec:') && list[index + 1]?.startsWith('fpr:') ? [list[index + 1]!.split(':')[9]] : []);
		if (primaryFingerprints.length !== 1 || primaryFingerprints[0] !== identity.fingerprint) throw new Error('Maven signing key differs from approved fingerprint');
		for (const artifact of candidate.archives) {
			const bytes = readAdmittedArchive(directory, artifact);
			const path = join(location, artifact.name);
			writeFileSync(path, bytes, { mode: 0o600 });
			for (const algorithm of ['md5', 'sha1']) writeFileSync(`${path}.${algorithm}`, createHash(algorithm).update(bytes).digest('hex'), { mode: 0o600 });
			command('gpg', [...pgp, '--local-user', identity.fingerprint, '--passphrase-fd', '0', '--armor', '--detach-sign', '--output', `${path}.asc`, path], `${identity.passphrase}\n`);
			const status = command('gpg', [...pgp, '--status-fd', '1', '--verify', `${path}.asc`, path]).toString();
			const valid = status.split('\n').find(line => line.startsWith('[GNUPG:] VALIDSIG '));
			if (!valid || ![valid.split(' ')[2], valid.split(' ').at(-1)].includes(identity.fingerprint)) throw new Error('Maven signature differs from approved fingerprint');
		}
		command('jar', ['--create', '--no-manifest', '--file', archive, ...layout.entries]);
		return readFileSync(archive);
	} finally {
		try { if (lstatSync(home).isDirectory()) command('gpgconf', ['--homedir', home, '--kill', 'gpg-agent']); }
		finally { rmSync(scratch, { recursive: true, force: true }); }
	}
}

/** Stable identity binds a resumed deployment to the same candidate and approved key. */
export function mavenPublicationIdentity(candidate: MavenCandidate, fingerprint: string): string {
	return digest(Buffer.from(JSON.stringify({ candidate, fingerprint })));
}

export function mavenBearer(username: string, password: string): string {
	if (!username || !password || /[:\r\n]/u.test(username) || /[\r\n]/u.test(password)) throw new Error('Maven Portal credential is unavailable');
	return `Bearer ${Buffer.from(`${username}:${password}`).toString('base64')}`;
}

export async function publishCertifiedMaven(candidate: MavenCandidate, fingerprint: string, deps: MavenPublicationDependencies) {
	const identity = mavenPublicationIdentity(candidate, fingerprint);
	let journal = deps.readJournal();
	if (journal && (journal.identity !== identity || (journal.state === 'ready' ? journal.bundleSha256 !== null || journal.deploymentId !== undefined
		: typeof journal.bundleSha256 !== 'string' || !shaPattern.test(journal.bundleSha256))
		|| !['ready', 'uploading', 'submitted', 'verified', 'failed'].includes(journal.state)
		|| (journal.deploymentId !== undefined && !deploymentPattern.test(journal.deploymentId))))
		throw new Error('Maven deployment receipt disagrees with exact candidate');
	if (!journal) {
		journal = { identity, bundleSha256: null, state: 'ready' };
		deps.writeJournal(journal);
	}
	if ((await inspectPublicMaven(candidate, deps.request)) === 'matching') return { changed: false, deploymentId: journal.deploymentId ?? null };
	if (journal.state === 'uploading' || journal.state === 'failed' || journal.state === 'verified')
		throw new Error('Previous Maven deployment is unresolved; verify Portal state before uploading again');
	const auth = deps.authorization();
	const portalRequest = async (url: string, options: RequestInit) => {
		try { return await deps.request(url, options); }
		catch { throw new Error('Maven Portal request failed; verify or resume the existing deployment'); }
	};
	if (journal.state === 'ready') {
		const bundle = deps.signedBundle();
		journal = { identity, bundleSha256: digest(bundle), state: 'uploading' };
		deps.writeJournal(journal);
		const payload = new FormData();
		payload.append('bundle', new Blob([new Uint8Array(bundle)], { type: 'application/octet-stream' }), 'central-bundle.zip');
		const upload = await portalRequest(`${portal}upload?publishingType=AUTOMATIC&name=${encodeURIComponent(`${candidate.package}:${candidate.version}`)}`,
			{ method: 'POST', headers: { Authorization: auth }, body: payload, redirect: 'error', signal: AbortSignal.timeout(120_000) });
		if (upload.status !== 201) throw new Error('Maven Portal upload did not return a deployment identity; verify Portal state before retry');
		const deploymentId = (await upload.text()).trim();
		if (!deploymentPattern.test(deploymentId)) throw new Error('Maven Portal deployment identity is invalid; verify Portal state before retry');
		journal = { ...journal, deploymentId, state: 'submitted' };
		deps.writeJournal(journal);
	}
	const deploymentId = journal.deploymentId;
	if (!deploymentId) throw new Error('Maven deployment receipt lacks an accepted deployment identity');
	const pollInterval = 10_000;
	const observationWindow = 10 * 60_000;
	const maxAttempts = observationWindow / pollInterval;
	const deadline = performance.now() + observationWindow;
	for (let attempt = 0; attempt < maxAttempts && performance.now() < deadline; attempt++) {
		const response = await portalRequest(`${portal}status?id=${deploymentId}`, { method: 'POST',
			headers: { Authorization: auth }, redirect: 'error', signal: AbortSignal.timeout(30_000) });
		if (!response.ok) throw new Error('Maven Portal status unavailable; resume the existing deployment');
		let status: unknown;
		try { status = await response.json(); } catch { throw new Error('Maven Portal returned invalid deployment status'); }
		const state = mavenDeploymentState(status, deploymentId, candidate);
		if (state === 'FAILED') {
			deps.writeJournal({ ...journal, state: 'failed' });
			throw new Error('Maven Portal validation failed; inspect the deployment in Central Portal');
		}
		if (state === 'PUBLISHED' && (await inspectPublicMaven(candidate, deps.request)) === 'matching') {
			deps.writeJournal({ ...journal, state: 'verified' });
			return { changed: true, deploymentId };
		}
		const remaining = deadline - performance.now();
		if (remaining > 0 && attempt + 1 < maxAttempts) await deps.sleep(Math.min(pollInterval, remaining));
	}
	throw new Error('Maven deployment remains pending; resume the existing deployment');
}
