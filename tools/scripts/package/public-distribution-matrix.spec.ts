import { afterEach, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { git } from '../release/engine/git.helper.ts';
import { planPublicDistribution } from './public-distribution-matrix.script.ts';

const roots = new Set<string>();
afterEach(() => {
	for (const root of roots) rmSync(root, { recursive: true, force: true });
	roots.clear();
});

function fixture(annotated = true) {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-distribution-plan-'));
	roots.add(root);
	const run = (...args: string[]) => git(args, root).trim();
	const put = (path: string, value: string | object) => {
		const target = join(root, path);
		mkdirSync(dirname(target), { recursive: true });
		writeFileSync(target, typeof value === 'string' ? value : JSON.stringify(value));
	};
	const tag = (name: string) => annotated ? run('tag', '-a', name, '-m', name) : run('tag', name);
	const commit = (message: string) => { run('add', '.'); run('commit', '-m', message); return run('rev-parse', 'HEAD'); };
	run('init', '-b', 'develop');
	run('config', 'user.name', 'YamPdf test');
	run('config', 'user.email', 'test@example.invalid');
	const definitions = {
		core: { title: 'Rust', manifest: 'core/Cargo.toml', registry: 'crates.io', tagPrefix: 'core/v', publishable: true },
		ts: { title: 'JS', manifest: 'ts/package.json', registry: 'npm', tagPrefix: 'ts/v', publishable: true },
		java: { title: 'Java', manifest: 'java/pom.xml', registry: 'maven-central', tagPrefix: 'java/v', publishable: true },
		preview: { title: 'Preview', manifest: null, registry: null, tagPrefix: 'preview/v', publishable: false },
	};
	const versions = { core: '0.2.0', ts: '0.7.0', java: '0.1.0' };
	put('package.json', { version: '0.11.0' });
	put('releases/components.json', { components: definitions });
	put('releases/distribution.json', { candidateFormats: { core: { format: 'crate' }, ts: { format: 'npm-tarball' }, java: { format: 'maven' } }, publishers: {} });
	put('releases/compatibility.json', { abiVersion: 0, components: Object.fromEntries(Object.entries(versions).map(([id, version]) => [id, { version }])) });
	put('docs/planning/support-matrix.json', { bindings: [{ id: 'c', registry: 'native-archive' }, { id: 'cpp', registry: 'native-archive' }] });
	put('core/Cargo.toml', '[package]\nname = "yampdf"\n');
	put('ts/package.json', { name: 'yampdf', repository: 'https://github.com/CartagoGit/yampdf.git' });
	put('java/pom.xml', '<project><groupId>io.yampdf</groupId><artifactId>yampdf-java</artifactId></project>');
	const componentCommit = commit('Certified component versions');
	for (const [id, version] of Object.entries(versions)) tag(`${id}/v${version}`);
	tag('v0.11.0');
	put('package.json', { version: '0.12.0' });
	const projectCommit = commit('Next project carries existing package versions');
	tag('v0.12.0');
	run('update-ref', 'refs/remotes/origin/main', projectCommit);
	const publication = { registry: 'npm', package: 'yampdf', version: '0.7.0', sha256: 'a'.repeat(64),
		componentTag: 'ts/v0.7.0', projectTag: 'v0.11.0', commit: componentCommit };
	const state = { lastRelease: { tag: 'v0.12.0', revision: projectCommit, versions }, versions,
		components: Object.fromEntries(Object.entries(versions).map(([id, version]) => [id,
			{ releasedVersion: version, releasedCommit: componentCommit, ...(id === 'ts' ? { publishedVersion: publication.version } : {}) }])),
		published: { ts: publication.version }, publicationReceipts: { ts: publication } };
	put('releases/state.json', state);
	commit('Record public distribution receipts');
	return { root, run, put, commit, state, projectCommit, componentCommit };
}

test('pins the carried source and version to tags, with publication separate from certification', () => {
	const f = fixture();
	f.put('ts/package.json', { name: 'different-in-next-draft', repository: 'https://github.com/CartagoGit/yampdf.git' });
	f.put('releases/compatibility.json', { abiVersion: 10, components: { ts: { version: '99.0.0' } } });
	f.put('releases/state.json', {...f.state,lastRelease:{...f.state.lastRelease,tag:'v99.0.0'}});
	const plan = planPublicDistribution('v0.12.0', f.root);
	expect(plan.complete).toBe(false);
	expect(plan.release).toEqual({ tag: 'v0.12.0', commit: f.projectCommit, version: '0.12.0', abiVersion: 0 });
	expect(plan.lanes.map(lane => lane.id)).toEqual(['core', 'ts', 'java', 'c', 'cpp']);
	expect(plan.lanes.find(lane => lane.id === 'ts')).toMatchObject({ packageName: 'yampdf', version: '0.7.0',
		componentCommit: f.componentCommit, availability: 'verified-publication', consumerCertification: 'pending',
		installation: { command: 'npm install yampdf@0.7.0', url: 'https://www.npmjs.com/package/yampdf/v/0.7.0' } });
	expect(plan.lanes.find(lane => lane.id === 'java')).toMatchObject({ availability: 'pending-publication', installation: null });
	for (const id of ['c', 'cpp']) {
		expect(plan.lanes.find(lane => lane.id === id)).toMatchObject({ availability: 'pending-native-distribution', componentTag: 'core/v0.2.0', installation: null });
	}
});

test('wrong public receipt version, commit or archive integrity never admits publication', () => {
	const f = fixture();
	const exact = { ...f.state.publicationReceipts.ts };
	for (const change of [{ version: '0.6.0' }, { commit: f.projectCommit }, { sha256: 'invalid' }]) {
		f.state.publicationReceipts.ts = { ...exact, ...change };
		f.put('releases/state.json', f.state);
		f.commit('Exercise incorrect recorded public receipt');
		expect(planPublicDistribution('v0.12.0', f.root).lanes.find(lane => lane.id === 'ts')).toMatchObject({
			availability: 'pending-publication', installation: null, recordedReceiptSha256: null, consumerCertification: 'pending',
		});
	}
});

test('rejects lightweight or wrong project tags and wrong component source', () => {
	const lightweight = fixture(false);
	expect(() => planPublicDistribution('v0.12.0', lightweight.root)).toThrow('annotated release tag');
	const f = fixture();
	expect(() => planPublicDistribution('v0.11.0', f.root)).toThrow('latest recorded project release');
	f.run('tag', '-f', '-a', 'ts/v0.7.0', '-m', 'wrong source', f.projectCommit);
	expect(() => planPublicDistribution('v0.12.0', f.root)).toThrow('Recorded component commit differs');
});
