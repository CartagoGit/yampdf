import { afterEach, expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { ROOT } from '../git.helper.ts';
import { recordNpmPublication } from '../record-npm.script.ts';
import { markRepositoryCache } from '../../../cache/repository-cache.service.ts';

const roots: string[] = [];
afterEach(() => {
	for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

const request = { projectTag: 'v0.2.0', tsTag: 'ts/v0.1.3', run: 27, attempt: 2 };
const version = '0.1.3';
const repository = 'CartagoGit/yampdf';
const registry = 'https://registry.npmjs.org';
const name = `yampdf-${version}.tgz`;
const tarball = `${registry}/yampdf/-/${name}`;
const archive = 'synthetic certified SDK bytes';
const artifactHash = createHash('sha256').update(archive).digest('hex');
const integrity = `sha512-${createHash('sha512').update(archive).digest('base64')}`;

function fixture(initialRequest = request, lifecycleStage = 'production', includeWorker = false) {
	const request = initialRequest;
	const version = request.tsTag.slice('ts/v'.length);
	const name = `yampdf-${version}.tgz`;
	const tarball = `${registry}/yampdf/-/${name}`;
	const root = mkdtempSync(join(tmpdir(), 'record-npm-spec-'));
	roots.push(root);
	const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Release Fixture', '-c', 'user.email=fixture@example.invalid', ...args], { cwd: root, encoding: 'utf8' }).trim();
	git('init', '-q');
	mkdirSync(join(root, 'releases'));
	const statePath = join(root, 'releases/state.json');
	writeFileSync(statePath, JSON.stringify({ versions: { ts: version } }));
	writeFileSync(join(root, 'releases/policy.json'), JSON.stringify({ versioning: { lifecycleStage } }));
	const pinPath = 'product/yampdf/core/toolchain/chrome-headless-shell.json';
	const producerPath = 'tools/scripts/package/public-consumer-proof.script.ts';
	if (includeWorker) {
		for (const file of [pinPath, producerPath, 'releases/components.json']) {
			mkdirSync(dirname(join(root, file)), { recursive: true });
			writeFileSync(join(root, file), readFileSync(join(ROOT, file)));
		}
	}
	git('add', '.');
	git('commit', '-qm', 'Fixture source');
	const commit = git('rev-parse', 'HEAD');
	git('update-ref', 'refs/remotes/origin/main', commit);
	for (const tag of [request.projectTag, request.tsTag]) git('tag', '-a', tag, '-m', tag);

	const otherReceipt = { package: 'yampdf', sha256: 'python proof' };
	const ledger: any = {
		versions: { ts: version, python: '0.8.0' },
		lastRelease: { tag: request.projectTag, revision: commit, versions: { ts: version, python: '0.8.0' } },
		published: { python: '0.7.0' } as Record<string, string>,
		publishedAt: 'previous time', publishedBy: 'previous publisher',
		components: {
			ts: { releasedVersion: version, releasedCommit: commit, publishedVersion: null, adoptedCoreVersion: '0.8.1' },
			python: { releasedVersion: '0.8.0', releasedCommit: commit, publishedVersion: '0.7.0' },
		},
		publicationReceipts: { python: otherReceipt },
	};
	const save = () => writeFileSync(statePath, `${JSON.stringify(ledger, null, 2)}\n`);
	const state = () => readFileSync(statePath, 'utf8');
	save();

	const worker = includeWorker ? {
		...JSON.parse(readFileSync(join(ROOT, 'product/yampdf/bindings/php/src/worker-assets.json'), 'utf8')),
		releaseTag: request.projectTag, revision: commit,
	} : undefined;
	let archive: string | Buffer = 'synthetic certified SDK bytes';
	if (worker) {
		const member = 'package/dist/worker-assets.json';
		mkdirSync(dirname(join(root, member)), { recursive: true });
		writeFileSync(join(root, member), JSON.stringify(worker));
		archive = execFileSync('tar', ['-czf', '-', member], { cwd: root });
	}
	const artifactHash = createHash('sha256').update(archive).digest('hex');
	const integrity = `sha512-${createHash('sha512').update(archive).digest('base64')}`;
	const candidate = join(root, 'candidate');
	mkdirSync(candidate);
	const identity = { schemaVersion: 1, component: 'ts', commit, version };
	const members = {
		'provenance.json': JSON.stringify({ ...identity, tag: request.tsTag, pullRequest: 3, certifiedCandidate: 'a'.repeat(40) }),
		'receipt.json': JSON.stringify({ ...identity, artifacts: [{ file: name, bytes: archive.length, sha256: artifactHash }],
			consumers: [{ platform: 'linux-x64-glibc', archives: [artifactHash] }] }),
		[name]: archive,
	};
	for (const [file, contents] of Object.entries(members)) writeFileSync(join(candidate, file), contents);
	writeFileSync(join(candidate, 'SHA256SUMS'), Object.entries(members).map(([file, contents]) =>
		`${createHash('sha256').update(contents).digest('hex')}  ${file}\n`).join(''));
	const zip = execFileSync('zip', ['-q', '-', ...Object.keys(members), 'SHA256SUMS'], { cwd: candidate });
	const attemptPath = `actions/runs/${request.run}/attempts/${request.attempt}`;
	const workflow = {
		id: request.run, run_attempt: request.attempt, event: 'workflow_dispatch', status: 'completed', conclusion: 'success',
		path: '.github/workflows/publish-npm.yml', head_branch: 'main', head_sha: commit,
		repository: { full_name: repository }, head_repository: { full_name: repository },
	};
	const step = {
		name: 'Publish the exact certified archive through npm trusted publishing', status: 'completed', conclusion: 'success',
		started_at: '2026-07-14T12:34:50Z', completed_at: '2026-07-14T12:34:56Z',
	};
	const job = (id: number, name: string, conclusion: string, started_at: string, completed_at: string, steps: typeof step[] = []) => ({
		id, name, conclusion, started_at, completed_at, steps, status: 'completed',
		run_id: request.run, run_attempt: request.attempt, head_branch: 'main', head_sha: commit,
	});
	const publisher = job(1, 'publish-npm', 'success', '2026-07-14T12:34:00Z', '2026-07-14T12:35:00Z', [step]);
	const originalJobs = { total_count: 1, jobs: [publisher] };
	const retryWorkflow = { ...workflow, run_attempt: request.attempt + 1 };
	const retryJobs: typeof originalJobs = { total_count: 0, jobs: [] };
	const retryAttachment = () => {
		const archiveStep = (conclusion: string, startTime: string, endTime: string) => ({
			name: 'Archive the exact public npm tarball on the TypeScript release', status: 'completed', conclusion,
			started_at: startTime, completed_at: endTime,
		});
		workflow.conclusion = 'failure';
		const originalAttachment = job(2, 'attach-npm-assets', 'failure', '2026-07-14T12:35:04Z', '2026-07-14T12:40:00Z',
			[archiveStep('failure', '2026-07-14T12:35:20Z', '2026-07-14T12:39:58Z')]);
		const preparation = job(3, 'packaged-preview-proof / prepare-workers', 'skipped', '2026-07-14T12:30:00Z', '2026-07-14T12:30:00Z');
		originalJobs.jobs.push(originalAttachment, preparation);
		originalJobs.total_count = originalJobs.jobs.length;
		const carry = (original: typeof publisher) => ({ ...structuredClone(original), id: original.id + 100, run_attempt: retryWorkflow.run_attempt });
		const inheritedPublisher = carry(publisher);
		const skippedAgain = { ...carry(preparation), started_at: '2026-07-14T12:41:00Z', completed_at: '2026-07-14T12:41:00Z' };
		const attachment = { ...carry(originalAttachment), conclusion: 'success', started_at: '2026-07-14T12:41:01Z', completed_at: '2026-07-14T12:42:00Z',
			steps: [archiveStep('success', '2026-07-14T12:41:10Z', '2026-07-14T12:41:50Z')] };
		retryJobs.jobs = [attachment, inheritedPublisher, skippedAgain];
		retryJobs.total_count = retryJobs.jobs.length;
		return { workflow: retryWorkflow, publisher: inheritedPublisher, originalAttachment, attachment, preparation, skippedAgain, retryJobs };
	};
	const artifact = {
		id: 44, name: `registry-candidate-${request.run}-${request.attempt}`, expired: false,
		digest: `sha256:${createHash('sha256').update(zip).digest('hex')}`,
		workflow_run: { id: request.run, head_branch: 'main', head_sha: commit },
	};
	const read = (path: string) => {
		switch (path) {
			case attemptPath: return Buffer.from(JSON.stringify(workflow));
			case `${attemptPath}/jobs?per_page=100`: return Buffer.from(JSON.stringify(originalJobs));
			case `actions/runs/${request.run}`: return Buffer.from(JSON.stringify(retryWorkflow));
			case `actions/runs/${request.run}/attempts/${retryWorkflow.run_attempt}/jobs?per_page=100`:
				return Buffer.from(JSON.stringify(retryJobs));
			case `actions/runs/${request.run}/artifacts?per_page=100`:
				return Buffer.from(JSON.stringify({ artifacts: [artifact] }));
			case `actions/artifacts/${artifact.id}/zip`: return zip;
			default: throw new Error(`Unexpected GitHub request for ${path}`);
		}
	};

	const metadata = { name: 'yampdf', version, dist: { tarball, integrity } };
	const tags: Record<string, string> = { prealpha: version, latest: version };
	const publicArchive = { contents: archive, status: 200, canonicalNotFound: false };
	const fetchRegistry = async (url: string, options: RequestInit) => {
		expect(options).toMatchObject({ method: 'GET', cache: 'no-store', redirect: 'error' });
		if (url === `${registry}/yampdf/${version}`) return Response.json(metadata);
		if (url === `${registry}/-/package/yampdf/dist-tags`) return Response.json(tags);
		if (url === tarball && publicArchive.canonicalNotFound) return new Response(null, { status: 404 });
		if (url === tarball || url.startsWith(`${tarball}?yampdf-verification=`)) {
			return new Response(typeof publicArchive.contents === 'string' ? publicArchive.contents : new Uint8Array(publicArchive.contents), { status: publicArchive.status });
		}
		throw new Error(`Unexpected registry request for ${url}`);
	};
	const record = (input = request, consumerProof?: unknown) => recordNpmPublication(input, { root, read, fetchRegistry, consumerProof });
	return { record, ledger, save, state, statePath, root, metadata, tags, publicArchive, workflow, step, artifact, git, retryAttachment, worker };
}

async function rejectsWithoutWriting(setup: ReturnType<typeof fixture>, message: string) {
	const before = setup.state();
	await expect(setup.record()).rejects.toThrow(message);
	expect(setup.state()).toBe(before);
}

test('records only the exact public SDK and preserves prior release evidence on retry', async () => {
	const setup = fixture();
	setup.publicArchive.canonicalNotFound = true;
	setup.tags.stable = '1.0.0';
	setup.tags.latest = '1.0.0';
	expect(await setup.record()).toBe(true);
	const before = setup.state();
	const ledger = JSON.parse(before);
	expect(ledger).toMatchObject({
		...setup.ledger, published: { python: '0.7.0', ts: version },
		components: { ...setup.ledger.components, ts: { ...setup.ledger.components.ts, publishedVersion: version } },
		publicationReceipts: {
			...setup.ledger.publicationReceipts,
			ts: { version, integrity, tarball, file: name, sha256: artifactHash, channel: 'prealpha', channelVersion: version,
				latest: '1.0.0', workflow: { run: request.run, attempt: request.attempt, artifactId: setup.artifact.id } },
		},
	});
	const inode = statSync(setup.statePath).ino;
	expect(await setup.record()).toBe(false);
	expect(setup.state()).toBe(before);
	expect(statSync(setup.statePath).ino).toBe(inode);
});

const originalPublication = { ...request, attempt: 1 };

test('records the original publication after an attachment-only retry with reflected GitHub job IDs', async () => {
	const setup = fixture(originalPublication);
	setup.retryAttachment();
	expect(await setup.record()).toBe(true);
	const before = setup.state();
	const inode = statSync(setup.statePath).ino;
	const recorded = JSON.parse(before).publicationReceipts.ts;
	expect(recorded).toMatchObject({ publishedAt: setup.step.completed_at, integrity, sha256: artifactHash,
		workflow: { run: request.run, attempt: 1, attachmentAttempt: 2, artifactId: setup.artifact.id, artifactDigest: setup.artifact.digest } });
	expect(await setup.record()).toBe(false);
	expect(setup.state()).toBe(before);
	expect(statSync(setup.statePath).ino).toBe(inode);
});

test.each(['id', 'run_attempt', 'head_sha', 'head_branch', 'path', 'repository', 'head_repository', 'event', 'conclusion'] as const)(
	'refuses a later attempt with mismatched %s', async (field) => {
		const setup = fixture(originalPublication);
		const retry = setup.retryAttachment();
		Object.assign(retry.workflow, { [field]: 'mismatch' });
		await rejectsWithoutWriting(setup, 'later successful attempt');
	},
);

test('refuses another job failure during the original or recovery attempt', async () => {
	const setup = fixture(originalPublication);
	const retry = setup.retryAttachment();
	retry.preparation.conclusion = 'failure';
	await rejectsWithoutWriting(setup, 'Only failure of the npm release attachment');
	retry.preparation.conclusion = 'skipped';
	retry.skippedAgain.conclusion = 'failure';
	await rejectsWithoutWriting(setup, 'only retry the release attachment');
});

test('refuses incomplete or missing completed attachment evidence', async () => {
	const setup = fixture(originalPublication);
	const retry = setup.retryAttachment();
	const attachmentStep = retry.attachment.steps[0]!;
	retry.retryJobs.total_count++;
	await rejectsWithoutWriting(setup, 'complete job evidence');
	retry.retryJobs.total_count--;
	attachmentStep.conclusion = 'skipped';
	await rejectsWithoutWriting(setup, 'must have archived the exact public npm tarball');
	attachmentStep.conclusion = 'success';
	retry.attachment.steps = [];
	await rejectsWithoutWriting(setup, 'must have archived the exact public npm tarball');
});

test('refuses a second publisher execution even when the retry itself succeeds', async () => {
	const setup = fixture(originalPublication);
	const retry = setup.retryAttachment();
	const inheritedStart = retry.publisher.started_at;
	retry.publisher.started_at = '2026-07-14T12:34:01Z';
	await rejectsWithoutWriting(setup, 'must not repeat the successful npm publication');
	retry.publisher.started_at = inheritedStart;
	retry.publisher.steps[0]!.completed_at = '2026-07-14T12:34:57Z';
	await rejectsWithoutWriting(setup, 'must not repeat the successful npm publication');
});

test('recovery still requires the original candidate and exact public npm data', async () => {
	const setup = fixture(originalPublication);
	setup.retryAttachment();
	const originalArtifact = setup.artifact.name;
	setup.artifact.name = `registry-candidate-${request.run}-2`;
	await rejectsWithoutWriting(setup, 'exact npm workflow attempt');
	setup.artifact.name = originalArtifact;
	setup.metadata.dist.integrity = 'unexpected';
	await rejectsWithoutWriting(setup, 'Public npm metadata differs');
	setup.metadata.dist.integrity = integrity;
	setup.tags.latest = '0.1.2';
	await rejectsWithoutWriting(setup, 'latest tag');
});

test('records a delayed older receipt without regressing the current pointer', async () => {
	const setup = fixture();
	setup.ledger.published.ts = '0.1.4';
	setup.ledger.components.ts.publishedVersion = '0.1.4';
	setup.ledger.publicationReceipts.ts = { version: '0.1.4', commit: 'a'.repeat(40), sha256: 'c'.repeat(64), channel: 'prealpha', channelVersion: '0.1.4', latest: '0.1.4' };
	setup.tags.prealpha = '0.1.4';
	setup.tags.latest = '0.1.4';
	setup.save();
	const before = setup.state();
	expect(await setup.record()).toBe(true);
	const ledger = JSON.parse(setup.state());
	expect(ledger.published.ts).toBe('0.1.4');
	expect(ledger.components.ts.publishedVersion).toBe('0.1.4');
	expect(ledger.publicationReceipts.ts.version).toBe('0.1.4');
	expect(ledger.publicationReceipts.ts.versions[version]).toMatchObject({ version, sha256: artifactHash });
	expect(setup.state()).not.toBe(before);
});

test('updates the certified pre-alpha default while preserving the previous alpha receipt', async () => {
	const setup = fixture(request, 'pre-alpha');
	const alphaVersion = '0.14.0-alpha.1';
	const previous = { version: alphaVersion, commit: 'a'.repeat(40), sha256: 'c'.repeat(64), channel: 'alpha' };
	setup.ledger.published.ts = alphaVersion;
	setup.ledger.components.ts.publishedVersion = alphaVersion;
	setup.ledger.publicationReceipts.ts = { ...previous, versions: { [alphaVersion]: previous } };
	setup.save();
	setup.tags.alpha = alphaVersion;
	setup.tags.latest = alphaVersion;
	await rejectsWithoutWriting(setup, 'latest tag');
	setup.tags.latest = version;
	expect(await setup.record()).toBe(true);
	const recorded = JSON.parse(setup.state());
	expect(recorded.published.ts).toBe(version);
	expect(recorded.publicationReceipts.ts).toMatchObject({
		version, latest: version, versions: { [alphaVersion]: previous, [version]: { version } },
	});
	expect(await setup.record()).toBe(false);
});

test('revalidates an exact historical alpha receipt without selecting it as the default', async () => {
	const alpha = '0.1.3-alpha.1';
	const previous = { version, commit: 'a'.repeat(40), sha256: 'c'.repeat(64), channel: 'prealpha' };
	const setup = fixture({ ...request, projectTag: 'v0.2.0-alpha.1', tsTag: `ts/v${alpha}` }, 'pre-alpha');
	setup.tags.alpha = alpha;
	setup.tags.prealpha = version;
	setup.tags.latest = version;
	setup.ledger.published.ts = version;
	setup.ledger.components.ts.publishedVersion = version;
	setup.ledger.publicationReceipts.ts = previous;
	setup.save();

	expect(await setup.record()).toBe(true);
	const recorded = JSON.parse(setup.state());
	expect(recorded.published.ts).toBe(version);
	expect(recorded.publicationReceipts.ts).toMatchObject({
		...previous, versions: { [alpha]: { version: alpha, channel: 'alpha', latest: version } },
	});
	expect(await setup.record()).toBe(false);
});

test('uses lifecycle priority over numeric version and advances cross-channel observations', async () => {
	const setup = fixture();
	setup.ledger.publicationReceipts.ts = {
		version: '1.0.0', commit: 'a'.repeat(40), sha256: 'c'.repeat(64), channel: 'stable',
		channelVersion: '1.0.0', latest: '1.0.0', channelObservation: { channel: 'stable', version: '1.0.0', latest: '1.0.0', observedAt: 'old' },
		versions: {
			'1.0.0': { version: '1.0.0', commit: 'a'.repeat(40), sha256: 'c'.repeat(64), channel: 'stable' },
			'9.0.0-beta.1': { version: '9.0.0-beta.1', commit: 'b'.repeat(40), sha256: 'd'.repeat(64), channel: 'beta' },
		},
	};
	setup.save();
	await setup.record();
	const ledger = JSON.parse(setup.state());
	expect(ledger.publicationReceipts.ts.version).toBe('1.0.0');
	expect(ledger.publicationReceipts.ts.channelObservation.channel).toBe('prealpha');
});

test.each(['name', 'version', 'integrity', 'tarball'] as const)('rejects mismatched npm %s', async (field) => {
	const setup = fixture();
	const target = field === 'name' || field === 'version' ? setup.metadata : setup.metadata.dist;
	Object.assign(target, { [field]: 'mismatch' });
	await rejectsWithoutWriting(setup, 'Public npm metadata differs');
});

test.each(['corrupt', 'truncated', 'unavailable'] as const)('preserves established evidence when the public archive is %s', async (failure) => {
	const setup = fixture();
	await setup.record();
	if (failure === 'unavailable') {
		setup.publicArchive.canonicalNotFound = true;
		setup.publicArchive.status = 404;
	} else {
		setup.publicArchive.contents = failure === 'corrupt' ? 'x'.repeat(archive.length) : archive.slice(0, -1);
	}
	await rejectsWithoutWriting(setup, failure === 'unavailable' ? 'HTTP 404' : 'Public npm tarball');
});

test('rejects a stale lifecycle or default tag independently', async () => {
	const setup = fixture();
	setup.tags.prealpha = '0.1.2';
	await rejectsWithoutWriting(setup, 'prealpha tag');
	setup.tags.prealpha = version;
	setup.tags.latest = '0.1.2';
	await rejectsWithoutWriting(setup, 'latest tag');
});

test('rejects a successful workflow from a different commit and a skipped publication step', async () => {
	const setup = fixture();
	const original = setup.workflow.head_sha;
	setup.workflow.head_sha = 'b'.repeat(40);
	await rejectsWithoutWriting(setup, 'tagged main commit');
	setup.workflow.head_sha = original;
	setup.step.conclusion = 'skipped';
	await rejectsWithoutWriting(setup, 'successfully published');
});

test('rejects an artifact from a different attempt and mismatched ZIP digest', async () => {
	const setup = fixture();
	const original = setup.artifact.name;
	setup.artifact.name = `registry-candidate-${request.run}-1`;
	await rejectsWithoutWriting(setup, 'exact npm workflow attempt');
	setup.artifact.name = original;
	setup.artifact.digest = `sha256:${'0'.repeat(64)}`;
	await rejectsWithoutWriting(setup, 'ZIP digest mismatch');
});

test('requires an annotated tag at the certified main commit', async () => {
	const setup = fixture();
	setup.git('tag', '-f', request.tsTag);
	await rejectsWithoutWriting(setup, 'Expected annotated tag');
});

test('refuses a concurrent ledger update and can retry when the lock is released', async () => {
	const setup = fixture();
	const directory = join(setup.root, '.cache', 'yampdf', 'locks');
	mkdirSync(directory, { recursive: true });
	const lock = join(directory, 'record-npm.lock');
	const owner = `${process.pid}\n`;
	writeFileSync(lock, owner, { flag: 'wx' });
	await rejectsWithoutWriting(setup, 'The npm ledger lock is held');
	expect(readFileSync(lock, 'utf8')).toBe(owner);
	rmSync(lock);
	expect(await setup.record()).toBe(true);
	expect(() => readFileSync(lock)).toThrow('ENOENT');
});


test.skipIf(process.platform !== 'linux')('successful ordinary npm recording compacts a finalized historical candidate only', async () => {
 const setup = fixture();
 const oldCommit = 'a'.repeat(40);
 const candidate = join(markRepositoryCache(setup.root, 'registry-candidates', oldCommit, false), 'php');
 mkdirSync(candidate);
 const archive = 'synthetic previously verified Composer archive';
 const sha256 = createHash('sha256').update(archive).digest('hex');
 const path = join(candidate, 'package.zip');
 writeFileSync(path, archive);
 writeFileSync(join(candidate, 'receipt.json'), JSON.stringify({ schemaVersion: 1, component: 'php', version: '0.1.0', commit: oldCommit, artifacts: [{ file: 'package.zip', bytes: archive.length, sha256 }], consumers: [{ platform: 'linux', archives: [sha256] }] }));
 setup.ledger.publicationHistory = { php: { '0.1.0': { registry: 'packagist', kind: 'verified-composer-p2-publication', version: '0.1.0', commit: oldCommit, bodySha256: 'b'.repeat(64), publicDefaultConsumer: { sha256: 'c'.repeat(64) } } } };
 setup.save();
 expect(await setup.record()).toBe(true);
 expect(existsSync(path)).toBe(false);
 expect(existsSync(join(candidate, 'compacted-receipt.json'))).toBe(true);
 expect(JSON.parse(setup.state()).publicationHistory.php).toEqual(setup.ledger.publicationHistory.php);
});

test('enriches the exact published npm receipt only with a valid ordinary offline-warm consumer proof', async () => {
	const setup = fixture(request, 'production', true);
	const worker = setup.worker;
	const asset = worker.assets.find((entry: { target: string }) => entry.target === 'linux-x64-glibc');
	const pin = JSON.parse(readFileSync(join(setup.root, 'product/yampdf/core/toolchain/chrome-headless-shell.json'), 'utf8'));
	const render = {
		version: { bindingVersion: version, coreVersion: worker.coreVersion }, qpdf: 'passed',
		noWorkerProcessRemained: true, pages: 1, bytes: 42, size: 'A5', sha256: artifactHash,
		text: 'YamPdf public npm installed default render', milliseconds: 2,
	};
	const now = new Date().toISOString();
	const proof = {
		schemaVersion: 1, protocol: 'public-installed-default-render-v1', kind: 'npm', result: 'passed',
		expectedVersion: version, expectedCommit: worker.revision, platform: 'linux-x64-glibc',
		producerSourceSha256: createHash('sha256').update(readFileSync(join(setup.root, 'tools/scripts/package/public-consumer-proof.script.ts'))).digest('hex'),
		startedAt: now, finishedAt: now, exactConstraint: false,
		importInert: true, scratchRemoved: true, network: { cold: 'bridge', warm: 'none' },
		registry: { runtime: 'v22.24.0', installed: version, tags: { latest: version },
			integrity: setup.metadata.dist.integrity, topLevelPackages: ['yampdf'] },
		worker: { ...asset, releaseTag: worker.releaseTag, revision: worker.revision, coreVersion: worker.coreVersion },
		engine: { version: pin.version, archiveSha256: pin.targets['linux-x64-glibc'].sha256,
			binarySha256: artifactHash, recordSha256: artifactHash },
		cold: render, warm: render,
	};
	expect(await setup.record()).toBe(true);
	const before = setup.state();
	for (const invalid of [
		{ ...proof, network: { cold: 'bridge', warm: 'bridge' } },
		{ ...proof, expectedCommit: 'f'.repeat(40) },
		{ ...proof, producerSourceSha256: 'f'.repeat(64) },
		{ ...proof, registry: { ...proof.registry, integrity: 'sha512-YQ==' } },
		{ ...proof, worker: { ...proof.worker, sha256: 'f'.repeat(64) } },
	]) {
		await expect(setup.record(request, invalid)).rejects.toThrow('Public consumer proof rejected');
		expect(setup.state()).toBe(before);
	}
	expect(await setup.record(request, proof)).toBe(true);
	const ledger = JSON.parse(setup.state());
	const previous = JSON.parse(before);
	const current = ledger.publicationReceipts.ts;
	const history = current.versions[version];
	const expected = {
		sha256: createHash('sha256').update(JSON.stringify(proof)).digest('hex'),
		version, commit: worker.revision, protocol: proof.protocol,
	};
	expect(current.publicDefaultConsumer).toEqual(expected);
	expect(history.publicDefaultConsumer).toEqual(expected);
	expect(ledger.publicationReceipts.python).toEqual(previous.publicationReceipts.python);
	const after = setup.state();
	expect(await setup.record()).toBe(false);
	expect(await setup.record(request, { ...proof, warm: { ...render, milliseconds: 3 } })).toBe(false);
	expect(setup.state()).toBe(after);
});

test.each(['alpha', 'beta'])('records the numeric SDK with its exact tagged %s channel', async (stage) => {
	const setup = fixture(request, stage);
	delete setup.tags.prealpha;
	setup.tags[stage] = version;
	expect(await setup.record()).toBe(true);
	expect(JSON.parse(setup.state()).publicationReceipts.ts).toMatchObject({ version, channel: stage, latest: version });
	expect(await setup.record()).toBe(false);
});
