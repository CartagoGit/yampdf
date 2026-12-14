import { afterEach, expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { calculatePackagistEvidence, inspectPackagistPublication } from '../record-packagist.script.ts';

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });

const projectTag = 'v0.27.0';
const phpTag = 'php/v0.10.5';
const packageName = 'yampdf/yampdf';
const repository = 'CartagoGit/yampdf';

function fixture(phpName = packageName) {
	const root = mkdtempSync(join(tmpdir(), 'record-packagist-spec-'));
	roots.push(root);
	const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Release Fixture', '-c', 'user.email=fixture@example.invalid', ...args], { cwd: root, encoding: 'utf8' }).trim();
	git('init', '-q');
	mkdirSync(join(root, 'product/yampdf/bindings/php'), { recursive: true });
	writeFileSync(join(root, 'product/yampdf/bindings/php/composer.json'), JSON.stringify({ name: phpName, version: '0.10.5' }));
	git('add', '.');
	git('commit', '-qm', 'PHP component release');
	const phpCommit = git('rev-parse', 'HEAD');
	git('tag', '-a', phpTag, '-m', phpTag);
	writeFileSync(join(root, 'composer.json'), JSON.stringify({ name: packageName }));
	git('add', '.');
	git('commit', '-qm', 'Root Composer project release');
	const projectCommit = git('rev-parse', 'HEAD');
	git('tag', '-a', projectTag, '-m', projectTag);
	git('update-ref', 'refs/remotes/origin/main', projectCommit);
	const expected = { projectTag, projectCommit, projectVersion: '0.27.0', phpTag, phpCommit, phpVersion: '0.10.5' };
	const metadata = {
		package: {
			name: packageName,
			repository: `https://github.com/${repository}.git`,
			versions: {
				'0.27.0': {
					version: '0.27.0',
					source: { type: 'git', url: `https://github.com/${repository}.git`, reference: projectCommit },
					dist: { type: 'zip', url: `https://api.github.com/repos/${repository}/zipball/${projectCommit}`, reference: projectCommit },
				},
			},
		},
	};
	const read = async (value: unknown, status = 200) => async (url: string, options: RequestInit) => {
		expect(url).toBe('https://packagist.org/packages/yampdf/yampdf.json');
		expect(options).toMatchObject({ method: 'GET', cache: 'no-store', redirect: 'error' });
		return status === 404 ? new Response(null, { status }) : Response.json(value, { status });
	};
	return { root, git, expected, metadata, read };
}

test('verifies Packagist against the project tag while retaining the distinct PHP component version', async () => {
	const setup = fixture();
	const evidence = await inspectPackagistPublication(projectTag, phpTag, { root: setup.root, fetchRegistry: await setup.read(setup.metadata) });
	expect(evidence).toEqual({
		status: 'verified', package: packageName, repository, projectTag, projectCommit: setup.expected.projectCommit,
		registryVersion: '0.27.0', phpTag, phpCommit: setup.expected.phpCommit, phpVersion: '0.10.5',
		sourceReference: setup.expected.projectCommit, distReference: setup.expected.projectCommit,
	});
	expect(evidence.status === 'verified' && evidence.registryVersion).toBe('0.27.0');
	expect(evidence.status === 'verified' && evidence.phpVersion).toBe('0.10.5');
	// This proof is deliberately read-only: it does not manufacture a registry ledger receipt.
	expect(readFileSync(join(setup.root, 'composer.json'), 'utf8')).toContain(packageName);
});

test('keeps an absent package unreported instead of projecting a PHP candidate as published', async () => {
	const setup = fixture();
	const evidence = await inspectPackagistPublication(projectTag, phpTag, { root: setup.root, fetchRegistry: await setup.read(null, 404) });
	expect(evidence).toMatchObject({ status: 'not-indexed', projectVersion: '0.27.0', phpVersion: '0.10.5' });
});

test('treats a listed package without the current project version as pending observation', async () => {
	const setup = fixture();
	const oldVersion = structuredClone(setup.metadata);
	oldVersion.package.versions['0.27.0']!.version = '0.26.0';
	expect(calculatePackagistEvidence(oldVersion, setup.expected)).toMatchObject({ status: 'version-not-listed', projectVersion: '0.27.0', phpVersion: '0.10.5' });
});

test.each(['source', 'dist', 'repository', 'dist-url'] as const)('rejects Packagist %s that does not identify the exact project source', async (field) => {
	const setup = fixture();
	const metadata = structuredClone(setup.metadata);
	if (field === 'repository') metadata.package.repository = 'https://github.com/other/project.git';
	else if (field === 'dist-url') metadata.package.versions['0.27.0']!.dist.url = 'https://attacker.invalid/archive.zip';
	else metadata.package.versions['0.27.0']![field].reference = '0'.repeat(40);
	await expect(inspectPackagistPublication(projectTag, phpTag, { root: setup.root, fetchRegistry: await setup.read(metadata) }))
		.rejects.toThrow(field === 'repository' ? 'canonical root package' : 'exact project tag commit');
});

test('rejects an unrelated PHP tag, non-annotated tag, or root package name', async () => {
	const setup = fixture();
	await expect(inspectPackagistPublication(projectTag, 'php/v0.10.4', { root: setup.root, fetchRegistry: await setup.read(setup.metadata) })).rejects.toThrow('Expected annotated tag');
	await expect(inspectPackagistPublication('v0.26.9', phpTag, { root: setup.root, fetchRegistry: await setup.read(setup.metadata) })).rejects.toThrow('Expected annotated tag');
	setup.git('tag', 'v0.26.9', setup.expected.projectCommit);
	await expect(inspectPackagistPublication('v0.26.9', phpTag, { root: setup.root, fetchRegistry: await setup.read(setup.metadata) })).rejects.toThrow('Expected annotated tag');
	setup.git('tag', '-a', 'php/v0.10.6', '-m', 'newer PHP component', setup.expected.projectCommit);
	await expect(inspectPackagistPublication(projectTag, phpTag, { root: setup.root, fetchRegistry: await setup.read(setup.metadata) })).rejects.toThrow('latest released component tag');
	setup.git('tag', '-d', 'php/v0.10.6');
	writeFileSync(join(setup.root, 'composer.json'), JSON.stringify({ name: 'other/package' }));
	setup.git('add', '.'); setup.git('commit', '-qm', 'Wrong root name');
	const badCommit = setup.git('rev-parse', 'HEAD');
	setup.git('tag', '-fa', projectTag, '-m', 'replace fixture tag', badCommit);
	setup.git('update-ref', 'refs/remotes/origin/main', badCommit);
	await expect(inspectPackagistPublication(projectTag, phpTag, { root: setup.root, fetchRegistry: await setup.read(setup.metadata) })).rejects.toThrow('Root Composer manifest');
});

test('rejects a PHP component manifest for a different Composer package', async () => {
	const setup = fixture('other/php-binding');
	await expect(inspectPackagistPublication(projectTag, phpTag, { root: setup.root, fetchRegistry: await setup.read(setup.metadata) }))
		.rejects.toThrow('PHP component manifest must declare yampdf/yampdf');
});
