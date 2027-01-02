import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { attachNativeSdk, certifyNativeSdkRelease, nativeSdkEvidence, stageNativeSdk } from './native-sdk-release.script.ts';
import { nativeCoreSbom } from './native-sbom.service.ts';

const commit = 'a'.repeat(40);
const tree = 'b'.repeat(40);
const release = {
	projectTag: 'v0.45.0', coreTag: 'core/v0.17.0', promotion: 93, commit, version: '0.17.0',
	tree, abiVersion: 0, certifiedCandidate: 'c'.repeat(40),
};
const target = 'linux-x64-glibc';
const prefix = 'yampdf-native-sdk-linux-x64-glibc-0.17.0';
const archiveName = `${prefix}.tar.gz`;
const evidenceName = `${archiveName}.evidence.json`;
const checksumName = `${archiveName}.sha256`;
const sha256 = (value: string | Buffer | Uint8Array) => createHash('sha256').update(value).digest('hex');

function gitProof(bad?: { command: string; output: string }) {
	const commands = new Map([
		['rev-parse HEAD', commit], ['rev-parse refs/remotes/origin/main', commit],
		['cat-file -t refs/tags/v0.45.0', 'tag'], ['rev-parse --verify refs/tags/v0.45.0^{commit}', commit],
		[`rev-parse ${commit}^{tree}`, tree], [`show ${commit}:package.json`, '{"version":"0.45.0"}'],
		[`show ${commit}:releases/compatibility.json`, '{"abiVersion":0,"components":{"core":{"version":"0.17.0"}}}'],
	]);
	return (args: readonly string[]) => {
		const command = args.join(' ');
		return bad?.command === command ? bad.output : commands.get(command)!;
	};
}
function coreProof(sha = commit) {
	return () => ({
		schemaVersion: 1 as const, component: 'core', tag: release.coreTag, pullRequest: release.promotion,
		commit: sha, version: release.version, certifiedCandidate: release.certifiedCandidate,
	});
}

test('resolves both tags and the validated core promotion at canonical main', () => {
	const { projectTag, coreTag, promotion } = release;
	expect(certifyNativeSdkRelease({ projectTag, coreTag, promotion, commit }, '/fixture', gitProof(), coreProof())).toEqual(release);
});
test('refuses invalid tags, unannotated tags, non-main tips and mismatched promotions', () => {
	expect(() => certifyNativeSdkRelease({ ...release, coreTag: 'core/vother' }, '/fixture', gitProof(), coreProof()))
		.toThrow('Expected canonical project and core tags');
	expect(() => certifyNativeSdkRelease(release, '/fixture', gitProof({ command: 'cat-file -t refs/tags/v0.45.0', output: 'commit' }), coreProof()))
		.toThrow('annotated project tag');
	expect(() => certifyNativeSdkRelease(release, '/fixture', gitProof({ command: 'rev-parse refs/remotes/origin/main', output: tree }), coreProof()))
		.toThrow('canonical main');
	expect(() => certifyNativeSdkRelease(release, '/fixture', gitProof(), coreProof(tree))).toThrow('does not match the project release');
});

test('refuses a workflow started at a different main commit than its dispatch request', () => {
	expect(() => certifyNativeSdkRelease(release, '/fixture', gitProof(), coreProof(), tree))
		.toThrow('main commit changed before workflow execution');
	expect(certifyNativeSdkRelease(release, '/fixture', gitProof(), coreProof(), commit)).toEqual(release);
});

async function fixture(
	check: (context: { archive: string; rawProof: ReturnType<typeof consumer>; directory: string; temporary: string }) => void | Promise<void>,
	{ platform = target, other = false, corrupt = false } = {},
): Promise<void> {
	const temporary = mkdtempSync(join(tmpdir(), 'yampdf-native-release-'));
	try {
		const sdk = join(temporary, prefix);
		const members = new Map([
			['LICENSE', 'BSD-3-Clause'], ['README.md', 'SDK'], ['THIRD-PARTY.md', 'Notices'], ['THIRD-PARTY-NATIVE.md', 'Native notices'],
			['THIRD-PARTY-NATIVE.json', '{"schemaVersion":1,"notices":[]}'],
			['yampdf-engine', 'engine helper'], ['libyampdf.so', 'library'], ['include/yampdf.h', 'header'],
			['lib/cmake/YamPdf/YamPdfConfig.cmake', 'config'], ['lib/cmake/YamPdf/YamPdfConfigVersion.cmake', 'version'],
			['core/contract/job.schema.json', '{}'], ['core/contract/compatibility.json', '{}'],
			['core/toolchain/chrome-headless-shell.json', JSON.stringify({
				version: '1.0.0', targets: { [target]: { sha256: 'e'.repeat(64) } },
			})], ['core/toolchain/dart-sass.json', 'sass pin'],
			['licenses/jpeg-decoder/LICENSE-APACHE', 'notice'], ['licenses/jpeg-decoder/LICENSE-MIT', 'notice'],
			['licenses/jpeg-encoder/LICENSE-APACHE', 'notice'], ['licenses/jpeg-encoder/LICENSE-MIT', 'notice'],
			['licenses/jpeg-encoder/LICENSE-IJG', 'notice'],
			['native-sdk.json', JSON.stringify({
				schemaVersion: 1, kind: 'yampdf-native-sdk', target: platform, version: release.version,
				source: { commit, tree }, abiVersion: release.abiVersion,
			})],
		]);
		const manifest = join(temporary, 'Cargo.toml');
		writeFileSync(join(temporary, 'Cargo.lock'), '');
		const root = { id: 'yampdf', name: 'yampdf', version: release.version, license: 'BSD-3-Clause', source: null, manifest_path: manifest };
		const bom = nativeCoreSbom(manifest, {
			packages: [root], resolve: { root: root.id, nodes: [{ id: root.id, deps: [] }] },
		}, { version: release.version, target: 'x86_64-unknown-linux-gnu', librarySha256: sha256(members.get('libyampdf.so')!) });
		members.set('native-core.cdx.json', JSON.stringify(bom));
		if (other) members.set('runtime/dart-sass/sass', 'bundled runtime');
		const hashes = new Map([...members].map(([file, value]) => [file, sha256(value)]));
		members.set('SHA256SUMS', [...hashes].map(([file, hash]) => `${hash}  ${file}\n`).join(''));
		if (corrupt) members.set('include/yampdf.h', 'changed header');
		for (const [file, contents] of members) {
			const destination = join(sdk, file);
			mkdirSync(dirname(destination), { recursive: true });
			writeFileSync(destination, contents);
		}
		const archive = join(temporary, archiveName);
		execFileSync('tar', ['-czf', archive, '-C', temporary, prefix]);
		await check({ archive, rawProof: consumer(hashes), directory: join(temporary, 'assets'), temporary });
	} finally {
		rmSync(temporary, { recursive: true, force: true });
	}
}

function consumer(hashes: Map<string, string>) {
	return {
		schemaVersion: 2, kind: 'native-sdk-private-consumer', target, version: release.version,
		engineVersion: '1.0.0', engineArchiveSha256: 'e'.repeat(64), engineSha256: 'f'.repeat(64),
		engineActivationSha256: 'd'.repeat(64),
		archiveEvidence: {
			source: { commit, tree }, abiVersion: 0, manifestSha256: hashes.get('native-sdk.json'),
			engineHelperSha256: hashes.get('yampdf-engine'),
			runtimePins: Object.fromEntries([...hashes].filter(([name]) => name.startsWith('core/toolchain/'))),
		},
		librarySha256: hashes.get('libyampdf.so'), headerSha256: hashes.get('include/yampdf.h'),
		cmakeConfigSha256: hashes.get('lib/cmake/YamPdf/YamPdfConfig.cmake'),
		cmakeVersionConfigSha256: hashes.get('lib/cmake/YamPdf/YamPdfConfigVersion.cmake'), nativeCoreSbomSha256: hashes.get('native-core.cdx.json'),
		nativeCoreDependencyCount: 0, cmakeLink: 'YamPdf::YamPdf', buildNetwork: 'none', consumerNetwork: 'none',
		consumerIsolation: 'docker', oracle: 'qpdf+pdftotext', incompatibleVersionRejected: true, scratchRemoved: true,
		consumers: [['C', 'c99'], ['CXX', 'c++11']].map(([language, standard]) => ({
			language, standard, invalidJobRejected: true, emptyOfflineCacheError: 'ENGINE_UNAVAILABLE',
			invocations: [['cold', 'explicit'], ['warm', 'verified-user-cache']].map(([phase, engineSource]) => ({
				phase, engineSource, launchToExitMs: 8, postContainerEngineExit: { finalPids: [] },
				documents: [1, 2].map((pages) => ({ pages, geometry: 'A5', sha256: 'd'.repeat(64) })),
			})),
		})),
	};
}

test('refuses other platforms, unrelated runtime bytes and changed members', async () => {
	await fixture(({ archive, rawProof }) => {
		expect(() => nativeSdkEvidence(archive, rawProof, release)).toThrow('qualified platform');
	}, { platform: 'linux-arm64-glibc' });
	await fixture(({ archive, rawProof }) => {
		expect(() => nativeSdkEvidence(archive, rawProof, release)).toThrow('unexpected or missing file');
	}, { other: true });
	await fixture(({ archive, rawProof }) => {
		expect(() => nativeSdkEvidence(archive, rawProof, release)).toThrow('member digest mismatch');
	}, { corrupt: true });
});

test('bounds native unpacking by manifest size, total bytes and entry count before checking member content', async () => {
	await fixture(({ archive, rawProof, temporary }) => {
		const sdk = join(temporary, prefix);
		const repack = () => execFileSync('tar', ['-czf', archive, '-C', temporary, prefix]);
		const manifest = join(sdk, 'native-sdk.json');
		const originalManifest = readFileSync(manifest);
		truncateSync(manifest, 256 * 1024 + 1);
		repack();
		expect(() => nativeSdkEvidence(archive, rawProof, release)).toThrow('member exceeds its byte limit: native-sdk.json');
		writeFileSync(manifest, originalManifest);

		const padded = ['libyampdf.so', 'yampdf-engine', 'README.md'].map(name => {
			const path = join(sdk, name);
			const original = readFileSync(path);
			truncateSync(path, 11 * 1024 * 1024);
			return { path, original };
		});
		repack();
		expect(() => nativeSdkEvidence(archive, rawProof, release)).toThrow('unpacked-byte limit');
		for (const { path, original } of padded) writeFileSync(path, original);

		const extras = join(sdk, 'extra');
		mkdirSync(extras);
		for (let index = 0; index <= 256; index++) writeFileSync(join(extras, String(index)), '');
		repack();
		expect(() => nativeSdkEvidence(archive, rawProof, release)).toThrow('entry-count limit');
	});
});

test('requires a matching two-language consumer proof and keeps public evidence stable across repeated renders', async () => {
	await fixture(({ archive, rawProof }) => {
		const evidence = nativeSdkEvidence(archive, rawProof, release);
		const invocation = rawProof.consumers[0]!.invocations[0]!;
		invocation.documents[0]!.sha256 = 'f'.repeat(64);
		invocation.launchToExitMs = 12;
		expect(nativeSdkEvidence(archive, rawProof, release)).toEqual(evidence);
		expect(() => nativeSdkEvidence(archive, { ...rawProof, librarySha256: 'f'.repeat(64) }, release)).toThrow('Consumer digest');
		expect(() => nativeSdkEvidence(archive, { ...rawProof, consumers: rawProof.consumers.slice(0, 1) }, release)).toThrow('both C99 and C++11');
		expect(() => nativeSdkEvidence(archive, rawProof, { ...release, tree: commit })).toThrow('certified source');
	});
});

interface MockAsset { name: string; digest: string; state: string; size: number }
function github({ wrongTag = false, linked = true }: { wrongTag?: boolean; linked?: boolean } = {}) {
	const assets: MockAsset[] = [];
	const writes: string[] = [];
	const reads: string[] = [];
	const request = (async (input: string | URL | Request, options: RequestInit = {}) => {
		const url = new URL(String(input));
		const route = decodeURIComponent(url.pathname.split('/repos/CartagoGit/yampdf')[1] ?? '');
		if (options.method === 'POST') {
			expect(url.hostname).toBe('uploads.github.com');
			expect(route).toBe('/releases/2/assets');
			const name = url.searchParams.get('name')!;
			writes.push(name);
			const blob = options.body as Blob;
			const asset = { name, digest: `sha256:${sha256(new Uint8Array(await blob.arrayBuffer()))}`, size: blob.size, state: 'uploaded' };
			assets.push(asset);
			return Response.json(asset);
		}
		expect(url.hostname).toBe('api.github.com');
		expect(options.method).toBe('GET');
		reads.push(route);
		const projectRef = '1'.repeat(40);
		const coreRef = '2'.repeat(40);
		switch (route) {
			case '/git/ref/tags/v0.45.0': return Response.json({ ref: 'refs/tags/v0.45.0', object: { type: 'tag', sha: projectRef } });
			case '/git/ref/tags/core/v0.17.0': return Response.json({ ref: 'refs/tags/core/v0.17.0', object: { type: 'tag', sha: coreRef } });
			case `/git/tags/${projectRef}`: return Response.json({ sha: projectRef, tag: release.projectTag, object: { type: 'commit', sha: commit } });
			case `/git/tags/${coreRef}`: return Response.json({ sha: coreRef, tag: release.coreTag, object: { type: 'commit', sha: wrongTag ? tree : commit } });
			case '/releases/tags/v0.45.0': return Response.json({ id: 1, tag_name: release.projectTag, draft: false,
				body: linked ? '[Core](https://github.com/CartagoGit/yampdf/releases/tag/core/v0.17.0)' : 'no component link' });
			case '/releases/tags/core/v0.17.0': return Response.json({ id: 2, tag_name: release.coreTag, draft: false, immutable: false });
			case '/releases/2/assets': return Response.json(assets);
			default: throw new Error(`Unexpected request ${url}`);
		}
	}) as typeof fetch;
	return { request, writes, reads, assets };
}

async function staged(check: (directory: string) => Promise<void>): Promise<void> {
	await fixture(async ({ archive, rawProof, directory, temporary }) => {
		const receipt = join(temporary, 'receipt.json');
		writeFileSync(receipt, JSON.stringify(rawProof));
		stageNativeSdk(archive, receipt, directory, release);
		await check(directory);
	});
}

test('publishes only the verified archive evidence fields, including nested source and runtime pins', async () => {
	await fixture(({ archive, rawProof }) => {
		const expected = nativeSdkEvidence(archive, rawProof, release);
		const privateEvidence = {
			...rawProof.archiveEvidence,
			privateCachePath: '/private/archive/path',
			source: { ...rawProof.archiveEvidence.source, privateWorktree: '/private/source/path' },
			runtimePins: { ...rawProof.archiveEvidence.runtimePins, 'private/runtime': 'fixture value' },
		};
		const actual = nativeSdkEvidence(archive, { ...rawProof, archiveEvidence: privateEvidence }, release);
		expect(actual).toEqual(expected);
		expect(JSON.stringify(actual)).not.toContain('privateWorktree');
		expect(JSON.stringify(actual)).not.toContain('privateCachePath');
		expect(JSON.stringify(actual)).not.toContain('private/runtime');
	});
});

test('attaches exactly three verified assets to the core release and skips matching retries', async () => {
	await staged(async (directory) => {
		const forge = github();
		const subjects: string[] = [];
		const attest = (file: string, certifiedCommit: string) => {
			expect(certifiedCommit).toBe(commit);
			subjects.push(basename(file));
		};
		await attachNativeSdk(directory, release, 'fixture-token', forge.request, attest);
		expect(forge.writes).toEqual([archiveName, checksumName, evidenceName]);
		expect(subjects).toEqual(forge.writes);
		forge.writes.length = 0;
		await attachNativeSdk(directory, release, 'fixture-token', forge.request, attest);
		expect(forge.writes).toEqual([]);
		forge.assets.splice(1, 1);
		await attachNativeSdk(directory, release, 'fixture-token', forge.request, attest);
		expect(forge.writes).toEqual([checksumName]);
	});
});

test('rejects incomplete or wrong-size assets with matching digests before treating a retry as complete', async () => {
	await staged(async (directory) => {
		const attest = () => {};
		for (const metadata of [{ state: 'starter' }, { size: 1 }]) {
			const forge = github();
			for (const name of [archiveName, checksumName, evidenceName]) {
				const bytes = readFileSync(join(directory, name));
				forge.assets.push({
					name, digest: `sha256:${sha256(bytes)}`, state: 'uploaded', size: bytes.length,
					...(name === evidenceName ? metadata : {}),
				});
			}
			await expect(attachNativeSdk(directory, release, 'fixture-token', forge.request, attest))
				.rejects.toThrow('unexpected state or size');
			expect(forge.writes).toEqual([]);
		}
	});
});

test('preflights every collision and never writes when remote release proof or signed subject fails', async () => {
	await staged(async (directory) => {
		const attest = () => {};
		const forge = github();
		forge.assets.push({ name: evidenceName, digest: 'sha256:wrong', state: 'uploaded', size: 2 });
		await expect(attachNativeSdk(directory, release, 'fixture-token', forge.request, attest)).rejects.toThrow('conflicting asset');
		expect(forge.writes).toEqual([]);
		for (const config of [{ wrongTag: true }, { linked: false }]) {
			const remote = github(config);
			await expect(attachNativeSdk(directory, release, 'fixture-token', remote.request, attest)).rejects.toThrow();
			expect(remote.writes).toEqual([]);
		}
		const unsigned = github();
		await expect(attachNativeSdk(directory, release, 'fixture-token', unsigned.request, () => {
			throw new Error('Untrusted attestation');
		})).rejects.toThrow('Untrusted attestation');
		expect(unsigned.reads).toEqual([]);
		const checksumPath = join(directory, checksumName);
		const checksum = readFileSync(checksumPath, 'utf8');
		writeFileSync(checksumPath, checksum.replace(/^[a-f0-9]{64}/u, '0'.repeat(64)));
		await expect(attachNativeSdk(directory, release, 'fixture-token', unsigned.request, attest)).rejects.toThrow('checksum differs');
		expect(unsigned.reads).toEqual([]);
		writeFileSync(checksumPath, checksum);
		const evidencePath = join(directory, evidenceName);
		writeFileSync(evidencePath, readFileSync(evidencePath, 'utf8').replace('"promotion": 93', '"promotion": 94'));
		await expect(attachNativeSdk(directory, release, 'fixture-token', unsigned.request, attest)).rejects.toThrow('differs from');
		expect(unsigned.reads).toEqual([]);
	});
});
