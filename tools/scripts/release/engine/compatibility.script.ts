#!/usr/bin/env bun
// Release Engine — compatibility manifest generator.
//
//   bun tools/scripts/release/engine/compatibility.script.ts            # generate
//   bun tools/scripts/release/engine/compatibility.script.ts --check     # verify
//
// It writes `releases/compatibility.json` (what each component is, which core
// it needs, which contract/protocol/ABI versions it speaks) and the
// generated component version constants. `--check` fails when either drifts
// from the repository — that is what the validate gate calls.
//
// Tools convention §3.1 (TS+Bun).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { loadRegistry, ROOT } from './registry.helper.ts';
import { buildCompatibility, checkCompatibility, compatibilityJson } from './compatibility.service.ts';
import { versionFilePath, versionFileSource } from './version_files.service.ts';
import { nativeDependencyDrift, writeNativeDependencies } from './native_dependencies.service.ts';

const args = process.argv.slice(2);
const check = args.includes('--check');
const write = args.includes('--write-versions') || !check;

const COMPAT_FILE = 'releases/compatibility.json';

const registry = loadRegistry(ROOT);
const ledger = JSON.parse(readFileSync(join(ROOT, 'releases/state.json'), 'utf8')) as { versions: Record<string, string> };
const versions = ledger.versions;
const sdk = registry.components.ts;
const sdkManifest = sdk?.manifest;
const coreVersion = versions.core;
if (sdk && (!sdkManifest || !coreVersion)) {
	throw new Error('TypeScript native worker dependencies require a registered SDK manifest and a core version');
}


const manifest = buildCompatibility(registry, versions, ROOT);
const target = join(ROOT, COMPAT_FILE);

if (check) {
	const problems = checkCompatibility(registry, versions, ROOT, COMPAT_FILE);
	const dependencyProblem = sdkManifest && coreVersion ? nativeDependencyDrift(ROOT, sdkManifest, coreVersion) : null;
	if (dependencyProblem) problems.push({ component: 'ts', problem: dependencyProblem });
	// The generated component constants must match too.
	for (const entry of Object.values(manifest.components)) {
		const path = versionFilePath(entry);
		if (!path) continue;
		const expected = versionFileSource(entry);
		const abs = join(ROOT, path);
		if (!existsSync(abs)) {
			problems.push({ component: entry.component, problem: `${path} is missing — run the compatibility generator` });
			continue;
		}
		if (readFileSync(abs, 'utf8').trim() !== expected.trim()) {
			problems.push({ component: entry.component, problem: `${path} has drifted from the generated version constants` });
		}
	}
	if (problems.length) {
		console.error('COMPATIBILITY DRIFT:');
		for (const p of problems) console.error(`  - ${p.component}: ${p.problem}`);
		process.exit(1);
	}
	console.log(`COMPATIBILITY OK (${Object.keys(manifest.components).length} components, contract v${manifest.contractVersion}, protocol v${manifest.workerProtocolVersion}, ABI v${manifest.abiVersion})`);
	process.exit(0);
}

// Generate the manifest.
writeFileSync(target, compatibilityJson(manifest));
console.log(`wrote ${COMPAT_FILE}`);

// The generated version constants carry the manifest facts into each component.
for (const entry of Object.values(manifest.components)) {
	const path = versionFilePath(entry);
	if (!path) continue;
	const absolutePath = join(ROOT, path);
	mkdirSync(dirname(absolutePath), { recursive: true });
	writeFileSync(absolutePath, versionFileSource(entry));
	console.log(`wrote ${path}`);
}
if (sdkManifest && coreVersion) {
	writeNativeDependencies(ROOT, sdkManifest, coreVersion);
	console.log(`wrote ${sdkManifest} optionalDependencies`);
}
if (!write) console.log('(re-run with --write-versions to refresh the component constants)');
