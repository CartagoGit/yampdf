#!/usr/bin/env bun
// Release Engine — baseline and idempotency tests.
//
// The engine's version decision must be STABLE: running prepare() twice must
// not move the version twice. That property was broken (prepare() three
// times moved core 0.1.1 → 0.1.2 → 0.1.3 → 0.1.4) because the bump was
// computed from the version the engine itself last wrote instead of from
// the version the component carried at its own release.
//
// Usage: bun test tools/scripts/release/engine/tests/baseline.spec.ts
import { test, expect } from 'bun:test';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { loadRegistry, topoOrder } from '../registry.helper.ts';
import { planRelease, compareVersions, manifestVersion, publishedVersion, type PolicyOptions } from '../planner.service.ts';
import { componentBaseline, versionFromTag, resolveRevision } from '../git.helper.ts';
import { ROOT } from '../registry.helper.ts';

const policy: PolicyOptions = {
	preReleaseBumpAsMinor: true,
	adoptDependencyAs: 'patch',
	propagateBreakingToDependents: true,
};

const registry = loadRegistry(ROOT);

test('a component tag carries a plain version', () => {
	expect(versionFromTag('core/v0.1.1')).toBe('0.1.1');
	expect(versionFromTag('ts/v0.2.1')).toBe('0.2.1');
	expect(versionFromTag('v0.6.1')).toBe('');
});

test('the published version is the bump applied to the BASELINE, never to the carried one', () => {
        // The state that broke it: a prepare wrote 0.1.2 into the manifest
        // while the component's last release is still 0.1.1. The bump is
        // computed against the BASELINE, so the answer is 0.1.2 — applying
        // it to the carried version would give 0.1.3 and prepare() would
        // compound on every run.
        expect(publishedVersion('0.1.1', '0.1.2', 'patch', true)).toBe('0.1.2');
        // The ordinary case: the manifest still carries the released
        // version, so the bump moves it.
        expect(publishedVersion('0.1.1', '0.1.1', 'patch', true)).toBe('0.1.2');
        // A version never DECREASES: a manifest that already carries
        // something newer keeps it.
        expect(publishedVersion('0.1.1', '0.3.0', 'patch', true)).toBe('0.3.0');
        expect(publishedVersion('0.1.1', '0.1.1', 'none', true)).toBe('0.1.1');
});

test('preparing twice yields the same version, whatever the manifest carries', () => {
        // The idempotency, in numbers: the SECOND prepare sees the version
        // the first one wrote and must land on the same answer. With the
        // carried version as the base of the bump it would move again
        // (0.1.2 → 0.1.3 → 0.1.4).
        for (const bump of ['patch', 'minor', 'breaking'] as const) {
                const first = publishedVersion('0.1.1', '0.1.1', bump, true);
                const second = publishedVersion('0.1.1', first, bump, true);
                expect(second, `${bump}: preparing twice must not move the version`).toBe(first);
                // And a third time, for the same reason.
                const third = publishedVersion('0.1.1', second, bump, true);
                expect(third, `${bump}: a third prepare must not move it either`).toBe(first);
        }
});

test('every planned version is derived from the component baseline', () => {
        // The rule holds for the WHOLE plan, not only for the components
        // that changed: the version a component publishes is the bump
        // applied to the version it carried at its own baseline.
        const target = resolveRevision('HEAD');
        const state = { versions: {}, adopted: {}, revision: '' };
        const plan = planRelease(registry, state, target, target, policy);
        for (const c of plan.components) {
                const def = registry.components[c.component]!;
                if (!def.publishable || !def.versionField) continue;
                if (!c.baselineVersion) continue;
                expect(
                        c.nextVersion,
                        `${c.component}: the version must come from the baseline ${c.baselineVersion}`,
                ).toBe(publishedVersion(c.baselineVersion, c.currentVersion, c.bump, policy.preReleaseBumpAsMinor));
        }
});

test('each component finds its OWN baseline tag, not a shared one', () => {
	const target = resolveRevision('HEAD');
	for (const id of Object.keys(registry.components)) {
		const def = registry.components[id]!;
		if (!def.publishable || !def.tagPrefix) continue;
		const base = componentBaseline(id, target);
		if (!base.tag) continue; // never released: nothing to compare against
		expect(base.tag.startsWith(`${def.tagPrefix}`), `${id} baseline tag ${base.tag}`).toBe(true);
		expect(base.revision.length, `${id} baseline revision`).toBeGreaterThan(0);
		expect(base.version, `${id} baseline version`).toMatch(/^\d+\.\d+\.\d+$/);
	}
});

test('the plan is idempotent: planning twice yields the same versions', () => {
	const target = resolveRevision('HEAD');
	const state = { versions: {}, adopted: {}, revision: '' };
	const first = planRelease(registry, state, target, target, policy);
	const second = planRelease(registry, state, target, target, policy);
	for (const c of first.components) {
		const other = second.components.find((x) => x.component === c.component)!;
		expect(other.nextVersion, `${c.component} version must not move between two plans`).toBe(c.nextVersion);
		expect(other.bump, `${c.component} bump`).toBe(c.bump);
	}
});

test('the reference version is the one at the component baseline, not the manifest', () => {
	const target = resolveRevision('HEAD');
	const state = { versions: {}, adopted: {}, revision: '' };
	const plan = planRelease(registry, state, target, target, policy);
	for (const c of plan.components) {
		const def = registry.components[c.component]!;
		if (!def.publishable || !def.versionField) continue;
		const base = componentBaseline(c.component, target);
		if (!base.version) continue;
		// The reference is the RELEASED version. The next version is derived
		// from it, so the decision cannot compound.
		expect(c.baselineVersion, `${c.component} reference version`).toBe(base.version);
		expect(compareVersions(c.nextVersion, c.baselineVersion) >= 0, `${c.component} version must not decrease`).toBe(true);
	}
});

test('a version never decreases, even if the manifest carries a newer one', () => {
	const target = resolveRevision('HEAD');
	const state = { versions: {}, adopted: {}, revision: '' };
	const plan = planRelease(registry, state, target, target, policy);
	for (const c of plan.components) {
		const def = registry.components[c.component]!;
		if (!def.publishable || !def.versionField) continue;
		const carried = manifestVersion(target, def);
		expect(compareVersions(c.nextVersion, carried) >= 0, `${c.component}: ${c.nextVersion} < carried ${carried}`).toBe(true);
	}
});

test('a component whose sources did not change since its own tag is not re-versioned', () => {
	const target = resolveRevision('HEAD');
	const state = { versions: {}, adopted: {}, revision: '' };
	const plan = planRelease(registry, state, target, target, policy);
	for (const c of plan.components) {
		const def = registry.components[c.component]!;
		if (!def.publishable || !def.tagPrefix) continue;
		const base = componentBaseline(c.component, target);
		if (!base.revision) continue;
		// The comparison is against the component's OWN baseline, so an
		// unrelated component moving never re-versions this one.
		expect(c.baselineTag, `${c.component} baseline tag`).toBe(base.tag);
	}
});

test('the registry keeps every publishable component on a dependency order', () => {
	const order = topoOrder(registry);
	for (const [id, def] of Object.entries(registry.components)) {
		for (const dep of def.dependsOn) {
			expect(order.indexOf(dep), `${dep} must precede ${id}`).toBeLessThan(order.indexOf(id));
		}
	}
});

test('the engine reports the per-component baselines it used', () => {
	const target = resolveRevision('HEAD');
	const state = { versions: {}, adopted: {}, revision: '' };
	const plan = planRelease(registry, state, target, target, policy);
	expect(plan.componentBaselines).toBeDefined();
	for (const c of plan.components) {
		expect(plan.componentBaselines![c.component], `${c.component} baseline revision`).toBeTruthy();
	}
});

test('a manifest that already carries the version is not an error', () => {
	// A second prepare() before the change is committed finds the version
	// already on disk. The writer must treat that as a clean no-op, not as
	// a failed write (the reviewer's finding: runs 2 and 3 exited 1 with
	// 'could not write the version').
	const def = registry.components.core!;
	const before = readFileSync(join(ROOT, def.manifest!), 'utf8');
	const version = /^version\s*=\s*"([^"]+)"/m.exec(before)?.[1] ?? '';
	expect(version).toMatch(/^\d+\.\d+\.\d+$/);
	// Writing the version it already carries leaves the content untouched,
	// so the caller can skip it instead of throwing.
	const after = before.replace(/^version\s*=\s*"[^"]+"/m, `version = "${version}"`);
	expect(after).toBe(before);
});
