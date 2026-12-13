import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { reconcileProposals } from './proposal-reconcile.script.ts';

const id = 'c-01234567';
const code = 'tools/example.ts';
const integrationRef = 'refs/remotes/origin/develop';

function proposalPath(folder: string): string {
	return `docs/delendai/proposals/${folder}/${id}-example.md`;
}

function document(status: string, rows: { id: string; shipped?: string; file?: string; delivered?: boolean }[]): string {
	const slices = rows.map(({ id: slice, delivered, shipped, file }) => [
		`### ${slice} — Fixture`,
		'- **Status**: pending',
		`- **Files**: \`${file ?? code}\``,
		...(delivered ? [`- ledger: ${JSON.stringify({ phase: 'implement', outcome: 'accepted', unit: `wip/implement/example/${id}-${slice}/fixture` })}`] : []),
		...(shipped ? [`- shipped-in: \`${shipped}\``] : []),
	].join('\n'));
	return `---\nid: ${id}\nstatus: ${status}\n---\n\n## slices\n\n${slices.join('\n\n')}\n\n## Ledger\n`;
}

function repository(run: (root: string, git: (...args: string[]) => string, write: (path: string, text: string) => void) => void): void {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-governance-fixture-'));
	const git = (...args: string[]): string => {
		const output = spawnSync('git', args, { cwd: root, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1' } });
		if (output.status !== 0) throw new Error(output.stderr);
		return output.stdout.trim();
	};
	const write = (path: string, text: string) => {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), text);
	};
	try {
		git('init', '-b', 'develop');
		git('config', 'user.name', 'Governance fixture');
		git('config', 'user.email', 'fixture@example.invalid');
		git('config', 'core.hooksPath', '/dev/null');
		git('config', 'commit.gpgsign', 'false');
		run(root, git, write);
	} finally {
		rmSync(root, { force: true, recursive: true });
	}
}

function commit(git: (...args: string[]) => string, message: string): void {
	git('add', '.');
	git('commit', '-m', message);
}

function deliver(git: (...args: string[]) => string, writes: () => void, message = 'Fixture integration'): string {
	git('switch', '-c', 'fixture-work');
	writes();
	commit(git, 'Fixture implementation');
	git('switch', 'develop');
	git('merge', '--no-ff', 'fixture-work', '-m', message);
	return git('rev-parse', 'HEAD');
}

test('reports exactly the merged pending slice and leaves the repository untouched', () => repository((root, git, write) => {
	const path = proposalPath('in-progress');
	write(path, document('in-progress', [{ id: 'S1' }, { id: 'S2' }]));
	commit(git, 'Create proposal');
	const before = git('rev-parse', 'HEAD');
	const shipped = deliver(git, () => {
		write(path, document('in-progress', [{ id: 'S1', delivered: true }, { id: 'S2' }]));
		write(code, 'export const evidence = true;\n');
	});
	git('update-ref', integrationRef, 'HEAD');
	const first = reconcileProposals(root);
	expect(first.advisories).toEqual([{
		proposalId: id, sliceId: 'S1',
		currentStatus: { proposal: 'in-progress', folder: 'in-progress', slice: 'pending' },
		outcome: 'LANDED_SLICE_PENDING',
		evidence: { sha: shipped, firstParent: before, paths: [code], confidence: 'exact' },
		matchingWorkRef: false,
		nextAction: { argv: ['delendai', 'work', 'revalidate', `--proposals=${id}`, '--slice=S1', `--shipped-in=${shipped}`], manual: true },
	}]);

	const workRef = `refs/heads/wip/implement/example/${id}-S1/fixture`;
	git('update-ref', workRef, shipped);
	expect(reconcileProposals(root).advisories[0]).toMatchObject({
		matchingWorkRef: true,
		nextAction: { argv: ['delendai', '--json', 'proposals', 'diagnose', id] },
	});
	git('update-ref', '-d', workRef);

	write(path, document('in-progress', [{ id: 'S1', delivered: true, shipped: shipped.slice(0, 12) }, { id: 'S2' }]));
	commit(git, 'Record shipped slice');
	git('update-ref', integrationRef, 'HEAD');
	const canonical = readFileSync(join(root, path), 'utf8');
	write(path, document('ready', [{ id: 'S1' }])); // A dirty checkout must not override origin/develop.
	const refs = git('show-ref');
	const report = reconcileProposals(root);
	expect(report.advisories).toHaveLength(1);
	expect(report.advisories[0]).toMatchObject({
		evidence: { sha: shipped },
		nextAction: { argv: ['delendai', '--json', 'proposals', 'diagnose', id] },
	});
	expect(git('show-ref')).toBe(refs);
	expect(git('show', `HEAD:${path}`)).toBe(canonical.trim());
	expect(readFileSync(join(root, path), 'utf8')).toBe(document('ready', [{ id: 'S1' }]));
}));

test('ignores a message-only claim, an unrelated stamp, and an unlanded work ref', () => repository((root, git, write) => {
	const path = proposalPath('ready');
	write(path, document('ready', [{ id: 'S1' }]));
	commit(git, 'Create proposal');
	const unrelated = deliver(git, () => write(code, '// shared code landed\n'),
		`merge: land refs/heads/wip/implement/example/${id}-S1/fixture on develop`);
	git('update-ref', integrationRef, 'HEAD');
	expect(reconcileProposals(root).advisories).toEqual([]);

	git('switch', '-c', `wip/implement/example/${id}-S1/fixture`);
	write(path, document('ready', [{ id: 'S1', delivered: true }]));
	write(code, '// still WIP\n');
	commit(git, `Claims to land ${id} S1`);
	const wip = git('rev-parse', 'HEAD');
	git('switch', 'develop');
	for (const shipped of [wip, unrelated]) {
		write(path, document('ready', [{ id: 'S1', delivered: true, shipped }]));
		commit(git, `claims to ship ${id} S1`);
		git('update-ref', integrationRef, 'HEAD');
		expect(reconcileProposals(root).advisories).toEqual([]);
		expect(reconcileProposals(root).issues).toEqual([`PROPOSAL_STAMP_UNVERIFIED:${id}:S1`]);
	}
}));

test('resolves a source stamp to the first integration that preserves its attributed change', () => repository((root, git, write) => {
	const path = proposalPath('in-progress');
	write(path, document('in-progress', [{ id: 'S1' }]));
	commit(git, 'Create proposal');
	const before = git('rev-parse', 'HEAD');
	const merge = deliver(git, () => {
		write(code, '// original implementation\n');
		commit(git, 'Write source change before recording the ledger');
		const stamp = git('rev-parse', 'HEAD').slice(0, 12);
		write(path, document('in-progress', [{ id: 'S1', delivered: true, shipped: stamp }]));
	});
	write(code, '// subsequent independent edits do not change the first integration\n');
	commit(git, 'Edit the same file after delivery');
	git('update-ref', integrationRef, 'HEAD');
	const refs = git('show-ref');
	const status = git('status', '--porcelain');
	const report = reconcileProposals(root);
	expect(report.advisories).toHaveLength(1);
	expect(report.advisories[0]?.evidence).toEqual({ sha: merge, firstParent: before, paths: [code], confidence: 'exact' });
	expect(report.issues).toEqual([]);
	expect(git('show-ref')).toBe(refs);
	expect(git('status', '--porcelain')).toBe(status);
}));

test('does not attribute source changes overwritten before the first merge', () => repository((root, git, write) => {
	const path = proposalPath('in-progress');
	write(path, document('in-progress', [{ id: 'S1' }]));
	commit(git, 'Create proposal');
	deliver(git, () => {
		write(code, '// stamped source version\n');
		commit(git, 'Write source change');
		const stamp = git('rev-parse', 'HEAD');
		write(code, '// different code entered integration\n');
		write(path, document('in-progress', [{ id: 'S1', delivered: true, shipped: stamp }]));
	});
	git('update-ref', integrationRef, 'HEAD');
	const report = reconcileProposals(root);
	expect(report.advisories).toEqual([]);
	expect(report.issues).toEqual([`PROPOSAL_STAMP_UNVERIFIED:${id}:S1`]);
}));

test('does not infer delivery from an accepted ledger added in a later merge', () => repository((root, git, write) => {
	const path = proposalPath('in-progress');
	write(path, document('in-progress', [{ id: 'S1' }]));
	commit(git, 'Create proposal');
	const first = deliver(git, () => write(code, '// initially landed without accepted attribution\n'));
	const stamp = git('rev-parse', `${first}^2`);
	git('branch', '-d', 'fixture-work');
	deliver(git, () => {
		write(code, '// a later independent change\n');
		write(path, document('in-progress', [{ id: 'S1', delivered: true, shipped: stamp }]));
	});
	git('update-ref', integrationRef, 'HEAD');
	const report = reconcileProposals(root);
	expect(report.advisories).toEqual([]);
	expect(report.issues).toEqual([`PROPOSAL_STAMP_UNVERIFIED:${id}:S1`]);
}));

test('accepts a direct linear stamp with matching code and a new implementation ledger', () => repository((root, git, write) => {
	const path = proposalPath('in-progress');
	write(path, document('in-progress', [{ id: 'S1' }]));
	commit(git, 'Create proposal');
	const before = git('rev-parse', 'HEAD');
	write(code, '// linear change\n');
	write(path, document('in-progress', [{ id: 'S1', delivered: true }]));
	commit(git, 'Integrate scoped source and implementation ledger');
	const stamp = git('rev-parse', 'HEAD');
	write(path, document('in-progress', [{ id: 'S1', delivered: true, shipped: stamp }]));
	commit(git, 'Record the integration commit');
	git('update-ref', integrationRef, 'HEAD');
	const report = reconcileProposals(root);
	expect(report.advisories).toHaveLength(1);
	expect(report.advisories[0]?.evidence).toEqual({ sha: stamp, firstParent: before, paths: [code], confidence: 'exact' });
	expect(report.issues).toEqual([]);
}));

test('ignores a shared path that cannot be attributed to either delivered slice', () => repository((root, git, write) => {
	const path = proposalPath('in-progress');
	write(path, document('in-progress', [{ id: 'S1' }, { id: 'S2' }]));
	commit(git, 'Create proposal');
	const shipped = deliver(git, () => {
		write(path, document('in-progress', [{ id: 'S1', delivered: true }, { id: 'S2', delivered: true }]));
		write(code, '// both slices declare the same changed file\n');
	});
	write(path, document('in-progress', [
		{ id: 'S1', delivered: true, shipped }, { id: 'S2', delivered: true, shipped },
	]));
	commit(git, 'Record ambiguous attribution');
	git('update-ref', integrationRef, 'HEAD');
	const report = reconcileProposals(root);
	expect(report.advisories).toEqual([]);
	expect(report.issues).toEqual([`PROPOSAL_STAMP_UNVERIFIED:${id}:S1`, `PROPOSAL_STAMP_UNVERIFIED:${id}:S2`]);
}));

test('keeps release records outside code ancestry', () => repository((root, git, write) => {
	const path = proposalPath('ready');
	write(path, document('ready', [{ id: 'S1', file: 'releases/state.json' }]));
	commit(git, 'Create proposal');
	deliver(git, () => {
		write(path, document('ready', [{ id: 'S1', file: 'releases/state.json', delivered: true }]));
		write('releases/state.json', '{"publication":"metadata only"}\n');
		write('CHANGELOG.md', '# Release notes\n');
	});
	git('update-ref', integrationRef, 'HEAD');
	expect(reconcileProposals(root).advisories).toEqual([]);
}));

test('uses the release fingerprint normalization for version-only manifests', () => repository((root, git, write) => {
	const path = proposalPath('ready');
	const manifest = 'product/example/package.json';
	write(path, document('ready', [{ id: 'S1', file: manifest }]));
	write('releases/components.json', JSON.stringify({
		components: { example: { path: 'product/example', kind: 'typescript', manifest, versionField: 'version', dependsOn: [] } },
	}));
	write(manifest, '{"version":"1.0.0","type":"module"}');
	commit(git, 'Create proposal and release definition');
	deliver(git, () => {
		write(path, document('ready', [{ id: 'S1', file: manifest, delivered: true }]));
		write(manifest, '{"version":"1.0.1","type":"module"}');
	});
	git('update-ref', integrationRef, 'HEAD');
	expect(reconcileProposals(root).advisories).toEqual([]);
}));

test('exports a review folder and done frontmatter mismatch as a dry-run advisory', () => repository((root, git, write) => {
	const path = proposalPath('review');
	write(path, document('review', [{ id: 'S1' }]));
	commit(git, 'Create proposal');
	const shipped = deliver(git, () => {
		write(path, document('review', [{ id: 'S1', delivered: true }]));
		write(code, '// delivered\n');
	});
	write(path, document('done', [{ id: 'S1', delivered: true, shipped }]));
	commit(git, 'Leave the review file in its old folder');
	git('update-ref', integrationRef, 'HEAD');
	const status = git('status', '--porcelain');
	expect(reconcileProposals(root).advisories[0]).toMatchObject({
		outcome: 'LANDED_FOLDER_MISMATCH',
		currentStatus: { proposal: 'done', folder: 'review', slice: 'pending' },
		evidence: { sha: shipped },
		nextAction: { argv: ['delendai', '--json', 'proposals', 'reconcile-folder', id, '--dry-run'], manual: true },
	});
	expect(git('status', '--porcelain')).toBe(status);
}));

test('distinguishes unavailable integration and emits deterministic synthetic output', () => repository((root) => {
	expect(reconcileProposals(root)).toEqual({ schemaVersion: 1, integrationSha: null, advisories: [], issues: ['INTEGRATION_SHA_UNAVAILABLE'] });
	const fixture = spawnSync(process.execPath, ['run', join(import.meta.dir, 'proposal-reconcile.script.ts'), '--fixture'], { cwd: root, encoding: 'utf8' });
	expect(fixture.status).toBe(0);
	expect(JSON.parse(fixture.stdout).advisories[0]).toMatchObject({ proposalId: id, sliceId: 'S1', outcome: 'LANDED_SLICE_PENDING' });
}));
