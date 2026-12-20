#!/usr/bin/env bun
import { canonicalBuildOutputs, publishArtifacts, runCachedCargo, runLockedCargo } from './cargo-cache.service.ts';

const args = process.argv.slice(2);
const action = args[0];
try {
	if (action === '--run') {
		const [root, profile, separator, ...cargoArgs] = args.slice(1);
		if (!root || !profile || separator !== '--' || cargoArgs.length === 0) throw new Error('Invalid Cargo run invocation');
		const result = runCachedCargo({ cwd: `${root}/product/yampdf/core`, root, profile, cargoArgs, outputs: canonicalBuildOutputs(cargoArgs) });
		process.exitCode = result.exitCode;
	} else if (action === '--publish') {
		const [, core, target, profile, outputsJson] = args;
		if (!core || !target || !profile || !outputsJson || args.length !== 5) throw new Error('Invalid Cargo publication invocation');
		const outputs: unknown = JSON.parse(outputsJson);
		if (!Array.isArray(outputs) || outputs.some(value => typeof value !== 'string')) throw new Error('Invalid Cargo output list');
		publishArtifacts(core, target, profile, outputs, undefined, true);
	} else if (action === '--locked') {
		const [, root, sharedRoot, identity, profile, outputsJson, timeoutValue, separator, ...cargoArgs] = args;
		if (!root || !sharedRoot || !identity || !profile || !outputsJson || timeoutValue === undefined || separator !== '--' || cargoArgs.length === 0) {
		throw new Error('usage: cargo-cache.script.ts --locked <root> <shared-root> <identity> <profile> <outputs-json> <timeout-ms> -- <cargo args>');
		}
		const outputs: unknown = JSON.parse(outputsJson);
		if (!Array.isArray(outputs) || outputs.some((value) => typeof value !== 'string')) throw new Error('Invalid Cargo output list');
		const timeoutMs = timeoutValue ? Number(timeoutValue) : undefined;
		if (timeoutMs !== undefined && (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1)) throw new Error('Invalid Cargo timeout');
		process.exitCode = runLockedCargo(root, sharedRoot, identity, profile, outputs as string[], cargoArgs, timeoutMs);
	} else throw new Error('usage: cargo-cache.script.ts --run <root> <profile> -- <cargo args>');
} catch (error) {
	console.error('Cached Cargo run failed:', error);
	process.exitCode = 1;
}
