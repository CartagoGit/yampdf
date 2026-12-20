/** Explicit private exact-candidate Python proof; it can never stand in for public PyPI installation. */
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { ROOT } from '../release/engine/git.helper.ts';
import { assertPublicProofOutput, readOfficialManifest } from './public-consumer-proof.script.ts';
import { admitPythonCandidate, proveInstalledPython, pythonProofBaseDependencies, pythonProducerInputsSha256, writePythonProof,
	type PythonProofDependencies } from './python-consumer-proof.service.ts';
import { validatePythonConsumerReceipt } from './public-consumer-receipt.service.ts';

export const PYTHON_DEFAULT_PROOF_USAGE = 'Use --candidate=DIR --tag=python/vVERSION --promotion=ORIGINAL_PR --output=ABS_NEW_CHECKPOINT_JSON [--live]; default is an inert plan';
export const pythonDefaultProofDependencies: PythonProofDependencies = {
	...pythonProofBaseDependencies, readManifest: tag => readOfficialManifest(tag, fetch),
};
export async function runPythonDefaultProof(args: string[], root = ROOT, deps = pythonDefaultProofDependencies) {
	const { values, positionals } = parseArgs({ args, options: { candidate: { type: 'string' }, tag: { type: 'string' },
		promotion: { type: 'string' }, output: { type: 'string' }, live: { type: 'boolean' }, help: { type: 'boolean' } } });
	if (values.help && args.length === 1) return { help: PYTHON_DEFAULT_PROOF_USAGE };
	if (values.help || positionals.length || !values.candidate || !values.tag?.startsWith('python/v')
		|| !/^[1-9]\d*$/u.test(values.promotion ?? '') || !Number.isSafeInteger(Number(values.promotion)) || !values.output) throw new Error(PYTHON_DEFAULT_PROOF_USAGE);
	assertPublicProofOutput(root, values.output);
	if (!values.live) return { mode: 'read-only-plan', origin: 'candidate', candidate: values.candidate, tag: values.tag,
		promotion: Number(values.promotion), output: values.output, network: { cold: 'bridge', warm: 'none' } };
	const candidate = await admitPythonCandidate({ directory: values.candidate, tag: values.tag, promotion: Number(values.promotion) }, root, deps);
	const proof = await proveInstalledPython('candidate', candidate, root, deps);
	if (proof.result === 'passed') validatePythonConsumerReceipt(proof, { kind: 'python', origin: 'candidate', version: candidate.version,
		commit: candidate.commit, archives: candidate.archives, worker: candidate.worker,
		engine: { version: candidate.enginePin.version, archiveSha256: candidate.enginePin.targets['linux-x64-glibc']!.sha256 },
		producerInputsSha256: pythonProducerInputsSha256(), workerManifestSha256: createHash('sha256').update(candidate.manifestBytes).digest('hex'), receiptSha256: candidate.receiptSha256 });
	writePythonProof(values.output, proof);
	return proof;
}
if (import.meta.main) {
	try {
		const result = await runPythonDefaultProof(process.argv.slice(2));
		console.log(JSON.stringify(result, null, 2));
		if ('result' in result && result.result !== 'passed') process.exitCode = 1;
	} catch { console.error(PYTHON_DEFAULT_PROOF_USAGE); process.exitCode = 1; }
}
