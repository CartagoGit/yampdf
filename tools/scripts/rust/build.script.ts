#!/usr/bin/env bun
// YamPdf core build helper. Tools convention §3.1: TS+Bun.
// Builds the cdylib+staticlib+rlib and reports the artifact paths. The engine
// is NEVER downloaded here — provisioning stays with fetch-engine.script.ts.
// Usage: bun tools/scripts/rust/build.script.ts [--debug]
import { join, dirname } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cargoLibraryName, runLocalCargo } from './cargo-cache.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CRATE = productPaths(ROOT).core;

if (!existsSync(join(CRATE, 'Cargo.toml'))) {
	console.error('core/ missing — nothing to build');
	process.exit(1);
}
const profile = process.argv.includes('--debug') ? 'debug' : 'release';
const result = runLocalCargo(ROOT, 'build', profile);
if (result.status !== 0) process.exit(result.status);
const lib = join(CRATE, 'target', profile, cargoLibraryName());
if (!existsSync(lib)) {
	console.error(`expected artifact missing: ${lib}`);
	process.exit(1);
}
console.log(`yampdf native core ready: ${lib}`);
console.log(`C header: ${join(CRATE, 'include/yampdf.h')}`);
