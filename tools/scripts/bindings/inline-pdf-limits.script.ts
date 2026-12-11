#!/usr/bin/env bun
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';

const root = join(import.meta.dir, '../../..');
const product = productPaths(root);
const schema = JSON.parse(readFileSync(join(product.core, 'contract/job.schema.json'), 'utf8'));
const limits = schema['x-yampdf-inline-pdf-limits'];
const settings = [
	['MAX_INPUTS', schema.properties.inputsBase64.maxItems],
	['MAX_DECODED_PDF_BYTES', limits.decodedPdfBytes],
	['MAX_AGGREGATE_DECODED_BYTES', limits.aggregateDecodedBytes],
] as const;
if (settings.some(([, value]) => !Number.isSafeInteger(value) || value <= 0)) {
	throw new Error('Invalid inline PDF limits in the neutral job schema');
}

const source = 'Generated from the neutral job schema by inline-pdf-limits.script.ts.';
const outputs = [
	[join(product.bindings.python, 'src/yampdf/inline_pdf_limits_constant.py'),
		`"""Necessity: standalone Python SDK limits. ${source}"""\n\n`
		+ settings.map(([key, value]) => `${key} = ${value}\n`).join('')],
	[join(product.bindings.php, 'src/InlinePdfLimitsConstant.php'),
		`<?php\ndeclare(strict_types=1);\n\nnamespace YamPdf;\n\n`
		+ `/** Necessity: standalone PHP SDK limits. ${source} */\n`
		+ 'final class InlinePdfLimitsConstant\n{\n'
		+ settings.map(([key, value]) => `    public const ${key} = ${value};\n`).join('')
		+ '}\n'],
] as const;
for (const [file, contents] of outputs) {
	const path = file;
	if (process.argv.includes('--check')) {
		if (readFileSync(path, 'utf8') !== contents) throw new Error(`Rebuild the generated inline PDF limits in ${file}`);
	} else {
		writeFileSync(path, contents);
	}
}
