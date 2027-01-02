import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { nativePlatformTargets } from '../../../../../libs/native/platform-package.service.ts';
import { workerAssetFilename, type WorkerAssetManifest } from '../../../../../libs/native/worker-assets.service.ts';
import { adoptPhpWorker, planPhpWorkerAdoption } from '../adopt-php-worker.script.ts';
import { git, ROOT } from '../git.helper.ts';
import { phpManifestPath } from '../php-worker-adoption.service.ts';
import { adoptWorker } from '../adopt-worker.script.ts';
import { loadRegistry } from '../registry.helper.ts';

const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const json = (value: unknown) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
function fixtureManifest(tag: string, revision: string, coreVersion: string): WorkerAssetManifest {
	return {
		schemaVersion: 1, releaseTag: tag, revision, coreVersion,
		assets: nativePlatformTargets().map(({ id }) => {
			const data = Buffer.from(id);
			return { target: id, filename: workerAssetFilename(id), bytes: data.length, sha256: hash(data) };
		}),
	};
}
function releaseFixture(manifest: WorkerAssetManifest) {
	const manifestBytes = json(manifest);
	const builds = json(manifest.assets.map(worker => ({ ...worker, revision: manifest.revision, coreVersion: manifest.coreVersion, inspectionPages: 1 })));
	const notices = Buffer.from('fixture notices');
	const assets = [
		...manifest.assets.map(asset => ({ name: asset.filename, size: asset.bytes, digest: `sha256:${asset.sha256}` })),
		...[
			{ name: 'worker-assets.json', data: manifestBytes },
			{ name: 'worker-builds.json', data: builds },
			{ name: 'worker-notices.tar.gz', data: notices },
		].map(({ name, data }) => ({ name, size: data.length, digest: `sha256:${hash(data)}` })),
	];
	const checksums = Buffer.from(assets.map(asset => `${asset.digest.slice(7)}  ${asset.name}`).join('\n') + '\n');
	assets.push({ name: 'SHA256SUMS', size: checksums.length, digest: `sha256:${hash(checksums)}` });
	return { release: { tag_name: manifest.releaseTag, draft: false, assets }, files: { manifest: manifestBytes, builds, checksums, notices } };
}
function fixture() {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-adopt-php-worker-'));
	const put = (path: string, value: string | Buffer) => {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), value);
	};
	const run = (...args: string[]) => git(args, root).trim();
	const commit = (tag: string, version: string) => {
		put('package.json', json({ version: tag.slice(1) }));
		put('product/yampdf/core/Cargo.toml', `[package]\nversion = "${version}"\n`);
		run('add', '.');
		run('commit', '-qm', tag);
		const revision = run('rev-parse', 'HEAD');
		run('tag', '-a', tag, '-m', 'fixture release');
		run('update-ref', 'refs/remotes/origin/main', revision);
		return fixtureManifest(tag, revision, version);
	};
	try {
		run('init', '-q', '-b', 'wip/adoption-fixture');
		run('config', 'user.name', 'YamPdf fixture');
		run('config', 'user.email', 'fixture@example.invalid');
		put('releases/components.json', readFileSync(join(ROOT, 'releases/components.json')));
		const first = commit('v0.1.0', '0.1.0');
		const path = phpManifestPath(root);
		put(path, json(first));
		const second = commit('v0.2.0', '0.2.0');
		const third = commit('v0.3.0', '0.2.0');
		return { root, path: join(root, path), first, second, third, run, cleanup: () => rmSync(root, { recursive: true, force: true }) };
	} catch (error) {
		rmSync(root, { recursive: true, force: true });
		throw error;
	}
}

test('adopts exact newer core once and skips later project-only release', () => {
	const f = fixture();
	const previousAgent = process.env.DELENDAI_AGENT_ID;
	try {
		const { release, files } = releaseFixture(f.second);
		const before = readFileSync(f.path);
		const dry = adoptPhpWorker(f.second.releaseTag, release, files, false, f.root);
		expect(dry).not.toHaveProperty('component');
		expect(dry).toMatchObject({ status: 'adopt', applied: false, target: { coreVersion: '0.2.0' } });
		expect(readFileSync(f.path).equals(before)).toBeTrue();
		process.env.DELENDAI_AGENT_ID = 'fixture';
		expect(adoptPhpWorker(f.second.releaseTag, release, files, true, f.root).applied).toBeTrue();
		expect(readFileSync(f.path).equals(files.manifest)).toBeTrue();
		const subsequent = releaseFixture(f.third);
		expect(adoptPhpWorker(f.third.releaseTag, subsequent.release, subsequent.files, true, f.root)).toMatchObject({ status: 'unchanged', applied: false });
		expect(readFileSync(f.path).equals(files.manifest)).toBeTrue();
		const old = releaseFixture(f.first);
		expect(() => planPhpWorkerAdoption(f.first.releaseTag, old.release, old.files, f.root)).toThrow('downgrade');
	} finally {
		if (previousAgent === undefined) delete process.env.DELENDAI_AGENT_ID;
		else process.env.DELENDAI_AGENT_ID = previousAgent;
		f.cleanup();
	}
});

test('refuses mismatched published asset checksums, receipts and tag without modifying PHP pin', () => {
	const f = fixture();
	try {
		const before = readFileSync(f.path);
		const changedAsset = releaseFixture(f.second);
		changedAsset.release.assets[0]!.digest = `sha256:${'0'.repeat(64)}`;
		expect(() => adoptPhpWorker(f.second.releaseTag, changedAsset.release, changedAsset.files, true, f.root)).toThrow('certified manifest');
		const badTag = releaseFixture({ ...f.second, releaseTag: f.third.releaseTag });
		expect(() => planPhpWorkerAdoption(f.third.releaseTag, badTag.release, badTag.files, f.root)).toThrow('revision does not match');
		const incomplete = releaseFixture(f.second);
		incomplete.files.checksums = Buffer.from(incomplete.files.checksums.toString('utf8').split('\n').slice(1).join('\n'));
		const checksumAsset = incomplete.release.assets.find(asset => asset.name === 'SHA256SUMS')!;
		checksumAsset.size = incomplete.files.checksums.length;
		checksumAsset.digest = `sha256:${hash(incomplete.files.checksums)}`;
		expect(() => planPhpWorkerAdoption(f.second.releaseTag, incomplete.release, incomplete.files, f.root)).toThrow('inventory is incomplete');
		const badReceipts = releaseFixture(f.second);
		badReceipts.files.builds = json([]);
		const receiptsAsset = badReceipts.release.assets.find(asset => asset.name === 'worker-builds.json')!;
		receiptsAsset.size = badReceipts.files.builds.length;
		receiptsAsset.digest = `sha256:${hash(badReceipts.files.builds)}`;
		expect(() => planPhpWorkerAdoption(f.second.releaseTag, badReceipts.release, badReceipts.files, f.root)).toThrow('does not cover');
		expect(readFileSync(f.path).equals(before)).toBeTrue();
	} finally { f.cleanup(); }
});

test('plans the registry pins once and updates only the selected SDK', () => {
	const f = fixture();
	const previousAgent = process.env.DELENDAI_AGENT_ID;
	try {
		const filesById = new Map([['php', f.path]]);
		for (const [id, definition] of Object.entries(loadRegistry(f.root).components)) {
			if (!definition.workerManifest) continue;
			const file = join(f.root, definition.workerManifest);
			mkdirSync(dirname(file), { recursive: true });
			writeFileSync(file, json(f.first));
			filesById.set(id, file);
		}
		f.run('add', '.');
		f.run('commit', '-qm', 'pinned SDK fixtures');
		const { release, files } = releaseFixture(f.second);
		expect(() => adoptWorker('php', f.second.releaseTag, { ...release, draft: true }, files, true, f.root)).toThrow('exact published');
		expect(() => adoptWorker('php', f.second.releaseTag, { ...release, tag_name: f.first.releaseTag }, files, true, f.root)).toThrow('exact published');
		const tampered = { ...files, notices: Buffer.alloc(files.notices.length) };
		expect(() => adoptWorker('php', f.second.releaseTag, release, tampered, true, f.root)).toThrow('worker-notices');
		const plan = adoptWorker('all', f.second.releaseTag, release, files, false, f.root);
		expect(plan.map(item => item.component)).toEqual([...filesById.keys()]);
		expect(plan.every(item => item.status === 'adopt' && !item.applied)).toBeTrue();
		expect(f.run('status', '--porcelain')).toBe('');
		expect(() => adoptWorker('all', f.second.releaseTag, release, files, true, f.root)).toThrow('one');
		expect(() => adoptWorker('core', f.second.releaseTag, release, files, true, f.root)).toThrow('managed');
		process.env.DELENDAI_AGENT_ID = 'fixture';
		for (const [id, file] of filesById) {
			const dirty = json({ ...f.first, assets: f.first.assets.map(asset => ({ ...asset, bytes: asset.bytes + 1 })) });
			writeFileSync(file, dirty);
			expect(() => adoptWorker(id, f.second.releaseTag, release, files, true, f.root)).toThrow('uncommitted');
			expect(readFileSync(file).equals(dirty)).toBeTrue();
			writeFileSync(file, json(f.first));
			expect(adoptWorker(id, f.second.releaseTag, release, files, true, f.root)[0]?.applied).toBeTrue();
			expect(readFileSync(file).equals(files.manifest)).toBeTrue();
			expect(f.run('diff', '--name-only')).toBe(relative(f.root, file));
			f.run('commit', '-qam', 'adopt ' + id);
			expect(adoptWorker(id, f.second.releaseTag, release, files, true, f.root)[0]?.applied).toBeFalse();
		}
		expect(adoptWorker('all', f.second.releaseTag, release, files, false, f.root).every(item => item.status === 'unchanged')).toBeTrue();
	} finally {
		if (previousAgent === undefined) delete process.env.DELENDAI_AGENT_ID;
		else process.env.DELENDAI_AGENT_ID = previousAgent;
		f.cleanup();
	}
});
