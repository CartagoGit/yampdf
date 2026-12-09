#!/usr/bin/env bun
// YamPdf core build helper. Tools convention §3.1: TS+Bun.
// Builds the cdylib+staticlib+rlib and reports the artifact paths. The engine
// is NEVER downloaded here — provisioning stays with fetch-engine.script.ts.
// Usage: bun tools/scripts/rust/build.script.ts [--debug]
//
// The compiler is the ONE the project pins: the host cargo when the machine
// has one, otherwise the SAME build inside the ONE toolbox image. The output
// says which of the two produced the artifacts — a build never pretends to
// have run a toolchain the machine does not have.
import { join, dirname } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildWith, resolveToolchain } from './native-toolchain.helper.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CRATE = join(ROOT, 'core');

if (!existsSync(join(CRATE, 'Cargo.toml'))) {
	console.error('core/ missing — nothing to build');
	process.exit(1);
}
const debug = process.argv.includes('--debug');
const args = ['build', ...(debug ? [] : ['--release'])];
const toolchain = resolveToolchain();
const status = buildWith(toolchain, args);
if (status !== 0) process.exit(status);
const profile = debug ? 'debug' : 'release';
const lib = join(CRATE, 'target', profile, 'libyampdf.so');
if (!existsSync(lib)) {
	console.error(`expected artifact missing: ${lib}`);
	process.exit(1);
}
console.log(`yampdf native core ready: ${lib}`);
console.log(`built with: ${toolchain.describe()}`);
console.log(`C header: ${join(CRATE, 'include/yampdf.h')}`);