import { expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { distribution } from '../src/data/distribution.service';
import { resolvePackageDistributions } from '../../../libs/package-downloads/downloads.registry.ts';
import support from '../../../docs/planning/support-matrix.json';
import catalog from '../../../releases/distribution.json';
import compatibility from '../../../releases/compatibility.json';
import registry from '../../../releases/components.json';
import ledger from '../../../releases/state.json';

const candidateFormats: Readonly<Record<string, { format: string; plannedRegistry?: string }>> = catalog.candidateFormats;
const released: Readonly<Record<string, { releasedVersion: string }>> = ledger.components;

test('reports every release component and matches its git and registry evidence', () => {
	expect(distribution.rows.map(({ id }) => id).sort()).toEqual(Object.keys(registry.components).sort());
	const packages = resolvePackageDistributions(resolve(import.meta.dir, '../../..'));
	for (const row of distribution.rows) {
		const evidence = packages.find(({ identity }) => identity.componentId === row.id)!;
		const publishedVersion = evidence.verifiedPublishedVersion;
		const releasedVersion = released[row.id]?.releasedVersion ?? null;
		expect(row.publishedVersion).toBe(publishedVersion);
		expect(row.releasedVersion).toBe(releasedVersion);
		expect(row.installation).toEqual(evidence.installation);
		if (publishedVersion) {
			expect(row.state).toBe('published');
		} else if (releasedVersion) {
			expect(row.state).toBe('verified');
		} else {
			expect(row.state).toBe('local');
		}
	}
	expect(distribution.rows.find(({ id }) => id === 'core')?.version).toBe(compatibility.components.core.version);
});

test('links the recorded npm publication without promising the carried version is already installable', () => {
	const row = distribution.rows.find(({ id }) => id === 'ts')!;
	const publishedVersion = ledger.publicationReceipts.ts.version;
	expect(row.publishedVersion).toBe(publishedVersion);
	if (row.version === publishedVersion && row.releasedVersion === publishedVersion) {
		expect(row.installation).toMatchObject({ kind: 'published', command: `npm install yampdf@${publishedVersion}` });
	} else {
		expect(row.installation.kind).not.toBe('published');
	}
	const php = distribution.rows.find(({ id }) => id === 'php')!;
	const phpVersion = ledger.publicationReceipts.php.version;
	expect(php.publishedVersion).toBe(phpVersion);
	if (php.version === phpVersion && php.releasedVersion === phpVersion) {
		expect(php.installation).toMatchObject({ kind: 'published', command: `composer require yampdf/yampdf:${phpVersion}` });
	} else {
		expect(php.installation.kind).not.toBe('published');
	}
	const python = distribution.rows.find(({ id }) => id === 'python')!;
	expect(python.publishedVersion).toBeNull();
	expect(python.installation.kind).not.toBe('published');
});

test('reports registry destinations separately from release status', () => {
	for (const [id, component] of Object.entries(registry.components)) {
		expect(distribution.rows.find((row) => row.id === id)?.registry).toBe(component.registry);
	}
	expect(distribution.targets).toContain('linux-x64-gnu');
});

test.each(['go', 'dotnet', 'java'] as const)('shows %s runtime evidence separately from planned registry publication', (id) => {
	const row = distribution.rows.find((item) => item.id === id);
	const profile = support.runtimeVersions[id];
	const { minimum, tested } = profile;
	const legacyMinimum = 'legacyMinimum' in profile && profile.legacyMinimum === true;
	expect(row?.runtimes).toEqual([{ id, minimum, tested, legacyMinimum }]);
	expect(row?.plannedRegistry).toBe(candidateFormats[id]?.plannedRegistry ?? null);
});

test('exposes both JavaScript runtime and TypeScript declaration compatibility under the TS binding', () => {
	const row = distribution.rows.find(({ id }) => id === 'ts');
	expect(row?.runtimes.map(({ id }) => id)).toEqual(['js', 'typescript']);
});

test('planned registry identities use their package manifests without claiming publication', () => {
	const packages = resolvePackageDistributions(resolve(import.meta.dir, '../../..'));
	for (const [id, name] of [
		['go', 'github.com/CartagoGit/yampdf/product/yampdf/bindings/go'],
		['dotnet', 'YamPdf'],
		['java', 'io.yampdf:yampdf-java'],
	] as const) {
		const evidence = packages.find(({ identity }) => identity.componentId === id)!;
		expect(evidence.identity.packageName).toBe(name);
		expect(evidence.identity.published).toBe(false);
		expect(evidence.identity.currentVersion).toBeNull();
		expect(evidence.verifiedPublishedVersion).toBeNull();
		expect(evidence.installation.kind).toBe('source');
	}
});
