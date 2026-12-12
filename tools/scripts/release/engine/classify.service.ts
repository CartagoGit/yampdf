#!/usr/bin/env bun
// Release Engine — classification. The rules live in releases/policy.json
// and the engine EXECUTES them: this file only provides the vocabulary of
// conditions a rule may name. The policy's ORDER is the precedence — the
// first matching rule wins.
//
// There is exactly ONE source of truth for release semantics. A rule that
// names a condition the engine does not know is a hard error, never a
// silent default: a typo in the policy must not quietly disable a rule.
//
// Tools convention §3.1 (TS+Bun).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ApiChange } from './analyzer.model.ts';
import type { Bump } from './version.helper.ts';
import { ROOT } from './registry.helper.ts';

export interface FingerprintDelta {
	implementationChanged: boolean;
	publicApiChanged: boolean;
	contractChanged: boolean;
	dependenciesChanged: boolean;
	packageChanged: boolean;
}

export interface ClassificationInput {
	delta: FingerprintDelta;
	api: ApiChange;
}

/** One rule of the policy, as declared in releases/policy.json. */
export interface PolicyRule {
	id: string;
	when: string;
	condition: string;
	bump: Bump;
}

export interface PolicyFile {
	classification: { rules: PolicyRule[] };
}

/**
 * The vocabulary of conditions a policy rule may name. Each predicate
 * answers ONE question about the change; the policy decides which question
 * is asked first and what it means.
 */
export const PREDICATES: Record<string, (input: ClassificationInput) => boolean> = {
	'nothing-distributed-changed': (i) =>
		!i.delta.implementationChanged && !i.delta.publicApiChanged && !i.delta.contractChanged
		&& !i.delta.dependenciesChanged && !i.delta.packageChanged,
	'contract-changed': (i) => i.delta.contractChanged,
	'public-api-removed': (i) => i.api.removed.length > 0,
	'public-api-changed': (i) => i.api.changed.length > 0,
	'public-api-deprecated': (i) => i.api.deprecated.length > 0,
	'public-api-added': (i) => i.api.added.length > 0,
	'implementation-changed': (i) =>
		i.delta.implementationChanged || i.delta.dependenciesChanged || i.delta.packageChanged,
};

/** The policy rules, loaded from releases/policy.json. */
export function loadPolicyRules(root = ROOT): PolicyRule[] {
	const raw = JSON.parse(readFileSync(join(root, 'releases/policy.json'), 'utf8')) as PolicyFile;
	const rules = raw.classification?.rules;
	if (!Array.isArray(rules) || rules.length === 0) {
		throw new Error('releases/policy.json declares no classification rules');
	}
	for (const rule of rules) {
		if (!PREDICATES[rule.condition]) {
			throw new Error(`releases/policy.json rule '${rule.id}' names an unknown condition '${rule.condition}'`);
		}
	}
	return rules;
}

/**
 * Classify a change by EXECUTING the policy's rules, in order. The first
 * matching rule decides. If nothing matches, that is an error: the policy
 * must always cover every possible change.
 */
export function classifyWith(
	input: ClassificationInput,
	rules: PolicyRule[],
): { bump: Bump; rule: string } {
	for (const rule of rules) {
		const predicate = PREDICATES[rule.condition];
		if (!predicate) throw new Error(`unknown policy condition '${rule.condition}' (rule '${rule.id}')`);
		if (predicate(input)) return { bump: rule.bump, rule: rule.id };
	}
	throw new Error('no classification rule matched — the policy does not cover this change');
}

/** Classify using the repository's policy. */
export function classify(input: ClassificationInput): { bump: Bump; rule: string } {
	return classifyWith(input, loadPolicyRules());
}
