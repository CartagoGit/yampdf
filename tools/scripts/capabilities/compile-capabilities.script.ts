#!/usr/bin/env bun
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../../..');
const catalog = await compileCapabilityCatalog(ROOT);
const source = `${JSON.stringify(catalog, null, 2)}\n`;

if (process.argv.includes('--check')) {
	const digest = createHash('sha256').update(source).digest('hex');
	console.log(`capabilities: OK (${catalog.operations.length} operations, ${catalog.languages.length} languages, ${digest})`);
} else {
	process.stdout.write(source);
}
