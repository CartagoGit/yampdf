#!/usr/bin/env bun
// YamPdf core build helper. Tools convention §3.1: TS+Bun.
// Builds the cdylib+staticlib+rlib and reports the artifact paths. The engine
// is NEVER downloaded here — provisioning stays with fetch-engine.script.ts.
// Usage: bun tools/scripts/rust/build.script.ts [--debug]
import { join, dirname } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { canonicalBuildOutputs, runCachedCargo } from './cargo-cache.service.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CRATE = productPaths(ROOT).core;

if (!existsSync(join(CRATE, 'Cargo.toml'))) {
	console.error('core/ missing — nothing to build');
	process.exit(1);
}
const debug = process.argv.includes('--debug');
const args = ['build', ...(debug ? [] : ['--release'])];
const profile = debug ? 'debug' : 'release';
const r = runCachedCargo({ cwd: CRATE, root: ROOT, cargoArgs: args, profile, outputs: canonicalBuildOutputs(args) });
if (r.exitCode !== 0) process.exit(r.exitCode);
const lib = join(CRATE, 'target', profile, 'libyampdf.so');
if (!existsSync(lib)) {
	console.error(`expected artifact missing: ${lib}`);
	process.exit(1);
}
console.log(`yampdf native core ready: ${lib}`);
console.log(`C header: ${join(CRATE, 'include/yampdf.h')}`);
