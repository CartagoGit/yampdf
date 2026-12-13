import { expect, test } from 'bun:test';
import { distribution } from '../src/data/distribution.service';
import support from '../../../docs/planning/support-matrix.json';
import catalog from '../../../releases/distribution.json';
import compatibility from '../../../releases/compatibility.json';
import registry from '../../../releases/components.json';
import ledger from '../../../releases/state.json';

const candidateFormats: Readonly<Record<string, { format: string; plannedRegistry?: string }>> = catalog.candidateFormats;
const published: Readonly<Record<string, string>> = ledger.published;
const released: Readonly<Record<string, { releasedVersion: string; publishedVersion: string | null }>> = ledger.components;

test('reports every release component and matches its git and registry evidence', () => {
	expect(distribution.rows.map(({ id }) => id).sort()).toEqual(Object.keys(registry.components).sort());
	for (const row of distribution.rows) {
		const release = released[row.id];
		const publishedVersion = release?.publishedVersion ?? published[row.id] ?? null;
		const releasedVersion = release?.releasedVersion ?? null;
		expect(row.publishedVersion).toBe(publishedVersion);
		expect(row.releasedVersion).toBe(releasedVersion);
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
