import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import policy from '../../../product/yampdf/core/toolchain/worker-environment.json';
import { productPaths } from '../../../libs/native/product-path.helper.ts';

const root = resolve(import.meta.dir, '../../..');
const { bindings } = productPaths(root);
const workerKeys = [...policy.platform, ...policy.worker];
const keys = [...workerKeys, ...policy.provisioner, ...policy.development, ...policy.temporaryOverrides, policy.signing.key];
if (!keys.every((key) => /^[A-Za-z_][A-Za-z0-9_]*$/u.test(key)) || policy.signing.operation !== 'signPdf') {
	throw new Error('Invalid core worker environment policy');
}
const pythonTuple = (keys: readonly string[]): string => `(\n${keys.map((key) => `    ${JSON.stringify(key)},`).join('\n')}\n)`;
const phpArray = (keys: readonly string[]): string => `[\n${keys.map((key) => `        '${key}',`).join('\n')}\n    ]`;
const source = 'Generated from the core worker environment policy by worker-environment.script.ts.';
const python = `"""Necessity: standalone SDK worker controls. ${source}"""\n\n`
	+ `WORKER_KEYS = ${pythonTuple(workerKeys)}\nDEVELOPMENT_KEYS = ${pythonTuple(policy.development)}\n`
	+ `SIGNING_KEY = ${JSON.stringify(policy.signing.key)}\nSIGNING_OPERATION = ${JSON.stringify(policy.signing.operation)}\n`;
const php = `<?php\ndeclare(strict_types=1);\n\nnamespace YamPdf;\n\n`
	+ `/** Necessity: standalone SDK worker controls. ${source} */\nfinal class WorkerEnvironmentConstant\n{\n`
	+ `    public const WORKER_KEYS = ${phpArray(workerKeys)};\n    public const DEVELOPMENT_KEYS = ${phpArray(policy.development)};\n`
	+ `    public const SIGNING_KEY = '${policy.signing.key}';\n    public const SIGNING_OPERATION = '${policy.signing.operation}';\n}\n`;
for (const [file, contents] of [
	[join(bindings.python, 'src/yampdf/worker_environment_constant.py'), python],
	[join(bindings.php, 'src/WorkerEnvironmentConstant.php'), php],
] as const) {
	if (process.argv.includes('--check')) {
		if (readFileSync(file, 'utf8') !== contents) throw new Error(`Rebuild the generated worker environment in ${file}`);
	} else {
		writeFileSync(file, contents);
	}
}
