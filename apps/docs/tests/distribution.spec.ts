import { expect, test } from 'bun:test';
import { distribution } from '../src/data/distribution.service';
import support from '../../../docs/planning/support-matrix.json';
import catalog from '../../../releases/distribution.json';

test('derives release states without copied version constants', () => {
	const core = distribution.rows.find((row) => row.id === 'core');
	expect(core?.version).toBeTruthy();
	expect(core?.releasedVersion).toBeTruthy();
	expect(core?.publishedVersion).toBeNull();
	expect(core?.state).toBe('verified');
});

test('distinguishes registry-backed and local-only components', () => {
	expect(distribution.rows.some((row) => row.registry === 'npm' && row.state === 'verified')).toBe(true);
	expect(distribution.rows.some((row) => row.registry === null && row.state === 'local')).toBe(true);
	expect(distribution.targets).toContain('linux-x64-gnu');
});

test.each(['go', 'dotnet', 'java'] as const)('shows %s runtime evidence separately from planned registry publication', (id) => {
	const row = distribution.rows.find((item) => item.id === id);
	const profile = support.runtimeVersions[id];
	const { minimum, tested } = profile;
	const legacyMinimum = 'legacyMinimum' in profile && profile.legacyMinimum === true;
	expect(row?.runtimes).toEqual([{ id, minimum, tested, legacyMinimum }]);
	expect(row?.registry).toBeNull();
	expect(row?.plannedRegistry).toBe(catalog.candidateFormats[id].plannedRegistry);
	expect(row?.publishedVersion).toBeNull();
	expect(row?.state).not.toBe('published');
});

test('exposes both JavaScript runtime and TypeScript declaration compatibility under the TS binding', () => {
	const row = distribution.rows.find(({ id }) => id === 'ts');
	expect(row?.runtimes.map(({ id }) => id)).toEqual(['js', 'typescript']);
});
