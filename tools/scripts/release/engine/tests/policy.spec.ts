#!/usr/bin/env bun
// Release Engine — policy tests. The rules in releases/policy.json are what
// the engine EXECUTES: these tests prove that changing the policy changes
// the decision, and that an unknown condition is a hard error.
//
// Usage: bun test tools/scripts/release/engine/tests/policy.spec.ts
import { test, expect } from 'bun:test';
import { classify, classifyWith, loadPolicyRules, PREDICATES, type ClassificationInput, type PolicyRule } from '../classify.service.ts';
import type { Bump } from '../version.helper.ts';

const noDelta = {
	implementationChanged: false,
	publicApiChanged: false,
	contractChanged: false,
	dependenciesChanged: false,
	packageChanged: false,
};
const emptyApi = { kind: 'unchanged' as const, changed: [], added: [], removed: [], deprecated: [] };

test('the policy declares a rule for every condition the engine knows', () => {
	const rules = loadPolicyRules();
	const declared = new Set(rules.map((r) => r.condition));
	for (const condition of Object.keys(PREDICATES)) {
		expect(declared.has(condition), `the policy does not use '${condition}'`).toBe(true);
	}
});

test('every rule names a condition the engine knows', () => {
	for (const rule of loadPolicyRules()) {
		expect(PREDICATES[rule.condition], `rule ${rule.id}`).toBeDefined();
	}
});

test('an unknown condition is a hard error, never a silent default', () => {
	const rules: PolicyRule[] = [
		{ id: 'typo', when: 'a typo', condition: 'public-api-remvoed', bump: 'patch' },
	];
	expect(() => classifyWith({ delta: noDelta, api: emptyApi }, rules)).toThrow(/unknown policy condition/);
});

test('a change no rule covers is an error, not a silent "patch"', () => {
	const rules: PolicyRule[] = [
		{ id: 'only-docs', when: 'nothing changed', condition: 'nothing-distributed-changed', bump: 'none' },
	];
	expect(() => classifyWith({ delta: { ...noDelta, implementationChanged: true }, api: emptyApi }, rules)).toThrow(/no classification rule matched/);
});

test('changing a rule in the policy changes the decision', () => {
	const input: ClassificationInput = { delta: { ...noDelta, implementationChanged: true }, api: emptyApi };
	const rules = loadPolicyRules();
	const before = classifyWith(input, rules);
	expect(before.rule).toBe('implementation-changed');
	expect(before.bump).toBe('patch');
	// Flip the rule's bump: the engine must follow the policy.
	const flipped = rules.map((r) => (r.id === 'implementation-changed' ? { ...r, bump: 'minor' as const } : r));
	const after = classifyWith(input, flipped);
	expect(after.bump).toBe('minor');
	expect(after.rule).toBe('implementation-changed');
});

test('the policy ORDER is the precedence: the first matching rule wins', () => {
	const input: ClassificationInput = {
		delta: { ...noDelta, implementationChanged: true, contractChanged: true },
		api: { kind: 'changed', changed: ['a'], added: [], removed: [], deprecated: [] },
	};
	const rules = loadPolicyRules();
	// contract-changed comes before the api rules in the policy, so it wins.
	expect(classifyWith(input, rules).rule).toBe('contract-changed');
	// Move it last and the api rule wins instead.
	const reordered = [...rules.filter((r) => r.id !== 'contract-changed'), rules.find((r) => r.id === 'contract-changed')!];
	expect(classifyWith(input, reordered).rule).toBe('public-api-changed');
});

test('the repository policy classifies the documented cases', () => {
	const cases: Array<[ClassificationInput, string, Bump]> = [
		[{ delta: noDelta, api: emptyApi }, 'docs-only', 'none'],
		[{ delta: { ...noDelta, contractChanged: true }, api: emptyApi }, 'contract-changed', 'breaking'],
		[{ delta: { ...noDelta, publicApiChanged: true }, api: { kind: 'removed', changed: [], added: [], removed: ['x'], deprecated: [] } }, 'public-api-removed', 'breaking'],
		[{ delta: { ...noDelta, publicApiChanged: true }, api: { kind: 'changed', changed: ['x'], added: [], removed: [], deprecated: [] } }, 'public-api-changed', 'breaking'],
		[{ delta: { ...noDelta, publicApiChanged: true }, api: { kind: 'deprecated', changed: [], added: [], removed: [], deprecated: ['x'] } }, 'public-api-deprecated', 'minor'],
		[{ delta: { ...noDelta, publicApiChanged: true }, api: { kind: 'added', changed: [], added: ['x'], removed: [], deprecated: [] } }, 'public-api-added', 'minor'],
		[{ delta: { ...noDelta, implementationChanged: true }, api: emptyApi }, 'implementation-changed', 'patch'],
	];
	for (const [input, rule, bump] of cases) {
		const r = classify(input);
		expect(r.rule, `case ${rule}`).toBe(rule);
		expect(r.bump, `case ${rule}`).toBe(bump);
	}
});
