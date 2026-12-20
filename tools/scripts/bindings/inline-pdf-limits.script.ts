#!/usr/bin/env bun
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';

const root = join(import.meta.dir, '../../..');
const product = productPaths(root);
const schema = JSON.parse(readFileSync(join(product.core, 'contract/job.schema.json'), 'utf8'));
const renderOperations: unknown = schema.definitions.renderOperation.enum;
if (!Array.isArray(renderOperations) || renderOperations.length === 0
	|| new Set(renderOperations).size !== renderOperations.length
	|| renderOperations.some((operation) => typeof operation !== 'string'
		|| !/^[a-z][a-zA-Z]*$/u.test(operation) || !schema.properties.operation.enum.includes(operation))) {
	throw new Error('Invalid render operations in the neutral job schema');
}
const serializedRenderOperations = renderOperations.map((operation) => `'${operation}'`).join(', ');
const limits = schema['x-yampdf-inline-pdf-limits'];
const fileMergeSettings = [
	['FILE_MERGE_DEADLINE_MS', schema.properties.deadlineMs.maximum],
	['FILE_MERGE_TRANSPORT_GRACE_MS', schema['x-yampdf-file-merge-limits'].transportGraceMs],
] as const;
const signatureLimits = schema['x-yampdf-signature-verification-limits'];
const settings = [
	['MAX_INPUTS', schema.properties.inputsBase64.maxItems],
	['MAX_DECODED_PDF_BYTES', limits.decodedPdfBytes],
	['MAX_AGGREGATE_DECODED_BYTES', limits.aggregateDecodedBytes],
] as const;
const signatureSettings = [
	['MAX_SIGNATURE_TRUST_ANCHORS', signatureLimits.trustAnchors],
	['MAX_SIGNATURE_TRUST_ANCHOR_PEM_BYTES', signatureLimits.trustAnchorPemBytes],
	['MAX_SIGNATURE_AGGREGATE_TRUST_ANCHOR_PEM_BYTES', signatureLimits.aggregateTrustAnchorPemBytes],
	['MAX_SIGNATURE_PATH_BYTES', signatureLimits.pathBytes],
] as const;
if ([...settings, ...fileMergeSettings, ...signatureSettings].some(([, value]) => !Number.isSafeInteger(value) || value <= 0)) {
	throw new Error('Invalid inline PDF limits in the neutral job schema');
}

const maxInlineRepeatCount = schema.definitions.defaultRepeatCount.maximum;
if (!Number.isSafeInteger(maxInlineRepeatCount) || maxInlineRepeatCount <= 0) {
	throw new Error('Invalid default repeat count limit in the neutral job schema');
}

const contractVersion = schema.properties.contractVersion.const;
if (!Number.isSafeInteger(contractVersion) || contractVersion < 0) {
	throw new Error('Invalid contract version in the neutral job schema');
}
const maxRequestBytes = limits.requestBytes;
if (!Number.isSafeInteger(maxRequestBytes) || maxRequestBytes <= 0) {
	throw new Error('Invalid inline request byte limit in the neutral job schema');
}
const [maxInputs, maxPdfBytes, maxAggregateBytes] = settings.map(([, value]) => value);
const workerSettings = [
	['contractVersion', 'ContractVersion', contractVersion],
	['maxInputs', 'MaxInputs', maxInputs],
	['maxPdfBytes', 'MaxPdfBytes', maxPdfBytes],
	['maxMergeBytes', 'MaxAggregateBytes', maxAggregateBytes],
	['maxRequestBytes', 'MaxRequestBytes', maxRequestBytes],
	['fileMergeDeadlineMs', 'FileMergeDeadlineMs', fileMergeSettings[0][1]],
	['fileMergeTransportGraceMs', 'FileMergeTransportGraceMs', fileMergeSettings[1][1]],
] as const;

const maxFileMergeInputs = schema.properties.filePaths.maxItems;
if (!Number.isSafeInteger(maxFileMergeInputs) || maxFileMergeInputs <= 0) {
	throw new Error('Invalid file merge path count in the neutral job schema');
}
const javaSettings = [
	['CONTRACT_VERSION', contractVersion],
	['MAX_INPUTS', maxInputs],
	['MAX_PDF_BYTES', maxPdfBytes],
	['MAX_AGGREGATE_BYTES', maxAggregateBytes],
	['MAX_REQUEST_BYTES', maxRequestBytes],
	['MAX_FILE_MERGE_INPUTS', maxFileMergeInputs],
	...fileMergeSettings,
] as const;

const goNameWidth = Math.max(...workerSettings.map(([name]) => name.length));
const source = 'Generated from the neutral job schema by inline-pdf-limits.script.ts.';
const outputs: Array<readonly [string, string]> = [
	[join(root, 'product/yampdf/bindings/ruby/lib/yampdf/inline-pdf-limits.constant.rb'),
		`# Necessity: Ruby stdlib SDK contracts. ${source} DO NOT EDIT.\nmodule YamPdf\n  module Limits\n`
		+ javaSettings.map(([key, value]) => `    ${key} = ${value}\n`).join('')
		+ `    MAX_INLINE_REPEAT_COUNT = ${maxInlineRepeatCount}\n    RENDER_OPERATIONS = [${serializedRenderOperations}].freeze\n  end\nend\n`],
	[join(root, 'product/yampdf/bindings/java/src/main/java/io/yampdf/InlinePdfLimitsConstant.java'),
		`// ${source} DO NOT EDIT.\npackage io.yampdf;\n\n`
		+ 'final class InlinePdfLimitsConstant\n{\n'
		+ javaSettings.map(([name, value]) => `    static final int ${name} = ${value};\n`).join('')
		+ '    private InlinePdfLimitsConstant() {}\n}\n'],
	[join(product.bindings.python, 'src/yampdf/inline_pdf_limits_constant.py'),
		`"""Necessity: standalone Python SDK limits. ${source}"""\n\n`
		+ [...settings, ...fileMergeSettings, ...signatureSettings].map(([key, value]) => `${key} = ${value}\n`).join('')
		+ `MAX_INLINE_REPEAT_COUNT = ${maxInlineRepeatCount}\n`
		+ `RENDER_OPERATIONS = (${serializedRenderOperations},)\n`],
	[join(product.bindings.php, 'src/InlinePdfLimitsConstant.php'),
		`<?php\ndeclare(strict_types=1);\n\nnamespace YamPdf;\n\n`
		+ `/** Necessity: standalone PHP SDK limits. ${source} */\n`
		+ 'final class InlinePdfLimitsConstant\n{\n'
		+ [...settings, ...fileMergeSettings, ...signatureSettings].map(([key, value]) => `    public const ${key} = ${value};\n`).join('')
		+ `    public const RENDER_OPERATIONS = [${serializedRenderOperations}];\n`
		+ '}\n'],
];
if (product.bindings.go) {
	outputs.push([join(product.bindings.go, 'inline_limits.go'),
		`// Code generated by inline-pdf-limits.script.ts from the neutral job schema. DO NOT EDIT.\npackage yampdf\n\nconst (\n`
		+ workerSettings.map(([name, , value]) => `\t${name.padEnd(goNameWidth)} = ${value}\n`).join('')
		+ ')\n']);
}
if (product.bindings.dotnet) {
	outputs.push([join(product.bindings.dotnet, 'src/InlinePdfLimits.g.cs'),
		`// <auto-generated/> ${source}\nnamespace YamPdf;\n\ninternal static class InlinePdfLimits\n{\n`
		+ workerSettings.map(([, name, value]) => `    public const int ${name} = ${value};\n`).join('')
		+ '}\n']);
}
for (const [file, contents] of outputs) {
	const path = file;
	if (process.argv.includes('--check')) {
		if (readFileSync(path, 'utf8') !== contents) throw new Error(`Rebuild the generated inline PDF limits in ${file}`);
	} else {
		writeFileSync(path, contents);
	}
}
