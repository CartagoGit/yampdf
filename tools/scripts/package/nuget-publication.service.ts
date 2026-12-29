import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runPhpProofToolbox } from './php-default-render-proof.script.ts';

export const nugetPackage = 'YamPdf';
export const nugetSource = 'https://api.nuget.org/v3/index.json';
const repositorySignatures = 'https://api.nuget.org/v3-index/repository-signatures/5.0.0/index.json';
const archiveLimit = 64 * 1024 * 1024;
const digestPattern = /^[a-f0-9]{64}$/u;
const versionPattern = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:alpha|beta)\.(?:0|[1-9]\d*))?$/u;
export const nugetSha256 = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');

/** Necessity: inspect the provider ZIP/nuspec format using the existing stdlib, without extracting user paths. */
const packageInspector = String.raw`
import hashlib,json,pathlib,stat,sys,xml.etree.ElementTree as ET,zipfile
path,version,signed=sys.argv[1:]
with zipfile.ZipFile(path) as archive:
    entries=archive.infolist()
    assert 0<len(entries)<=4096
    names=set(); contents=[]; total=0; signature=False; metadata=None
    for entry in entries:
        name=entry.filename
        parts=name.split('/')
        assert name and len(name)<=4096 and not any(ord(c)<32 or c in '\\:' for c in name)
        assert all(part not in ('','.','..') for part in parts) and not entry.is_dir()
        assert name.casefold() not in names and not (entry.flag_bits&1)
        names.add(name.casefold())
        kind=(entry.external_attr>>16)&0o170000
        assert kind in (0,stat.S_IFREG)
        total+=entry.file_size
        assert entry.file_size<=64*1024*1024 and total<=128*1024*1024
        data=archive.read(entry)
        assert len(data)==entry.file_size
        if name=='.signature.p7s':
            assert signed=='true' and data
            signature=True
            continue
        assert name.casefold()!='.signature.p7s'
        if name.lower().endswith('.nuspec'):
            assert metadata is None and '/' not in name and len(data)<=1024*1024
            xml=ET.fromstring(data)
            nodes=[child for child in xml if child.tag.rsplit('}',1)[-1]=='metadata']
            assert len(nodes)==1
            fields={}
            for child in nodes[0]:
                field=child.tag.rsplit('}',1)[-1]
                if field in ('id','version'):
                    assert field not in fields
                    fields[field]=child.text
            metadata=fields
        contents.append([name,len(data),hashlib.sha256(data).hexdigest()])
    assert metadata=={'id':'YamPdf','version':version}
    assert signature==(signed=='true')
    contents.sort()
    print(json.dumps({'contentSha256':hashlib.sha256(json.dumps(contents,separators=(',',':'),ensure_ascii=True).encode()).hexdigest(),'members':len(contents)},separators=(',',':')))
`;

export interface NugetArchiveIdentity {
	sha256: string;
	bytes: number;
	contentSha256: string;
	members: number;
}

export function inspectNugetArchive(path: string, version: string, signed: boolean): NugetArchiveIdentity {
	if (!versionPattern.test(version)) throw new Error('Invalid independently released NuGet version');
	const metadata = lstatSync(path);
	if (!metadata.isFile() || metadata.size < 1 || metadata.size > archiveLimit) throw new Error('NuGet archive exceeds its bound');
	const bytes = readFileSync(path);
	if (bytes.length !== metadata.size) throw new Error('NuGet archive changed during inspection');
	try {
		const identity = JSON.parse(execFileSync('python3', ['-I', '-c', packageInspector, path, version, String(signed)], {
			encoding: 'utf8', timeout: 15_000, maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
		}));
		if (!digestPattern.test(identity.contentSha256) || !Number.isSafeInteger(identity.members) || identity.members < 1) throw new Error('Invalid archive inventory');
		return { sha256: nugetSha256(bytes), bytes: bytes.length, contentSha256: identity.contentSha256, members: identity.members };
	} catch { throw new Error('NuGet package identity or safe member inventory differs'); }
}

export function assertNugetContent(candidate: NugetArchiveIdentity, published: NugetArchiveIdentity): void {
	if (candidate.contentSha256 !== published.contentSha256 || candidate.members !== published.members) throw new Error('Public NuGet content conflicts with exact certified archive');
}

async function boundedBytes(response: Response, limit: number): Promise<Buffer> {
	const length = response.headers.get('content-length');
	if (length && (!/^\d+$/u.test(length) || Number(length) > limit)) throw new Error('NuGet response exceeds its bound');
	const reader = response.body?.getReader();
	if (!reader) throw new Error('NuGet response contains no bytes');
	const chunks: Uint8Array[] = [];
	let total = 0;
	try {
		while (true) {
			const { value, done } = await reader.read();
			if (done) break;
			total += value.length;
			if (total > limit) throw new Error('NuGet response exceeds its bound');
			chunks.push(value);
		}
	} finally { await reader.cancel().catch(() => undefined); }
	return Buffer.concat(chunks, total);
}

const readPublic = (request: typeof fetch, url: string) => request(url, { redirect: 'error', signal: AbortSignal.timeout(20_000), headers: { 'Accept-Encoding': 'identity' } });

export class NugetTransientError extends Error {}

async function responseFor(request: typeof fetch, url: string): Promise<Response> {
	try { return await readPublic(request, url); }
	catch { throw new NugetTransientError('NuGet public read did not complete'); }
}

function checkResponse(response: Response): void {
	if (response.status === 429 || response.status >= 500) throw new NugetTransientError(`NuGet public read returned ${response.status}`);
	if (!response.ok) throw new Error(`Unexpected NuGet public response ${response.status}`);
}

export async function nugetRepositoryFingerprints(request: typeof fetch = fetch): Promise<string[]> {
	const response = await responseFor(request, repositorySignatures);
	checkResponse(response);
	const data = JSON.parse((await boundedBytes(response, 256 * 1024)).toString());
	if (data.allRepositorySigned !== true || !Array.isArray(data.signingCertificates) || data.signingCertificates.length < 1 || data.signingCertificates.length > 32)
		throw new Error('NuGet repository signature policy differs');
	const fingerprints = data.signingCertificates.map((certificate: { fingerprints?: Record<string, unknown> }) => certificate.fingerprints?.['2.16.840.1.101.3.4.2.1']);
	if (fingerprints.some((fingerprint: unknown) => typeof fingerprint !== 'string' || !digestPattern.test(fingerprint))) throw new Error('NuGet repository fingerprint differs');
	return [...new Set<string>(fingerprints)];
}

/** Verify the signed package with the official repository's current fingerprints in an isolated toolbox. */
export function verifyNugetRepositorySignature(scratch: string, fingerprints: string[]): void {
	for (const name of ['consumer', 'home', 'runtime-cache', 'runtime-tmp', 'composer-home']) mkdirSync(join(scratch, name), { mode: 0o700 });
	try {
		runPhpProofToolbox(scratch, ['dotnet', 'nuget', 'verify', '/proof/public.nupkg', '--all', ...fingerprints.flatMap(fingerprint => ['--certificate-fingerprint', fingerprint])], true);
	} catch { throw new Error('Public NuGet repository signature verification failed'); }
}

export type NugetObservation = { status: 'missing' } | { status: 'verified'; archive: NugetArchiveIdentity; repositorySignaturesVerified: true };

export async function observeNugetVersion(version: string, candidate: NugetArchiveIdentity, request: typeof fetch = fetch,
	verify = verifyNugetRepositorySignature): Promise<NugetObservation> {
	if (!versionPattern.test(version)) throw new Error('Invalid independently released NuGet version');
	const canonical = version.toLowerCase();
	const url = `https://api.nuget.org/v3-flatcontainer/yampdf/${canonical}/yampdf.${canonical}.nupkg`;
	const response = await responseFor(request, url);
	if (response.status === 404) return { status: 'missing' };
	checkResponse(response);
	const bytes = await boundedBytes(response, archiveLimit);
	const scratch = mkdtempSync(join(tmpdir(), 'yampdf-nuget-observation-'));
	try {
		const path = join(scratch, 'public.nupkg');
		writeFileSync(path, bytes, { mode: 0o600 });
		const archive = inspectNugetArchive(path, version, true);
		assertNugetContent(candidate, archive);
		verify(scratch, await nugetRepositoryFingerprints(request));
		return { status: 'verified', archive, repositorySignaturesVerified: true };
	} finally { rmSync(scratch, { recursive: true, force: true }); }
}

export type NugetUploadDiagnostic = 'http-400' | 'http-401' | 'http-403' | 'http-409' | 'http-422' | 'http-429' | 'http-5xx' | 'timeout' | 'unknown';
export class NugetUploadFailure extends Error {
	constructor(readonly diagnostic: NugetUploadDiagnostic) { super(`Trusted NuGet submission failed (${diagnostic})`); }
	get definitive(): boolean { return ['http-400', 'http-401', 'http-403', 'http-422'].includes(this.diagnostic); }
}

/** Never propagate subprocess output, arguments or exception messages containing credentials. */
export function classifyNugetUploadFailure(error: unknown): NugetUploadFailure {
	if (!error || typeof error !== 'object') return new NugetUploadFailure('unknown');
	const value = error as { code?: string; stdout?: Buffer | string; stderr?: Buffer | string };
	if (value.code === 'ETIMEDOUT') return new NugetUploadFailure('timeout');
	for (const part of [value.stdout, value.stderr]) {
		const code = /Response status code does not indicate success:\s*(400|401|403|409|422|429|5\d\d)\b/u.exec(part?.toString() ?? '')?.[1];
		if (code) return new NugetUploadFailure(code.startsWith('5') ? 'http-5xx' : `http-${code}` as NugetUploadDiagnostic);
	}
	return new NugetUploadFailure('unknown');
}

/** The candidate is mounted read-only and the temporary credential is passed through stdin, never argv. */
export function pushNugetArchive(scratch: string, filename: string, token: string): void {
	if (!token || !/^YamPdf\.[0-9A-Za-z.-]+\.nupkg$/u.test(filename)) throw new Error('NuGet trusted publication credential or archive is unavailable');
	const name = `yampdf-nuget-upload-${randomUUID()}`;
	const entry = 'import os,sys; os.environ["NUGET_API_KEY"]=sys.stdin.read(); os.execvp("dotnet",["dotnet",*sys.argv[1:]])';
	try {
		execFileSync('docker', ['run', '--pull=never', '--rm', '--init', '-i', '--name', name, '--user', `${process.getuid!()}:${process.getgid!()}`,
			'--network', 'bridge', '--mount', `type=bind,src=${scratch},dst=/proof,readonly`, 'yampdf-toolbox',
			'env', '-i', 'PATH=/usr/local/bin:/usr/bin:/bin', 'HOME=/tmp', 'DOTNET_CLI_HOME=/tmp', 'DOTNET_CLI_TELEMETRY_OPTOUT=1',
			'python3', '-c', entry, 'nuget', 'push', `/proof/${filename}`, '--source', nugetSource, '--no-symbols'],
			{ input: token, timeout: 240_000, maxBuffer: 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });
	} catch (error) { throw classifyNugetUploadFailure(error); }
	finally { try { execFileSync('docker', ['rm', '--force', name], { timeout: 15_000, stdio: 'ignore' }); } catch { /* --rm removed it. */ } }
}

/** Retry only transient public-read failures before deciding whether a write is needed. */
export async function preflightNugetPublication(observe: () => Promise<NugetObservation>, pause = (milliseconds: number) => new Promise<void>(resolve => setTimeout(resolve, milliseconds))): Promise<NugetObservation> {
	for (let attempt = 0; ; attempt++) {
		try { return await observe(); }
		catch (error) { if (!(error instanceof NugetTransientError) || attempt >= 3) throw error; }
		await pause(2_000 * (2 ** attempt));
	}
}

export async function awaitNugetPublication(
	observe: () => Promise<NugetObservation>,
	pause = (milliseconds: number) => new Promise<void>(resolve => setTimeout(resolve, milliseconds)),
	now = () => performance.now(),
): Promise<Extract<NugetObservation, { status: 'verified' }>> {
	// Check immediately, then after 2, 4, 8 and 16 seconds and every 30 seconds thereafter.
	// Time spent reading the registry also counts toward the polling deadline.
	const windowMs = 15 * 60_000;
	const intervalMs = 30_000;
	const maxAttempts = 4 + windowMs / intervalMs;
	const deadline = now() + windowMs;
	for (let attempt = 0; attempt < maxAttempts && now() <= deadline; attempt++) {
		try {
			const observation = await observe();
			if (observation.status === 'verified') return observation;
		} catch (error) { if (!(error instanceof NugetTransientError)) throw error; }
		const remaining = deadline - now();
		if (remaining <= 0 || attempt + 1 === maxAttempts) break;
		await pause(Math.min(remaining, intervalMs, 2_000 * (2 ** attempt)));
	}
	// The receipt recorder matches this exact line for read-only recovery of historical attempts.
	throw new Error('Exact public NuGet package did not become visible within the bounded observation window');
}
