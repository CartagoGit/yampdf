import { afterEach, expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { calculatePackagistEvidence, inspectPackagistPublication, recordPackagistPublication } from '../record-packagist.script.ts';
import { resolvePackageIdentities, verifiedPackagistPublicationReceipt, type DistributionInputs } from '../../../../../libs/package-downloads/downloads.registry.ts';
import components from '../../../../../releases/components.json';
import distribution from '../../../../../releases/distribution.json';

const roots: string[] = [];

interface FixtureLedger {
	published: Record<string, string>;
	components: Record<string, { releasedVersion?: string; releasedCommit?: string; publishedVersion?: string | null; adoptedCoreVersion?: string }>;
	publicationReceipts: Record<string, unknown>;
}
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });

const projectTag = 'v0.27.0';
const phpTag = 'php/v0.10.5';
const packageName = 'yampdf/yampdf';
const repository = 'CartagoGit/yampdf';

function fixture(phpName = packageName, projectCoreRange = '>=0.11.0 <0.12.0') {
	const root = mkdtempSync(join(tmpdir(), 'record-packagist-spec-'));
	roots.push(root);
	const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Release Fixture', '-c', 'user.email=fixture@example.invalid', ...args], { cwd: root, encoding: 'utf8' }).trim();
	git('init', '-q');
	mkdirSync(join(root, 'product/yampdf/bindings/php'), { recursive: true });
	mkdirSync(join(root, 'product/yampdf/core'), { recursive: true });
	mkdirSync(join(root, 'releases'), { recursive: true });
	const registry = { schemaVersion: 1, components: {
		core: { title: 'Fixture core', path: 'product/yampdf/core', kind: 'rust', registry: 'crates.io', manifest: 'product/yampdf/core/Cargo.toml', versionField: 'package.version', tagPrefix: 'core/v', dependsOn: [], publishable: true, publicApi: [], validations: [] },
		php: { title: 'Fixture PHP', path: 'product/yampdf/bindings/php', kind: 'php', registry: 'packagist', manifest: 'product/yampdf/bindings/php/composer.json', versionField: 'version', tagPrefix: 'php/v', dependsOn: ['core'], publishable: true, publicApi: [], validations: [], productionInputs: ['composer.json'] },
	} };
	writeFileSync(join(root, 'releases/components.json'), JSON.stringify(registry));
	writeFileSync(join(root, 'product/yampdf/core/Cargo.toml'), '[package]\nname="yampdf-core"\nversion="0.11.1"\n');
	writeFileSync(join(root, 'product/yampdf/bindings/php/composer.json'), JSON.stringify({ name: phpName, version: '0.10.5', extra: { 'yampdf-core': '>=0.11.0 <0.12.0' } }));
	git('add', '.');
	git('commit', '-qm', 'PHP component release');
	const phpCommit = git('rev-parse', 'HEAD');
	git('tag', '-a', phpTag, '-m', phpTag);
	writeFileSync(join(root, 'product/yampdf/bindings/php/composer.json'), JSON.stringify({
		name: phpName, version: '0.10.5', extra: { 'yampdf-core': projectCoreRange },
	}));
	writeFileSync(join(root, 'composer.json'), JSON.stringify({ name: packageName }));
	const statePath = join(root, 'releases/state.json');
	writeFileSync(statePath, JSON.stringify({
		versions: { php: '0.10.5', core: '0.11.1' }, published: { ts: '0.11.8' },
		components: { php: { releasedVersion: '0.10.5', releasedCommit: phpCommit, publishedVersion: null, adoptedCoreVersion: '0.11.1' } },
		publicationReceipts: { ts: { registry: 'npm', package: 'yampdf', version: '0.11.8', sha256: 'a'.repeat(64) } },
	}));
	git('add', '.');
	git('commit', '-qm', 'Root Composer project release');
	const projectCommit = git('rev-parse', 'HEAD');
	git('tag', '-a', projectTag, '-m', projectTag);
	git('update-ref', 'refs/remotes/origin/main', projectCommit);
	const currentState = JSON.parse(readFileSync(statePath, 'utf8')) as Record<string, unknown>;
	currentState.lastRelease = { tag: projectTag, revision: projectCommit };
	writeFileSync(statePath, `${JSON.stringify(currentState, null, 2)}\n`);
	const expected = { projectTag, projectCommit, projectVersion: '0.27.0', phpTag, phpCommit, phpVersion: '0.10.5', coreVersion: '0.11.1' };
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
		expect(options.body).toBeUndefined();
		return status === 404 ? new Response(null, { status }) : Response.json(value, { status, headers: { 'last-modified': 'Mon, 14 Dec 2026 20:00:00 GMT' } });
	};
	return { root, git, expected, metadata, read, statePath };
}

test('verifies Packagist against the project tag while retaining the distinct PHP component version', async () => {
	const setup = fixture();
	const evidence = await inspectPackagistPublication(projectTag, phpTag, { root: setup.root, fetchRegistry: await setup.read(setup.metadata) });
	expect(evidence).toEqual({
		status: 'verified', package: packageName, repository, projectTag, projectCommit: setup.expected.projectCommit,
		registryVersion: '0.27.0', phpTag, phpCommit: setup.expected.phpCommit, phpVersion: '0.10.5', coreVersion: '0.11.1',
		sourceReference: setup.expected.projectCommit, distReference: setup.expected.projectCommit,
		metadataSha256: expect.any(String), endpoint: 'https://packagist.org/packages/yampdf/yampdf.json',
		observedAt: expect.any(String), lastModified: 'Mon, 14 Dec 2026 20:00:00 GMT',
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

test('rejects a project tag that changes the PHP component manifest after its component tag', async () => {
	const setup = fixture(packageName, '>=0.11.0 <0.13.0');
	await expect(inspectPackagistPublication(projectTag, phpTag, { root: setup.root, fetchRegistry: await setup.read(setup.metadata) }))
		.rejects.toThrow('PHP component manifest changed between its component and project tags');
});

test('records digest-bound registry versions separately from PHP versions and preserves npm evidence', async () => {
	const setup = fixture();
	const before = readFileSync(setup.statePath, 'utf8');
	const record = async () => recordPackagistPublication(projectTag, phpTag, { root: setup.root, fetchRegistry: await setup.read(setup.metadata) });
	const first = await record();
	expect(first).toMatchObject({ status: 'verified', recorded: true, registryVersion: '0.27.0', phpVersion: '0.10.5' });
	const after = readFileSync(setup.statePath, 'utf8');
	expect(after).not.toBe(before);
	const ledger = JSON.parse(after) as FixtureLedger;
	expect(ledger.published).toEqual({ ts: '0.11.8', php: '0.10.5' });
	expect(ledger.components.php?.publishedVersion).toBe('0.10.5');
	expect(ledger.publicationReceipts.ts).toMatchObject({ registry: 'npm', package: 'yampdf', version: '0.11.8' });
	const packagistReceipt = ledger.publicationReceipts.php as Record<string, unknown>;
	expect(verifiedPackagistPublicationReceipt(packagistReceipt, ledger.components.php?.publishedVersion, ledger.published.php)).not.toBeNull();
	expect(packagistReceipt).toMatchObject({
		registry: 'packagist', package: packageName, version: '0.27.0', projectTag,
		componentVersion: '0.10.5', componentTag: phpTag, coreVersion: '0.11.1',
		commit: setup.expected.projectCommit, componentCommit: setup.expected.phpCommit,
		sourceReference: setup.expected.projectCommit, distReference: setup.expected.projectCommit,
		endpoint: 'https://packagist.org/packages/yampdf/yampdf.json',
	});
	expect(packagistReceipt.metadataSha256).toMatch(/^[a-f0-9]{64}$/u);
	expect((packagistReceipt.versions as Record<string, { version: string }>)['0.27.0']!.version).toBe('0.27.0');

	const identities = resolvePackageIdentities(setup.root, {
		components,
		distribution,
		state: ledger as unknown as DistributionInputs['state'],
		manifests: {
			'product/yampdf/bindings/ts/package.json': { name: 'yampdf', repository: { url: 'https://github.com/CartagoGit/yampdf.git' } },
			'product/yampdf/bindings/php/composer.json': { name: packageName },
		},
	});
	expect(identities.find(({ componentId }) => componentId === 'php')).toMatchObject({
		currentVersion: '0.27.0', releasedVersion: '0.10.5', knownVersions: ['0.27.0'], published: true,
	});

	const retry = await record();
	expect(retry).toMatchObject({ status: 'verified', recorded: false });
	expect(readFileSync(setup.statePath, 'utf8')).toBe(after);
});

test('does not make a PHP package appear published from a version string without a verified receipt', () => {
	const setup = fixture();
	const ledger = JSON.parse(readFileSync(setup.statePath, 'utf8')) as FixtureLedger;
	ledger.published.php = '0.10.5';
	ledger.components.php!.publishedVersion = '0.10.5';
	const identities = resolvePackageIdentities(setup.root, {
		components,
		distribution,
		state: ledger as unknown as DistributionInputs['state'],
		manifests: {
			'product/yampdf/bindings/ts/package.json': { name: 'yampdf', repository: { url: 'https://github.com/CartagoGit/yampdf.git' } },
			'product/yampdf/bindings/php/composer.json': { name: packageName },
		},
	});
	expect(identities.find(({ componentId }) => componentId === 'php')).toMatchObject({ currentVersion: null, published: false, knownVersions: [] });
});

test('rejects a stale Packagist current pointer when the receipt history contains a newer version', async () => {
	const setup = fixture();
	await recordPackagistPublication(projectTag, phpTag, { root: setup.root, fetchRegistry: await setup.read(setup.metadata) });
	const ledger = JSON.parse(readFileSync(setup.statePath, 'utf8')) as FixtureLedger;
	const receipt = ledger.publicationReceipts.php as { versions: Record<string, Record<string, unknown>> };
	receipt.versions['0.28.0'] = { ...receipt.versions['0.27.0'], version: '0.28.0', projectTag: 'v0.28.0' };
	expect(verifiedPackagistPublicationReceipt(receipt, ledger.components.php?.publishedVersion, ledger.published.php)).toBeNull();
});
