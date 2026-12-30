#!/usr/bin/env bun
import { test, expect } from 'bun:test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { planRelease, type PolicyOptions } from '../planner.service.ts';
import { loadRegistry, ROOT, type Registry } from '../registry.helper.ts';
import { createFixture } from './fixture.helper.ts';

const appIds = ['preview', 'docs', 'downloads', 'benchmarks'] as const;
const versions = { core: '0.1.0', lib: '0.1.0', preview: '0.1.0', docs: '0.1.0', downloads: '0.1.0', benchmarks: '0.1.0' };
const policy: PolicyOptions = {
	preReleaseBumpAsMinor: true,
	adoptDependencyAs: 'patch',
	propagateBreakingToDependents: true,
	lifecycleStage: 'pre-alpha',
};

function git(root: string, args: string[]): string {
	const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
	if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr}`);
	return (result.stdout ?? '').trim();
}

function write(root: string, path: string, content: string): void {
	const absolute = join(root, path);
	mkdirSync(dirname(absolute), { recursive: true });
	writeFileSync(absolute, content);
}

for (const { path, contents, consumers } of [
	{ path: 'libs/app-shell/_theme.scss', contents: '$surface: #0a1e5e;\n', consumers: appIds },
	{ path: 'assets/languages/python.svg', contents: '<svg viewBox="0 0 16 16"/>', consumers: ['docs', 'downloads', 'benchmarks'] as const },
]) test(`a change to ${path} versions exactly the apps that ship it`, () => {
	const fixture = createFixture();
	try {
		git(fixture.root, ['checkout', '--detach', fixture.baseline]);
		const sourceRegistry = loadRegistry(ROOT);
		const apps = Object.fromEntries(appIds.map((id) => [id, sourceRegistry.components[id]!])) as Pick<Registry['components'], typeof appIds[number]>;
		const registry: Registry = {
			...fixture.registry,
			components: { ...fixture.registry.components, ...apps },
		};
		write(fixture.root, 'releases/components.json', `${JSON.stringify(registry, null, 2)}\n`);
		write(fixture.root, 'releases/state.json', `${JSON.stringify({ versions, adopted: {}, revision: fixture.baseline }, null, 2)}\n`);
		write(fixture.root, 'libs/app-shell/_theme.scss', '$surface: #f7f0e3;\n');
		write(fixture.root, 'assets/languages/python.svg', '<svg/>');
		for (const id of appIds) write(fixture.root, `${registry.components[id]!.path}/src/styles/app.scss`, '@use "../../../../libs/app-shell/theme";\n');
		git(fixture.root, ['add', '-A']);
		git(fixture.root, ['commit', '-q', '-m', 'fixture: declare shared application styles']);
		const baseline = git(fixture.root, ['rev-parse', 'HEAD']);
		git(fixture.root, ['tag', '--annotate', 'v0.1.0', baseline, '--message=fixture app baseline']);
		for (const id of appIds) git(fixture.root, ['tag', '--annotate', `${id}/v0.1.0`, baseline, `--message=fixture ${id} baseline`]);

		write(fixture.root, path, contents);
		git(fixture.root, ['add', path]);
		git(fixture.root, ['commit', '-q', '-m', 'style: change shared visual input']);
		const target = git(fixture.root, ['rev-parse', 'HEAD']);
		const plan = planRelease(registry, { versions, adopted: {}, revision: baseline, stage: 'pre-alpha' }, baseline, target, policy, fixture.root);

		expect(plan.blockers).toEqual([]);
		expect([...plan.publishOrder].sort()).toEqual([...consumers].sort());
		for (const id of consumers) {
			expect(plan.components.find(({ component }) => component === id)).toMatchObject({
				publish: true,
				currentVersion: versions[id],
			});
		}
	} finally {
		fixture.cleanup();
	}
});
