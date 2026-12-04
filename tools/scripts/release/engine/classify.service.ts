#!/usr/bin/env bun
// Release Engine — classification. Given the fingerprints and the API diff
// of a component, the engine applies the ORDERED rules of
// releases/policy.json and returns one bump. The rules are data, not code:
// changing release semantics is a reviewed PR on the policy file.
// Tools convention §3.1 (TS+Bun).
import type { ApiChange } from './analyzer.model.ts';
import type { Bump } from './version.helper.ts';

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

/** Map an API diff to the bump it implies, per the policy ordering. */
export function classify(input: ClassificationInput): { bump: Bump; rule: string } {
	const { delta, api } = input;
	// 1. Nothing distributed changed → no release at all.
	if (!delta.implementationChanged && !delta.publicApiChanged && !delta.contractChanged
		&& !delta.dependenciesChanged && !delta.packageChanged) {
		return { bump: 'none', rule: 'docs-only' };
	}
	// 2. The contract / protocol changed → breaking for everyone.
	if (delta.contractChanged) return { bump: 'breaking', rule: 'contract-changed' };
	// 3. Public API removals and incompatible signature changes → breaking.
	if (api.removed.length) return { bump: 'breaking', rule: 'public-api-removed' };
	if (api.changed.length) return { bump: 'breaking', rule: 'public-api-changed' };
	// 4. A deprecation still works → minor.
	if (api.deprecated.length) return { bump: 'minor', rule: 'public-api-deprecated' };
	// 5. A new published symbol → minor.
	if (api.added.length) return { bump: 'minor', rule: 'public-api-added' };
	// 6. Only the implementation (or the shipped dependencies) changed → patch.
	return { bump: 'patch', rule: 'implementation-changed' };
}
