import { afterAll, beforeAll, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import type { DownloadObservation, DownloadSnapshot, PackageIdentity } from '../downloads.model.ts';
import { parseDownloadSnapshot, runDownloadsCommand } from '../downloads-cli.service.ts';
import { collectDownloadSnapshot, mergeDownloadSnapshots } from '../downloads.service.ts';
import { githubReleaseAssetsUrl, githubReleaseUrl, npmRangeUrl, npmVersionsUrl, resolvePackageDistributions, resolvePackageIdentities, type DistributionInputs } from '../downloads.registry.ts';
import { nativeDistributionLanes, nativeSdkReleaseAsset } from '../native-distribution.service.ts';
import { selectPackageDownloads } from '../downloads-query.service.ts';
import components from '../../../releases/components.json';
import distribution from '../../../releases/distribution.json';

const generatedAt = '2026-03-04T12:00:00.000Z';
const releaseCommit = 'a'.repeat(40);
const packageDigest = 'b'.repeat(64);
const npmPublication = {
	registry: 'npm', package: 'yampdf', version: '0.14.0', componentTag: 'ts/v0.14.0',
	projectTag: 'v0.33.0', commit: releaseCommit, sha256: packageDigest,
};

function installationInputs(receipt: Record<string, unknown> | null = npmPublication, tsVersion = '0.14.0'): DistributionInputs {
	return {
		components,
		distribution,
		state: {
			versions: { ts: tsVersion, python: '0.12.3', php: '0.11.2' },
			published: { ts: '0.14.0' },
			components: {
				ts: { releasedVersion: '0.14.0', releasedCommit: releaseCommit, publishedVersion: '0.14.0' },
				python: { releasedVersion: '0.12.3', releasedCommit: releaseCommit, publishedVersion: null },
				php: { releasedVersion: '0.11.2', releasedCommit: releaseCommit, publishedVersion: null },
			},
			lastRelease: { tag: 'v0.33.0', revision: releaseCommit },
			publicationReceipts: receipt ? { ts: receipt } : {},
		} as unknown as DistributionInputs['state'],
		compatibility: { components: { ts: { version: tsVersion }, python: { version: '0.12.3' }, php: { version: '0.11.2' } } },
		manifests: {
			[components.components.ts.manifest]: { name: 'yampdf', repository: 'https://github.com/CartagoGit/yampdf' },
			[components.components.python.manifest]: { project: { name: 'yampdf' } },
			[components.components.php.manifest]: { name: 'yampdf/yampdf' },
		},
	};
}

const installDistribution = (component: string, inputs = installationInputs()) =>
	resolvePackageDistributions('/fixture', inputs).find(({ identity }) => identity.componentId === component)!;
const componentReleaseUrl = (tag: string) => `https://github.com/CartagoGit/yampdf/releases/tag/${encodeURIComponent(tag)}`;

function withGitRelease(
	inputs: DistributionInputs, component: keyof DistributionInputs['state']['components'], version: string, coreVersion?: string,
): DistributionInputs {
	const commit = 'd'.repeat(40);
	return {
		...inputs,
		state: {
			...inputs.state,
			lastRelease: { ...inputs.state.lastRelease, tag: 'v0.34.0', revision: commit },
			components: {
				...inputs.state.components,
				[component]: { ...inputs.state.components[component], releasedVersion: version, releasedCommit: commit,
					...(coreVersion ? { adoptedCoreVersion: coreVersion } : {}) },
			},
		},
		compatibility: { components: { ...inputs.compatibility?.components, [component]: { version, coreVersion } } },
	};
}

test('RubyGems has an exact catalog identity without claiming an unverified install', () => {
	const inputs = installationInputs();
	const ruby = installDistribution('ruby', {
		...inputs,
		manifests: { ...inputs.manifests, [distribution.stagedPublishers.ruby.packageManifest]: { name: 'yampdf' } },
	});
	expect(ruby).toMatchObject({ configuredRegistry: 'rubygems', verifiedPublishedVersion: null,
		identity: { registry: 'rubygems', registryUrl: 'https://rubygems.org/gems/yampdf', packageName: 'yampdf', published: false },
	});
});

test('the native catalog admits only the paired exact public archive and generates language-specific CMake commands', () => {
	const core = { version: '0.17.3', componentTag: 'core/v0.17.3', componentCommit: releaseCommit };
	const channel = distribution.releaseAssets.nativeSdk;
	const asset = nativeSdkReleaseAsset(core, channel.repository, channel.target);
	const support = { bindings: [{ id: 'c', registry: 'native-archive' }, { id: 'cpp', registry: 'native-archive' }] };
	const receipt = {
		schemaVersion: 1, kind: 'verified-native-sdk-publication', version: core.version,
		componentTag: core.componentTag, commit: core.componentCommit, target: channel.target,
		archive: { name: asset.filename, bytes: 42, sha256: packageDigest },
		sbomSha256: packageDigest, publicEvidenceSha256: packageDigest,
		attestationBundleSha256: Object.fromEntries(
			[asset.filename, `${asset.filename}.sha256`, `${asset.filename}.evidence.json`].map(name => [name, packageDigest]),
		),
		consumers: ['c99', 'c++11'],
	};
	const [c, cpp] = nativeDistributionLanes(support, core, [], { ...channel, receipt });
	expect(c).toMatchObject({ availability: 'verified-publication', sha256: packageDigest, installation: { url: asset.downloadUrl } });
	expect(cpp).toMatchObject({ availability: 'verified-publication', sha256: packageDigest });
	if (c?.availability !== 'verified-publication' || cpp?.availability !== 'verified-publication') throw new Error('Expected both native installations');
	expect(c.installation.command).toEndWith('-DYAMPDF_CONSUMER_LANGUAGE=C');
	expect(cpp.installation.command).toEndWith('-DYAMPDF_CONSUMER_LANGUAGE=CXX');
	for (const invalid of [undefined, { ...receipt, commit: 'e'.repeat(40) }, { ...receipt, consumers: ['c99'] },
		{ ...receipt, attestationBundleSha256: {} }, { ...receipt, archive: { ...receipt.archive, sha256: 'invalid' } }]) {
		expect(nativeDistributionLanes(support, core, [], { ...channel, receipt: invalid }).map(({ availability }) => availability))
			.toEqual(['pending-native-distribution', 'pending-native-distribution']);
	}

	const current = { version: '0.17.4', componentTag: 'core/v0.17.4', componentCommit: 'e'.repeat(40) };
	const otherReceipt = (version: string) => {
		const filename = asset.filename.replace(core.version, version);
		return {
			...receipt, version, componentTag: `core/v${version}`,
			archive: { ...receipt.archive, name: filename },
			attestationBundleSha256: Object.fromEntries(
				[filename, `${filename}.sha256`, `${filename}.evidence.json`].map(name => [name, packageDigest]),
			),
		};
	};
	const future = otherReceipt('0.17.5');
	const previousReceipts = { '0.17.3': receipt, '0.17.2': otherReceipt('0.17.2'), '0.17.5': future };
	const pending = nativeDistributionLanes(support, current, [], { ...channel, receipt: undefined, previousReceipts });
	for (const [index, language] of ['C', 'CXX'].entries()) {
		const lane = pending[index];
		expect(lane?.availability).toBe('pending-native-distribution');
		if (lane?.availability !== 'pending-native-distribution') throw new Error('Current native publication must remain pending');
		expect(lane.version).toBe(current.version);
		expect(lane.previousPublication).toMatchObject({
			version: core.version, componentTag: core.componentTag, componentCommit: core.componentCommit,
			sha256: packageDigest, installation: { url: asset.downloadUrl },
		});
		expect(lane.previousPublication?.installation.command).toEndWith(`-DYAMPDF_CONSUMER_LANGUAGE=${language}`);
	}
	const rejected = nativeDistributionLanes(support, current, [], { ...channel, receipt: undefined,
		previousReceipts: {
			'not-a-version': receipt,
			'0.17.2': receipt,
			'0.17.3': { ...receipt, consumers: ['c99'] },
			'0.17.4': { ...otherReceipt(current.version), commit: current.componentCommit },
			'0.17.5': future,
		},
	});
	expect(rejected).toEqual(nativeDistributionLanes(support, current, [], { ...channel, receipt: undefined }));

	const newerCore = { ...current, version: '0.18.0', componentTag: 'core/v0.18.0' };
	const ordered = nativeDistributionLanes(support, newerCore, [], { ...channel, receipt: undefined,
		previousReceipts: { '0.17.10': otherReceipt('0.17.10'), '0.17.9': otherReceipt('0.17.9') },
	});
	expect(ordered.map(lane => lane.availability === 'pending-native-distribution' && lane.previousPublication?.version))
		.toEqual(['0.17.10', '0.17.10']);
});

test('verified PyPI and crates.io receipts expose only native ecosystem commands', () => {
	const inputs = installationInputs();
	const python = {
		schemaVersion: 1, kind: 'verified-pypi-publication', registry: 'pypi', package: 'yampdf',
		version: '0.12.3-alpha.1', pep440Version: '0.12.3a1', commit: releaseCommit, componentTag: 'python/v0.12.3-alpha.1',
		files: [{ sha256: packageDigest }, { sha256: packageDigest }],
		publicConsumer: { protocol: 'python-public-installed-default-render-v1', version: '0.12.3-alpha.1', commit: releaseCommit, sha256: packageDigest },
	};
	const core = {
		schemaVersion: 1, kind: 'verified-crates-publication', registry: 'crates.io', package: 'yampdf',
		version: '0.14.2', commit: releaseCommit, componentTag: 'core/v0.14.2', archiveSha256: packageDigest,
		publicConsumer: { kind: 'crates-public-default-consumer', package: 'yampdf', version: '0.14.2',
			commit: releaseCommit, archiveSha256: packageDigest, defaultRender: true, warmNetwork: 'none' },
	};
	const qualified = {
		...inputs,
		state: {
			...inputs.state,
			components: { ...inputs.state.components,
				python: { releasedVersion: python.version, publishedVersion: python.version, releasedCommit: releaseCommit },
				core: { releasedVersion: core.version, publishedVersion: core.version, releasedCommit: releaseCommit } },
			publicationReceipts: { python, core },
		} as unknown as DistributionInputs['state'],
		compatibility: { components: { python: { version: python.version }, core: { version: core.version } } },
		manifests: { ...inputs.manifests, [components.components.core.manifest]: { name: 'yampdf' } },
	};
	expect(installDistribution('python', qualified).installation).toEqual({ kind: 'published',
		version: python.version, command: 'python -m pip install yampdf==0.12.3a1', url: 'https://pypi.org/project/yampdf/0.12.3a1/' });
	expect(installDistribution('core', qualified).installation).toEqual({ kind: 'published',
		version: core.version, command: 'cargo add yampdf@=0.14.2', url: 'https://crates.io/crates/yampdf/0.14.2' });

	expect(installDistribution('python', qualified).identity.publicEvidence?.consumer?.sha256).toBe(packageDigest);
	for (const [component, receipt, nextVersion] of [
		['python', python, '0.12.3'], ['core', core, '0.14.10'],
	] as const) {
		const newer = withGitRelease(qualified, component, nextVersion);
		const historical = installDistribution(component, newer);
		expect(historical.verifiedPublishedVersion).toBe(receipt.version);
		expect(historical.identity.publicEvidence).toMatchObject({
			version: receipt.version,
			componentReleaseUrl: componentReleaseUrl(`${component}/v${receipt.version}`),
		});
		expect(historical.installation).toEqual({ kind: 'source', version: nextVersion, url: componentReleaseUrl(`${component}/v${nextVersion}`) });
		const draft = installDistribution(component, { ...qualified, compatibility: newer.compatibility });
		expect(draft.verifiedPublishedVersion).toBe(receipt.version);
		expect(draft.installation).toEqual({ kind: 'local', version: nextVersion });

		const wrongRevision = withGitRelease(qualified, component, receipt.version);
		expect(installDistribution(component, wrongRevision)).toMatchObject({
			verifiedPublishedVersion: null, identity: { published: false }, installation: { kind: 'source' },
		});
		const forged = { ...newer, state: { ...newer.state, publicationReceipts: {
			...newer.state.publicationReceipts, [component]: { ...receipt, commit: 'e'.repeat(40) },
		} } };
		expect(installDistribution(component, forged).verifiedPublishedVersion).toBeNull();
		const earlier = component === 'python' ? '0.12.2' : '0.14.1';
		expect(installDistribution(component, withGitRelease(qualified, component, earlier)).verifiedPublishedVersion).toBeNull();
	}
	const rejected = { ...qualified, state: { ...qualified.state, publicationReceipts: {
		python: { ...python, publicConsumer: { ...python.publicConsumer, result: 'failed' } }, core,
	} } as unknown as DistributionInputs['state'] };
	expect(installDistribution('python', rejected).identity.publicEvidence?.consumer).toBeNull();

	for (const [component, receipt] of [
		['python', { ...python, pep440Version: '0.12.3' }],
		['python', { ...python, commit: 'c'.repeat(40) }],
		['core', { ...core, publicConsumer: { ...core.publicConsumer, archiveSha256: 'c'.repeat(64) } }],
	] as const) {
		const altered = { ...qualified, state: { ...qualified.state,
			publicationReceipts: { ...qualified.state.publicationReceipts, [component]: receipt },
		} as DistributionInputs['state'] };
		const entry = installDistribution(component, altered);
		expect(entry.identity.published).toBe(false);
		expect(entry.installation.kind).toBe('source');
	}
});

test('default package identities agree with an explicit repository root when invoked from Docs', () => {
	const root = resolve(import.meta.dir, '../../..');
	const registryModule = join(root, 'libs/package-downloads/downloads.registry.ts');
	const result = spawnSync(process.execPath, ['-e', `import { resolvePackageIdentities } from ${JSON.stringify(registryModule)};
		console.log(JSON.stringify(resolvePackageIdentities()));`], { cwd: join(root, 'apps/docs'), encoding: 'utf8' });
	expect(result.status, result.stderr).toBe(0);
	expect(JSON.parse(result.stdout)).toEqual(resolvePackageIdentities(root));
});

test('installation uses the exact public package receipt and pins its command', () => {
	expect(installDistribution('ts').installation).toEqual({
		kind: 'published', version: '0.14.0', command: 'npm install yampdf@0.14.0', url: 'https://www.npmjs.com/package/yampdf/v/0.14.0',
	});
	expect(installDistribution('ts', installationInputs(npmPublication, '0.15.0'))).toMatchObject({
		verifiedPublishedVersion: '0.14.0', installation: { kind: 'local', version: '0.15.0' },
	});
});

test('a bare published pointer or a mismatched receipt cannot provide a registry command', () => {
	for (const receipt of [null, ...[
		{ package: 'other' }, { registry: 'pypi' }, { version: '0.13.1' }, { componentTag: 'ts/v0.13.1' },
		{ commit: 'c'.repeat(40) }, { projectTag: 'latest' }, { projectTag: 'v0.32.0' }, { sha256: 'bad-digest' },
	].map((fields) => ({ ...npmPublication, ...fields }))]) {
		const result = installDistribution('ts', installationInputs(receipt));
		expect(result.verifiedPublishedVersion).toBeNull();
		expect(result.installation).toEqual({ kind: 'source', version: '0.14.0', url: 'https://github.com/CartagoGit/yampdf/releases/tag/ts%2Fv0.14.0' });
	}
	for (const component of ['python', 'php']) {
		expect(installDistribution(component).installation.kind).toBe('source');
		expect(installDistribution(component, { ...installationInputs(), archiveReceipts: {} }).installation).not.toHaveProperty('command');
	}
});

test('installation offers only an attached archive matching the exact component release', () => {
	const archive = {
		component: 'python', version: '0.12.3', componentTag: 'python/v0.12.3',
		commit: releaseCommit, name: 'yampdf-0.12.3-py3-none-any.whl', sha256: packageDigest,
	};
	const receipts = { ...installationInputs(), archiveReceipts: { python: archive } };
	expect(installDistribution('python', receipts).installation).toEqual({
		kind: 'archive', version: '0.12.3', sha256: packageDigest,
		url: 'https://github.com/CartagoGit/yampdf/releases/download/python%2Fv0.12.3/yampdf-0.12.3-py3-none-any.whl',
	});
	expect(installDistribution('php', receipts).installation.kind).toBe('source');
	for (const fields of [{ version: '0.12.2' }, { component: 'php' }, { commit: 'c'.repeat(40) }, { componentTag: 'v0.33.0' },
		{ name: '../archive.zip' }, { name: 'archive.zip.sha256' }, { sha256: 'unknown' }]) {
		expect(installDistribution('python', { ...receipts, archiveReceipts: { python: { ...archive, ...fields } } }).installation.kind).toBe('source');
	}
});

const packageIdentity: PackageIdentity = {
	componentId: 'ts', title: 'YamPdf TypeScript/JavaScript binding', registry: 'npm', packageName: 'yampdf',
	currentVersion: '1.2.3', releasedVersion: '1.2.3', knownVersions: ['1.2.3'], published: true,
	registryUrl: 'https://www.npmjs.com/package/yampdf', projectReleaseTag: 'v1.2.3', projectReleaseCommit: 'a'.repeat(40),
	projectReleaseIdentitySource: 'verified-npm-publication', releaseUrl: 'https://github.com/CartagoGit/yampdf/releases/tag/v1.2.3',
};
function observation(value: Partial<DownloadObservation> = {}): DownloadObservation {
	return {
		...value,
		componentId: value.componentId ?? 'ts', packageName: value.packageName === undefined ? 'yampdf' : value.packageName,
		version: value.version ?? null, level: value.level ?? 'package', assetName: value.assetName ?? null,
		registry: value.registry === undefined ? 'npm' : value.registry, status: value.status ?? 'measured',
		downloads: value.downloads === undefined ? 0 : value.downloads, unit: 'downloads',
		interval: value.interval === undefined ? 'daily' : value.interval,
		start: value.start === undefined ? null : value.start, end: value.end === undefined ? null : value.end,
		observedAt: value.observedAt ?? generatedAt, completeThrough: value.completeThrough ?? null,
		confirmedCompleteDays: value.confirmedCompleteDays ?? [], coverage: value.coverage ?? 'fixture',
		provenance: value.provenance === undefined ? null : value.provenance, note: value.note === undefined ? null : value.note,
	};
}
const snapshot: DownloadSnapshot = {
	schemaVersion: 1, generatedAt, requestedWindow: { start: '2026-03-01', end: '2026-03-03' },
	packages: [packageIdentity],
	observations: [
		observation({ level: 'package', registry: 'npm', status: 'measured', downloads: 5, interval: 'daily', start: '2026-03-01', end: '2026-03-01' }),
		observation({ level: 'package', registry: 'npm', status: 'reportable-zero', downloads: 0, interval: 'daily', start: '2026-03-03', end: '2026-03-03' }),
		observation({ level: 'version', registry: 'npm', status: 'measured', downloads: 2, interval: 'seven-day-version', version: '1.2.3', start: null, end: null }),
		observation({ componentId: 'project', packageName: null, level: 'native-asset', registry: 'github', status: 'measured', downloads: 7, interval: 'cumulative', assetName: 'yampdf-worker-linux-x64-glibc', sourceReleaseTag: 'v1.2.3', start: null, end: null, coverage: 'lifetime' }),
	],
};

let directory: string;
let root: string;
let snapshotPath: string;
beforeAll(() => {
	directory = mkdtempSync(join(tmpdir(), 'yampdf-downloads-cli-'));
	root = resolve(import.meta.dir, '../../..');
	snapshotPath = join(directory, 'snapshot.json');
	writeFileSync(snapshotPath, JSON.stringify(snapshot));
});
afterAll(() => rmSync(directory, { recursive: true, force: true }));

async function invoke(args: readonly string[], inputPath = snapshotPath) {
	let stdout = '';
	let stderr = '';
	const code = await runDownloadsCommand(args, {
		cwd: root, snapshotPath: inputPath, now: new Date(generatedAt),
		stdout: (value) => { stdout += `${value}\n`; },
		stderr: (value) => { stderr += `${value}\n`; },
	});
	return { code, stdout, stderr };
}

function requestedWindow(end: string, days: number) {
	return {
		start: new Date(Date.parse(`${end}T00:00:00Z`) - (days - 1) * 86_400_000).toISOString().slice(0, 10),
		end,
	};
}

function coverageSnapshot(days: number): DownloadSnapshot {
	const window = requestedWindow('2026-03-03', days);
	const daily = Array.from({ length: days }, (_, index) => {
		const start = new Date(Date.parse(`${window.start}T00:00:00Z`) + index * 86_400_000).toISOString().slice(0, 10);
		if (start === '2026-03-03') return observation({ start, end: start, status: 'stale', downloads: 8, observedAt: '2026-02-01T12:00:00.000Z' });
		if (start === '2026-03-02') return observation({ start, end: start, status: 'partial', downloads: 9, observedAt: '2026-03-02T12:00:00.000Z' });
		return observation({ start, end: start, status: 'measured', downloads: index, observedAt: `${start}T12:00:00.000Z` });
	});
	return {
		schemaVersion: 1,
		generatedAt,
		requestedWindow: window,
		packages: [packageIdentity],
		observations: [
			...daily,
			observation({ componentId: 'project', packageName: null, level: 'native-asset', registry: 'github', status: 'counter-reset', downloads: 7, counterReset: { previous: 8, current: 7 }, interval: 'cumulative', assetName: 'yampdf-worker-linux-x64-glibc', start: null, end: null, observedAt: generatedAt }),
		],
	};
}

test('validates a bounded schema-v1 offline snapshot before formatting', () => {
	expect(parseDownloadSnapshot(snapshot)).toEqual(snapshot);
	expect(() => parseDownloadSnapshot({ ...snapshot, schemaVersion: 2 })).toThrow('schemaVersion 1');
	expect(() => parseDownloadSnapshot({ ...snapshot, generatedAt: 'tomorrow' })).toThrow('schemaVersion 1');
});

test('keeps bounded last-good observations stale when the latest provider result is unreported', () => {
	const previous: DownloadSnapshot = {
		...snapshot,
		generatedAt: '2026-03-03T12:00:00.000Z',
		observations: snapshot.observations.filter(({ interval }) => interval === 'daily' || interval === 'cumulative'),
	};
	const current: DownloadSnapshot = {
		...snapshot,
		observations: [
			observation({ status: 'unreported', downloads: null, level: 'package', registry: 'npm', interval: 'daily', start: '2026-03-01', end: '2026-03-01', note: 'provider omitted the day' }),
			observation({ componentId: 'project', packageName: null, status: 'unavailable', downloads: null, level: 'native-asset', registry: 'github', interval: 'cumulative', assetName: null, start: null, end: null, note: 'provider unavailable' }),
		],
	};
	const merged = mergeDownloadSnapshots(previous, current, new Date(generatedAt));
	expect(merged.observations.find(({ interval, start }) => interval === 'daily' && start === '2026-03-01')).toMatchObject({ status: 'stale', downloads: 5 });
	expect(merged.observations.find(({ level, assetName }) => level === 'native-asset' && assetName === 'yampdf-worker-linux-x64-glibc')).toMatchObject({ status: 'stale', downloads: 7 });
	expect(mergeDownloadSnapshots(merged, current, new Date(generatedAt)).observations).toHaveLength(merged.observations.length);
});

test('retains individual source observations only within the configured history window', () => {
	const old = observation({
		status: 'stale', downloads: 41, level: 'native-asset', registry: 'github', interval: 'cumulative',
		componentId: 'project', packageName: null, assetName: 'yampdf-worker-linux-x64-glibc', sourceReleaseTag: 'v1.2.3',
		observedAt: '2025-11-01T12:00:00.000Z',
	});
	const recentNpm = observation({ downloads: 12, status: 'measured', observedAt: '2026-03-03T12:00:00.000Z' });
	const freshNpm = observation({ downloads: 4, status: 'measured', observedAt: generatedAt, start: '2026-03-03', end: '2026-03-03' });
	const previous: DownloadSnapshot = { ...snapshot, observations: [old, recentNpm] };
	const current: DownloadSnapshot = { ...snapshot, observations: [freshNpm] };
	const merged = mergeDownloadSnapshots(previous, current, new Date(generatedAt), 90);
	expect(merged.observations).toHaveLength(1);
	expect(merged.observations).toMatchObject([{ registry: 'npm', downloads: 4, status: 'measured' }]);
});

test('collector retries Retry-After and reuses bounded provider ETags from the previous snapshot', async () => {
	const window = { start: '2026-03-01', end: '2026-03-03' };
	const rangeUrl = npmRangeUrl('yampdf', window.start, window.end);
	const versionsUrl = npmVersionsUrl('yampdf');
	const releaseUrl = githubReleaseUrl('v1.2.3');
	const assetUrl = githubReleaseAssetsUrl(11, 1);
	let rateLimited = false;
	let cachedPhase = false;
	const calls: { url: string; etag: string | null }[] = [];
	const fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
		const url = String(input);
		calls.push({ url, etag: new Headers(init?.headers).get('if-none-match') });
		if (url === rangeUrl) {
			if (!rateLimited && !cachedPhase) { rateLimited = true; return new Response('limited', { status: 429, headers: { 'retry-after': '0' } }); }
			if (cachedPhase) return new Response(null, { status: 304, headers: { etag: '"range-v1"' } });
			return Response.json({ package: 'yampdf', start: window.start, end: window.end, downloads: [{ day: '2026-03-01', downloads: 5 }] }, { headers: { etag: '"range-v1"' } });
		}
		if (url === versionsUrl) {
			if (cachedPhase) return new Response(null, { status: 304, headers: { etag: '"versions-v1"' } });
			return Response.json({ package: 'yampdf', downloads: { '1.2.3': 2 } }, { headers: { etag: '"versions-v1"' } });
		}
		if (url === releaseUrl) return Response.json({ id: 11, tag_name: 'v1.2.3', html_url: 'https://github.com/CartagoGit/yampdf/releases/tag/v1.2.3', draft: false, prerelease: false, published_at: '2026-03-03T00:00:00Z' });
		if (url === assetUrl) return Response.json([]);
		return new Response('unexpected URL', { status: 500 });
	};
	const identity = { tag: 'v1.2.3', commit: 'a'.repeat(40), source: 'verified-npm-publication' as const };
	const first = await collectDownloadSnapshot([packageIdentity], window, { fetch, now: () => new Date(generatedAt), projectReleaseIdentity: identity });
	expect(rateLimited).toBe(true);
	expect(calls.filter(({ url }) => url === rangeUrl)).toHaveLength(2);
	cachedPhase = true;
	const secondAt = '2026-03-05T12:00:00.000Z';
	const second = await collectDownloadSnapshot([packageIdentity], window, { fetch, now: () => new Date(secondAt), projectReleaseIdentity: identity, previous: first });
	expect(calls.find(({ url, etag }) => url === rangeUrl && etag === '"range-v1"')).toBeDefined();
	expect(calls.find(({ url, etag }) => url === versionsUrl && etag === '"versions-v1"')).toBeDefined();
	expect(second.observations.filter(({ registry, interval, status }) => registry === 'npm' && interval === 'daily' && status === 'measured')).toMatchObject([{ downloads: 5, observedAt: generatedAt, provenance: { etag: '"range-v1"', retrievedAt: generatedAt } }]);
	expect(second.observations.filter(({ registry, interval }) => registry === 'npm' && interval === 'seven-day-version')).toMatchObject([{ downloads: 2, observedAt: generatedAt, provenance: { etag: '"versions-v1"', retrievedAt: generatedAt } }]);
});

test('GitHub asset pages are fetched unconditionally and a duplicate across pages invalidates the whole scan', async () => {
	const window = { start: '2026-03-01', end: '2026-03-03' };
	const releaseUrl = githubReleaseUrl('v1.2.3');
	const firstPageUrl = githubReleaseAssetsUrl(11, 1);
	const secondPageUrl = githubReleaseAssetsUrl(11, 2);
	const worker = { id: 1, name: 'yampdf-worker-linux-x64-glibc', download_count: 2 };
	const firstPage = [worker, ...Array.from({ length: 99 }, (_, index) => ({ id: index + 2, name: `asset-${index + 2}`, download_count: 0 }))];
	let duplicateAcrossPages = false;
	let unrequested304 = false;
	const calls: { url: string; etag: string | null }[] = [];
	const fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
		const url = String(input);
		calls.push({ url, etag: new Headers(init?.headers).get('if-none-match') });
		if (url === releaseUrl) return Response.json({ id: 11, tag_name: 'v1.2.3', html_url: 'https://github.com/CartagoGit/yampdf/releases/tag/v1.2.3', draft: false, prerelease: false, published_at: '2026-03-03T00:00:00Z' });
		if (url === firstPageUrl) return unrequested304 ? new Response(null, { status: 304, headers: { etag: '"assets-page-1"' } }) : Response.json(firstPage, { headers: { etag: '"assets-page-1"' } });
		if (url === secondPageUrl) return Response.json(duplicateAcrossPages ? [worker] : [{ id: 101, name: 'asset-101', download_count: 3 }], { headers: { etag: '"assets-page-2"' } });
		return new Response('unexpected URL', { status: 500 });
	};
	const identity = { tag: 'v1.2.3', commit: 'a'.repeat(40), source: 'verified-npm-publication' as const };
	const first = await collectDownloadSnapshot([packageIdentity], window, { fetch, now: () => new Date(generatedAt), projectReleaseIdentity: identity });
	expect(first.observations.find(({ registry, assetName }) => registry === 'github' && assetName === worker.name)).toMatchObject({ status: 'measured', downloads: 2, provenance: { url: firstPageUrl } });
	duplicateAcrossPages = true;
	const second = await collectDownloadSnapshot([packageIdentity], window, { fetch, now: () => new Date('2026-03-05T12:00:00.000Z'), projectReleaseIdentity: identity, previous: first });
	const github = second.observations.filter(({ registry }) => registry === 'github');
	expect(github).toHaveLength(1);
	expect(github[0]).toMatchObject({ status: 'unavailable', downloads: null });
	unrequested304 = true;
	const third = await collectDownloadSnapshot([packageIdentity], window, { fetch, now: () => new Date('2026-03-06T12:00:00.000Z'), projectReleaseIdentity: identity, previous: first });
	expect(third.observations.filter(({ registry }) => registry === 'github')).toMatchObject([{ status: 'unavailable', downloads: null }]);
	expect(calls.filter(({ url, etag }) => (url === firstPageUrl || url === secondPageUrl) && etag === null)).toHaveLength(5);
});

test('filters package, source, daily days and version without adding levels or sources', async () => {
	const recent = await invoke(['--package', 'yampdf', '--registry', 'npm', '--days', '1', '--json']);
	expect(recent.code).toBe(0);
	const report = JSON.parse(recent.stdout) as { status: string; observations: DownloadObservation[] };
	expect(report.status).toBe('available');
	expect(report.observations.map(({ level, downloads }) => [level, downloads])).toEqual([['package', 0], ['version', 2]]);
	expect(report.observations.every(({ registry }) => registry === 'npm')).toBe(true);

	const version = await invoke(['--package', 'project', '--registry', 'github', '--version', 'v1.2.3', '--json']);
	const versionReport = JSON.parse(version.stdout) as { observations: DownloadObservation[] };
	expect(versionReport.observations).toMatchObject([{ componentId: 'project', sourceReleaseTag: 'v1.2.3', interval: 'cumulative', downloads: 7 }]);
});

test('reports selected daily coverage with a clamped legacy window and separates source freshness', async () => {
	const full = coverageSnapshot(90);
	const filters = (days: number) => ({ packages: [], registry: null, days, version: null });
	const seven = selectPackageDownloads(full, filters(7), new Date(generatedAt));
	const thirty = selectPackageDownloads(full, filters(30), new Date(generatedAt));
	const ninety = selectPackageDownloads(full, filters(90), new Date(generatedAt));
	expect(seven.coverage).toMatchObject({ selectedDays: 7, requestedDays: 7, observedDailyDays: 7, measuredDailyDays: 5 });
	expect(thirty.coverage).toMatchObject({ selectedDays: 30, requestedDays: 30, observedDailyDays: 30, measuredDailyDays: 28 });
	expect(ninety.coverage).toMatchObject({ selectedDays: 90, requestedDays: 90, observedDailyDays: 90, measuredDailyDays: 88 });
	expect(ninety.coverage.sources.npm).toMatchObject({ observations: 90, measured: 88, stale: 1, partial: 1, latestMeasuredAt: '2026-03-01T12:00:00.000Z', latestObservedAt: '2026-03-02T12:00:00.000Z' });
	expect(ninety.coverage.sources.github).toMatchObject({ observations: 1, measured: 1, stale: 0, partial: 0 });
	expect(ninety.observations.filter(({ interval }) => interval === 'cumulative')).toHaveLength(1);

	const legacy = selectPackageDownloads(coverageSnapshot(30), filters(90), new Date(generatedAt));
	expect(legacy.coverage).toMatchObject({ selectedDays: 90, requestedDays: 30, observedDailyDays: 30, measuredDailyDays: 28 });

	const path = join(directory, 'coverage-snapshot.json');
	writeFileSync(path, JSON.stringify(full));
	let stdout = '';
	let stderr = '';
	const code = await runDownloadsCommand(['--days', '7', '--json'], {
		cwd: root, snapshotPath: path, now: new Date(generatedAt),
		stdout: (value) => { stdout += `${value}\n`; }, stderr: (value) => { stderr += `${value}\n`; },
	});
	expect(code).toBe(0);
	expect(stderr).toBe('');
	const json = JSON.parse(stdout) as { coverage: { selectedDays: number; requestedDays: number; sources: Record<string, { measured: number; stale: number; partial: number }> } };
	expect(json.coverage).toMatchObject({ selectedDays: 7, requestedDays: 7, sources: { npm: { measured: 5, stale: 1, partial: 1 } } });
	let human = '';
	await runDownloadsCommand(['--days', '7'], {
		cwd: root, snapshotPath: path, now: new Date(generatedAt),
		stdout: (value) => { human += `${value}\n`; }, stderr: () => undefined,
	});
	expect(human).toContain('Coverage: 5/7 measured daily days (7 observed)');
	expect(human).toContain('Source npm: 5 measured, 1 stale, 1 partial');
	expect(human).not.toContain('Source total:');
});

test('human and JSON output describe the same filtered observations and source range', async () => {
	const args = ['--package', 'yampdf', '--registry', 'npm', '--days', '1'];
	const human = await invoke(args);
	const json = await invoke([...args, '--json']);
	const report = JSON.parse(json.stdout) as { observations: DownloadObservation[] };
	expect(human.stdout).toContain('Requested UTC window: 2026-03-01 to 2026-03-03');
	expect(human.stdout).toContain('0 downloads (reportable-zero)');
	expect(human.stdout).toContain('2 downloads (measured)');
	expect(human.stdout).toContain(`observed ${generatedAt}`);
	expect(human.stdout).toContain('counts are not added');
	expect(report.observations).toHaveLength(2);
});

test('missing or malformed snapshots are explicit and never trigger a fetch or worker startup', async () => {
	let stdout = '';
	let stderr = '';
	const missingCode = await runDownloadsCommand(['--json'], {
		cwd: directory, snapshotPath: 'missing.json', now: new Date(generatedAt),
		stdout: (value) => { stdout += value; }, stderr: (value) => { stderr += value; },
	});
	expect(missingCode).toBe(0);
	expect(JSON.parse(stdout)).toMatchObject({ status: 'unavailable', reason: expect.stringContaining('never fetch') });
	expect(stderr).toBe('');

	const malformedPath = join(directory, 'malformed.json');
	writeFileSync(malformedPath, JSON.stringify({ schemaVersion: 1 }));
	const malformed = await runDownloadsCommand(['--json'], {
		cwd: directory, snapshotPath: malformedPath,
		stdout: (value) => { stdout = value; }, stderr: (value) => { stderr = value; },
	});
	expect(malformed).toBe(1);
	expect(JSON.parse(stdout)).toMatchObject({ status: 'unavailable' });

	const oversizedPath = join(directory, 'oversized.json');
	writeFileSync(oversizedPath, Buffer.alloc(4 * 1024 * 1024 + 1, 0x20));
	const oversized = await runDownloadsCommand(['--json'], {
		cwd: directory, snapshotPath: oversizedPath,
		stdout: (value) => { stdout = value; }, stderr: (value) => { stderr = value; },
	});
	expect(oversized).toBe(1);
	expect(JSON.parse(stdout)).toMatchObject({ status: 'unavailable', reason: expect.stringContaining('exceeds 4194304 bytes') });

	const workerHome = join(directory, 'worker-home');
	const root = resolve(import.meta.dir, '../../..');
	const result = spawnSync(process.execPath, ['run', 'apps/runner/src/yampdf.script.ts', 'downloads', '--snapshot', snapshotPath, '--json'], {
		cwd: root, encoding: 'utf8', timeout: 15_000,
		env: { ...process.env, YAMPDF_HOME: workerHome, YAMPDF_DOWNLOADS_SNAPSHOT: undefined },
	});
	expect(result.status, result.stderr).toBe(0);
	expect(JSON.parse(result.stdout)).toMatchObject({ status: 'available' });
	expect(existsSync(workerHome)).toBe(false);
});

test('rejects invalid filters and preserves setup help without starting a worker', () => {
	const invalid = spawnSync(process.execPath, ['run', 'apps/runner/src/yampdf.script.ts', 'downloads', '--days', '0'], {
		cwd: root, encoding: 'utf8', timeout: 15_000,
	});
	expect(invalid.status).toBe(2);
	expect(invalid.stderr).toContain('--days must be an integer from 1 to 90');
	const help = spawnSync(process.execPath, ['run', 'product/yampdf/bindings/ts/src/worker-provision.script.ts', '--help'], {
		cwd: root, encoding: 'utf8', timeout: 15_000,
	});
	expect(help.status, help.stderr).toBe(0);
	expect(help.stdout.trim()).toBe('Usage: yampdf setup | version | downloads');
});

const phpPublication = {
	schemaVersion: 1, kind: 'verified-packagist-publication', registry: 'packagist', package: 'yampdf/yampdf',
	version: '0.11.2', versionNormalized: '0.11.2.0', componentTag: 'php/v0.11.2', composerTag: '0.11.2',
	commit: releaseCommit, projectTag: 'v0.33.0', projectCommit: releaseCommit, componentProjectTag: 'v0.33.0',
	coreVersion: '0.11.2', workerReleaseTag: 'v0.27.0', workerRevision: 'c'.repeat(40),
	endpoint: 'https://packagist.org/packages/yampdf/yampdf.json', bodySha256: packageDigest, observedAt: generatedAt,
};
function phpInstallationInputs(receipt: Record<string, unknown> | null = phpPublication): DistributionInputs {
	const inputs = installationInputs();
	return {
		...inputs,
		state: {
			...inputs.state,
			published: { ...inputs.state.published, php: '0.11.2' },
			components: { ...inputs.state.components, php: { releasedVersion: '0.11.2', releasedCommit: releaseCommit, publishedVersion: '0.11.2' } },
			publicationReceipts: { ts: npmPublication, ...(receipt ? { php: receipt } : {}) },
		} as unknown as DistributionInputs['state'],
		compatibility: { components: { ...inputs.compatibility!.components, php: { version: '0.11.2', coreVersion: '0.11.2' } } },
	};
}

test('verified Packagist evidence projects the independent PHP version as an exact Composer constraint', () => {
	const result = installDistribution('php', phpInstallationInputs());
	expect(result.identity.published).toBe(true);
	expect(result.verifiedPublishedVersion).toBe('0.11.2');
	expect(result.installation).toEqual({ kind: 'published', version: '0.11.2', url: 'https://packagist.org/packages/yampdf/yampdf', command: 'composer require yampdf/yampdf:0.11.2' });
	expect(installDistribution('ts', phpInstallationInputs()).installation).toEqual(installDistribution('ts').installation);
});

test('historical PHP registry evidence survives both Git release and worker adoption advances', () => {
	const proof = { protocol: 'public-installed-default-render-v1', version: phpPublication.version, commit: releaseCommit, sha256: packageDigest };
	const inputs = phpInstallationInputs({ ...phpPublication, publicDefaultConsumer: proof });
	const baseline = { ...inputs, state: { ...inputs.state, components: { ...inputs.state.components,
		php: { ...inputs.state.components.php, adoptedCoreVersion: phpPublication.coreVersion } },
	} };
	const nextVersion = '0.11.3';
	const newer = withGitRelease(baseline, 'php', nextVersion, '0.12.0');
	const historical = installDistribution('php', newer);
	expect(historical.identity.publicEvidence).toMatchObject({ version: phpPublication.version, consumer: { sha256: packageDigest } });
	expect(historical.installation).toEqual({ kind: 'source', version: nextVersion, url: componentReleaseUrl(`php/v${nextVersion}`) });
	const draft = installDistribution('php', { ...baseline, compatibility: newer.compatibility });
	expect(draft.identity.publicEvidence).toEqual(historical.identity.publicEvidence);
	expect(draft.installation).toEqual({ kind: 'local', version: nextVersion });
	expect(installDistribution('php', withGitRelease(baseline, 'php', phpPublication.version, '0.12.0')).verifiedPublishedVersion).toBeNull();
});

test('bare PHP publication pointers, wrong project versions and forged or mismatched receipts cannot supply a Composer command', () => {
	for (const receipt of [null, ...[
		{ version: '0.33.0' }, { composerTag: 'v0.11.2' }, { componentTag: 'v0.33.0' },
		{ commit: 'd'.repeat(40) }, { coreVersion: '0.14.1' }, { package: 'other/package' }, { registry: 'npm' },
		{ kind: 'caller-json' }, { versionNormalized: '0.33.0.0' }, { workerRevision: 'unknown' },
		{ workerReleaseTag: 'latest' }, { bodySha256: 'unknown' }, { endpoint: 'https://example.invalid' }, { observedAt: 'invalid' },
	].map(fields => ({ ...phpPublication, ...fields }))]) {
		const result = installDistribution('php', phpInstallationInputs(receipt));
		expect(result.identity.published).toBe(false);
		expect(result.verifiedPublishedVersion).toBeNull();
		expect(result.installation.kind).toBe('source');
		expect(result.installation).not.toHaveProperty('command');
	}
	const inputs = phpInstallationInputs();
	const changed = { ...inputs, compatibility: { components: { ...inputs.compatibility!.components, php: { version: '0.11.3', coreVersion: '0.11.2' } } } };
	expect(installDistribution('php', changed).installation).toEqual({ kind: 'local', version: '0.11.3' });
});


test('Composer availability does not verify a mismatched or failed consumer receipt', () => {
	const proof = { protocol: 'public-installed-default-render-v1', version: phpPublication.version, commit: releaseCommit, sha256: packageDigest };
	const qualified = (value: object) => installDistribution('php', phpInstallationInputs({ ...phpPublication, publicDefaultConsumer: value })).identity;
	expect(qualified(proof).publicEvidence?.consumer?.sha256).toBe(packageDigest);
	for (const invalid of [{ ...proof, result: 'failed' }, { ...proof, commit: 'c'.repeat(40) }, { ...proof, sha256: undefined }]) {
		expect(qualified(invalid).published).toBe(true);
		expect(qualified(invalid).publicEvidence?.consumer).toBeNull();
	}
});

test('current Composer p2 receipt projects PHP independently and cannot masquerade as full API provenance', () => {
	const receipt = { ...phpPublication, kind: 'verified-composer-p2-publication', endpoint: 'https://repo.packagist.org/p2/yampdf/yampdf.json' };
	expect(installDistribution('php', phpInstallationInputs(receipt)).verifiedPublishedVersion).toBe('0.11.2');
	for (const wrong of [{ ...receipt, endpoint: phpPublication.endpoint }, { ...phpPublication, endpoint: receipt.endpoint }]) {
		expect(installDistribution('php', phpInstallationInputs(wrong)).verifiedPublishedVersion).toBeNull();
	}
});

test('Maven publication requires the exact public consumer and all independently versioned archives', () => {
	const version = '0.99.0';
	const receiptFor = (version: string, commit: string, projectTag: string) => {
		const archives = ['.jar', '.pom', '-sources.jar', '-javadoc.jar'].map(suffix => ({ name: `yampdf-java-${version}${suffix}`, sha256: packageDigest }));
		return { schemaVersion: 1, kind: 'verified-maven-publication', registry: 'maven-central', package: 'io.yampdf:yampdf-java', version,
			commit, componentTag: `java/v${version}`, projectTag, archives,
			publicConsumer: { protocol: 'maven-public-installed-default-render-v1', version, commit, jarSha256: packageDigest,
				pomSha256: packageDigest, archiveSource: 'central', result: 'passed', scratchRemoved: true } };
	};
	const receipt = receiptFor(version, releaseCommit, 'v0.33.0');
	const base = installationInputs();
	const withReceipt = (value: unknown) => ({ ...base, state: { ...base.state, published: { ...base.state.published, java: version },
		components: { ...base.state.components, java: { releasedVersion: version, releasedCommit: releaseCommit, publishedVersion: version } },
		publicationReceipts: { ...base.state.publicationReceipts, java: value } },
		compatibility: { components: { ...base.compatibility?.components, java: { version } } },
		manifests: { ...base.manifests, [distribution.publishers.java.packageManifest]: { name: receipt.package } } }) as unknown as DistributionInputs;
	const installed = installDistribution('java', withReceipt(receipt));
	expect(installed.identity.published).toBe(true);
	expect(installed.verifiedPublishedVersion).toBe(version);
	expect(installed.installation).toMatchObject({ kind: 'published', command: `mvn dependency:get -Dartifact=io.yampdf:yampdf-java:${version}` });
	const nextVersion = '0.99.1';
	const newer = withGitRelease(withReceipt(receipt), 'java', nextVersion);
	const historical = installDistribution('java', newer);
	expect(historical.verifiedPublishedVersion).toBe(version);
	expect(historical.identity.publicEvidence).toMatchObject({
		version, componentReleaseUrl: componentReleaseUrl(`java/v${version}`), installUrl: expect.stringContaining(version),
	});
	expect(historical.installation).toEqual({ kind: 'source', version: nextVersion, url: componentReleaseUrl(`java/v${nextVersion}`) });
	const draft = installDistribution('java', { ...withReceipt(receipt), compatibility: newer.compatibility });
	expect(draft.identity.publicEvidence).toEqual(historical.identity.publicEvidence);
	expect(draft.installation).toEqual({ kind: 'local', version: nextVersion });
	for (const wrong of [withGitRelease(withReceipt(receipt), 'java', version), withGitRelease(withReceipt(receipt), 'java', '0.98.9')]) {
		expect(installDistribution('java', wrong)).toMatchObject({ verifiedPublishedVersion: null, identity: { published: false } });
	}
	const promotedReceipt = receiptFor(nextVersion, newer.state.lastRelease.revision, newer.state.lastRelease.tag);
	const promoted = installDistribution('java', { ...newer, state: { ...newer.state,
		components: { ...newer.state.components, java: { ...newer.state.components.java, publishedVersion: nextVersion } },
		publicationReceipts: { ...newer.state.publicationReceipts, java: promotedReceipt },
	} as unknown as DistributionInputs['state'] });
	expect(promoted).toMatchObject({ verifiedPublishedVersion: nextVersion, installation: { kind: 'published', version: nextVersion } });
	for (const value of [undefined, { ...receipt, archives: receipt.archives.slice(0, 3) },
		{ ...receipt, publicConsumer: { ...receipt.publicConsumer, archiveSource: 'proof-candidate' } },
		{ ...receipt, publicConsumer: { ...receipt.publicConsumer, jarSha256: 'c'.repeat(64) } }])
		expect(installDistribution('java', withReceipt(value)).identity.published).toBe(false);
});

test('Go installation requires independently verified module and actual public PDF proof', () => {
	const version = '0.2.9';
	const module = `${components.components.go.goModuleRepository}/${components.components.go.path}`;
	const nestedTag = `${components.components.go.path}/v${version}`;
	const sum = `h1:${Buffer.alloc(32, 1).toString('base64')}`;
	const goModSum = `h1:${Buffer.alloc(32, 2).toString('base64')}`;
	const publicArchive = { sha256: packageDigest, bytes: 42, sum, goModSum };
	const phase = { qpdf: 'passed', pages: 1, mergedPages: 2, size: 'A5', text: 'verified', bytes: 8, mergedBytes: 16,
		sha256: packageDigest, mergedSha256: packageDigest, noWorkerProcessRemained: true };
	const proof = { schemaVersion: 1, protocol: 'go-public-installed-default-render-v1', kind: 'go', result: 'passed', expectedVersion: version,
		expectedCommit: releaseCommit, promotion: 79, certifiedCandidate: 'c'.repeat(40), nestedTag, importInert: true, pdfOnlyBeforeBrowser: true,
		scratchRemoved: true, registryWrites: 0, producerInputsSha256: packageDigest, network: { cold: 'bridge', warm: 'none' },
		registry: { module, version: `v${version}`, proxy: 'https://proxy.golang.org', sumdb: 'sum.golang.org', archiveSha256: packageDigest,
			archiveBytes: 42, sum, goModSum, installTarget: module, exactSourceFiles: 18, runtime: 'go1.27.5' },
		worker: { sha256: packageDigest, manifestSha256: packageDigest, bytes: 42 },
		engine: { archiveSha256: packageDigest, binarySha256: packageDigest, recordSha256: packageDigest }, cold: phase, warm: phase };
	const receipt = { schemaVersion: 1, kind: 'verified-go-publication', registry: 'go-modules', package: module, version, commit: releaseCommit,
		componentTag: `go/v${version}`, projectTag: 'v0.33.0', nestedTag, promotion: 79, certifiedCandidate: proof.certifiedCandidate,
		publicArchive, publicConsumer: proof, publicProofSha256: packageDigest, proxyInfoSha256: packageDigest };
	const base = installationInputs();
	const withReceipt = (value: unknown) => ({ ...base, state: { ...base.state, published: { ...base.state.published, go: version },
		components: { ...base.state.components, go: { releasedVersion: version, releasedCommit: releaseCommit, publishedVersion: version } },
		publicationReceipts: { ...base.state.publicationReceipts, go: value } },
		compatibility: { components: { ...base.compatibility?.components, go: { version } } },
		manifests: { ...base.manifests, [distribution.publishers.go.packageManifest]: { name: module } } }) as unknown as DistributionInputs;
	const installed = installDistribution('go', withReceipt(receipt));
	expect(installed.identity.published).toBe(true);
	expect(installed.identity.currentVersion).toBe(version);
	expect(installed.verifiedPublishedVersion).toBe(version);
	expect(installed.installation).toEqual({ kind: 'published', version, command: `go get ${module}@v${version}`, url: `https://pkg.go.dev/${module}@v${version}` });
	for (const value of [undefined, { ...receipt, commit: 'd'.repeat(40) }, { ...receipt, nestedTag: `go/v${version}` }, { ...receipt, projectTag: 'v0.99.0' },
		{ ...receipt, publicArchive: { ...publicArchive, sum: 'missing' } }, { ...receipt, publicArchive: { ...publicArchive, sha256: 'd'.repeat(64) } },
		{ ...receipt, publicConsumer: { ...proof, scratchRemoved: false } }, { ...receipt, publicConsumer: { ...proof, result: 'failed' } },
		{ ...receipt, publicConsumer: { ...proof, network: { cold: 'bridge', warm: 'bridge' } } },
		{ ...receipt, publicConsumer: { ...proof, registry: { ...proof.registry, sumdb: 'off' } } },
		{ ...receipt, publicConsumer: { ...proof, warm: { ...phase, mergedPages: 1 } } }]) {
		const invalid = installDistribution('go', withReceipt(value));
		expect(invalid.identity.published).toBe(false);
		expect(invalid.verifiedPublishedVersion).toBeNull();
		expect(invalid.installation.kind).toBe('source');
	}
});


test('current verified registry link stays attached to its own version while the next draft is prepared', () => {
 const lane = installDistribution('ts', installationInputs(npmPublication, '0.15.0'));
 expect(lane.installation.kind).toBe('local');
 expect(lane.identity.publicEvidence).toEqual({version:'0.14.0',
  installUrl:'https://www.npmjs.com/package/yampdf/v/0.14.0',
  componentReleaseUrl:'https://github.com/CartagoGit/yampdf/releases/tag/ts%2Fv0.14.0',consumer:null});
 expect(installDistribution('ts', installationInputs({...npmPublication,sha256:'invalid'})).identity.publicEvidence).toBeUndefined();
});

test('npm exposes its recorded consumer proof only for the matching public source', () => {
	const proof = { protocol: 'public-installed-default-render-v1', version: npmPublication.version,
		commit: npmPublication.commit, sha256: packageDigest };
	const identity = (evidence: typeof proof) =>
		installDistribution('ts', installationInputs({ ...npmPublication, publicDefaultConsumer: evidence })).identity;
	expect(identity(proof).publicEvidence?.consumer).toEqual({ sha256: packageDigest, workflowUrl: null });
	expect(identity({ ...proof, commit: 'f'.repeat(40) }).publicEvidence?.consumer).toBeNull();
	expect(identity({ ...proof, version: '0.99.0' }).publicEvidence?.consumer).toBeNull();
});

test('offline snapshots validate evidence links and exact version while preserving existing snapshots', () => {
 const identity = installDistribution('ts').identity;
 const snapshot = {schemaVersion:1 as const,generatedAt,requestedWindow:{start:'2026-03-04',end:'2026-03-04'},packages:[identity],observations:[]};
 expect(parseDownloadSnapshot(snapshot)).toEqual(snapshot);
 const evidence = identity.publicEvidence!;
 for (const invalid of [{...evidence,version:'0.15.0'}, {...evidence,installUrl:'javascript:void(0)'},
  {...evidence,installUrl:'https://example.invalid/package/yampdf'}, {...evidence,componentReleaseUrl:'https://test:secret@github.com/'},
  {...evidence,componentReleaseUrl:'https://github.com/other/yampdf/releases/tag/ts%2Fv0.14.0'},
  {...evidence,consumer:{sha256:packageDigest,workflowUrl:'https://github.com/other/yampdf/actions/runs/99'}},
  {...evidence,consumer:{sha256:'bad',workflowUrl:null}}]) {
  expect(() => parseDownloadSnapshot({...snapshot,packages:[{...identity,publicEvidence:invalid}]})).toThrow('schemaVersion');
 }
 const {publicEvidence: _evidence, ...legacy} = identity;
 expect(parseDownloadSnapshot({...snapshot,packages:[legacy]}).packages[0]).toEqual(legacy);
});

test('reads separately verified registry counters while keeping the legacy observations shape', async () => {
	const ruby: PackageIdentity = {
		...packageIdentity, componentId: 'ruby', registry: 'rubygems', currentVersion: '0.1.3',
		releasedVersion: '0.1.3', knownVersions: ['0.1.3'], registryUrl: 'https://rubygems.org/gems/yampdf',
	};
	const fallback = observation({ componentId: 'ruby', registry: null, downloads: null, status: 'unavailable', interval: null });
	const provenance = {
		source: 'rubygems' as const, url: 'https://rubygems.org/api/v1/downloads/yampdf-0.1.3.json',
		responseSha256: packageDigest, retrievedAt: generatedAt,
	};
	const packageTotal = observation({ componentId: 'ruby', registry: 'rubygems', downloads: 17, interval: 'cumulative', provenance });
	const exactVersion = { ...packageTotal, version: '0.1.3', level: 'version' as const, downloads: 6 };
	const legacy = { ...snapshot, packages: [packageIdentity, ruby], observations: [...snapshot.observations, fallback] };
	const extended = { ...legacy, registryCounters: [packageTotal, exactVersion] };
	expect(parseDownloadSnapshot(extended).observations).toEqual(parseDownloadSnapshot(legacy).observations);
	expect(() => parseDownloadSnapshot({ ...legacy, observations: [...legacy.observations, exactVersion] })).toThrow('schemaVersion');
	for (const counters of [
		[packageTotal, packageTotal],
		[{ ...exactVersion, version: '0.1.4' }],
		[{ ...packageTotal, provenance: { ...provenance, url: 'https://example.com/counter' } }],
	]) expect(() => parseDownloadSnapshot({ ...legacy, registryCounters: counters })).toThrow('registryCounters');
	const selected = selectPackageDownloads(extended, { packages: ['ruby'], registry: null, version: null, days: 1 }, new Date(generatedAt));
	expect(selected.observations.map(item => [item.level, item.downloads])).toEqual([['package', 17], ['version', 6]]);
	expect(selected.coverage.measuredDailyDays).toBe(0);
	const file = join(directory, 'registry-counters.json');
	writeFileSync(file, JSON.stringify(extended));
	const report = await invoke(['--registry', 'rubygems', '--version', '0.1.3', '--json'], file);
	expect(report.code).toBe(0);
	expect(JSON.parse(report.stdout).observations.map((item: DownloadObservation) => item.downloads)).toEqual([6]);
});
