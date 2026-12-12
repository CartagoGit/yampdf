import { expect, test } from 'bun:test';
import { distribution } from '../src/data/distribution.service';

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
