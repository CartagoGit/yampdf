#!/usr/bin/env bun
import { parseArgs } from 'node:util';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { buildSdkProof } from './preview-sdk-proof.service.ts';

const root = resolve(import.meta.dir, '../../..');
const usage = 'Usage: bun tools/scripts/package/preview-sdk-proof.script.ts --receipts=<candidate-receipts-dir> --workers=<verified-project-release-assets-dir> --engine=<managed-engine-path> --output=<new-proof-directory>';
const { values } = parseArgs({ options: {
	receipts: { type: 'string' }, workers: { type: 'string' }, engine: { type: 'string' }, output: { type: 'string' }, help: { type: 'boolean' },
} });
if (values.help) {
	console.log(`${usage}\nThe receipts directory must contain ts/, python/, and php/ subdirectories with receipt.json, provenance.json and the receipt-listed archives.\nThe worker directory must contain the exact project's worker-assets.json, worker-builds.json, SHA256SUMS, notices and native assets.\nThe output must be new and live under .cache/yampdf.`);
} else {
	if (!values.receipts || !values.workers || !values.engine || !values.output) throw new Error(usage);
	const output = resolve(values.output);
	const cacheRoot = resolve(root, '.cache/yampdf');
	const outputRelative = relative(cacheRoot, output);
	if (output === cacheRoot || outputRelative === '..' || outputRelative.startsWith(`..${sep}`) || isAbsolute(outputRelative)) {
		throw new Error('SDK proof output must be staged inside the ignored .cache/yampdf directory');
	}
	const result = await buildSdkProof({
		receipts: resolve(values.receipts), workerBundle: resolve(values.workers), enginePath: resolve(values.engine),
		output, repositoryRoot: root,
	});
	console.log(JSON.stringify({ plan: resolve(output, 'plan.json'), preview: resolve(output, 'preview-publication.json'),
		worker: result.plan.worker, engine: result.plan.engine }, null, 2));
}
