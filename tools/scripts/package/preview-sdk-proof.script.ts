#!/usr/bin/env bun
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { writeFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { git, readFile as readRevisionFile } from '../release/engine/git.helper.ts';
import { tryParseVersion } from '../release/engine/version.helper.ts';
import { previewSdkComponentsAt, verifyPreviewProjectRehearsal } from './preview-project-rehearsal.service.ts';
import {
	canRetainPreviewSdkProof, fingerprintPreviewSdkProof, isSuccessfulPreviewSdkProof, maxPreviewJUnitBytes, parsePreviewJUnit,
	type PreviewSdkProofInputs, type PreviewSdkProofReceipt, type PreviewSdkProofResult,
} from './preview-sdk-proof-gate.service.ts';
import { buildSdkProof, findPreviewWorkerReuse, projectRetainedPreviewWorkers } from './preview-sdk-proof.service.ts';

const root = resolve(import.meta.dir, '../../..');
const usage = 'Usage: bun tools/scripts/package/preview-sdk-proof.script.ts --receipts=<candidate-receipts-dir> --workers=<verified-project-release-assets-dir> --engine=<managed-engine-path> --output=<new-proof-directory> [--project-tag=<tag> --promotion-pr=<number>]';
const localScope = 'local-package-rehearsal-no-hosted-run';
const { values } = parseArgs({ options: {
	receipts: { type: 'string' }, workers: { type: 'string' }, engine: { type: 'string' }, output: { type: 'string' }, help: { type: 'boolean' },
	'project-tag': { type: 'string' }, 'promotion-pr': { type: 'string' }, 'find-worker-reuse': { type: 'boolean' },
	'project-retained-workers': { type: 'boolean' }, 'retained-worker-receipt': { type: 'string' },
	'fingerprint-commit': { type: 'string' }, 'record-junit': { type: 'string' }, 'local-evidence': { type: 'boolean' },
	'check-evidence': { type: 'string' }, 'expected-digest': { type: 'string' },
	'expected-commit': { type: 'string' }, 'expected-run': { type: 'string' },
	'expected-rehearsal': { type: 'string' },
} });
function proofDirectory(output: string): string {
	const resolved = resolve(output);
	const cache = resolve(root, '.cache/yampdf');
	const child = relative(cache, resolved);
	if (!child || child === '..' || child.startsWith(`..${sep}`) || isAbsolute(child)) {
		throw new Error('SDK proof output must be staged inside the ignored .cache/yampdf directory');
	}
	return resolved;
}

async function recordRun(output: string, report: string, localEvidence: boolean): Promise<void> {
	const directory = proofDirectory(output);
	const proof = await Bun.file(resolve(directory, 'project-rehearsal.json')).json() as PreviewSdkProofInputs & {
		worker: { sha256: string };
		installations: Record<string, { archive: { sha256: string }; dotnet?: {
			archiveSha256: string; launcherSha256: string; toolboxImageId: string;
		} }>;
		engine?: { sha256: string };
		evidenceScope?: string;
		previewSource?: string;
	};
	if ((!localEvidence && proof.evidenceScope !== undefined) || (localEvidence && proof.evidenceScope !== localScope)) {
		throw new Error('The rehearsal evidence scope does not match the requested recorder mode');
	}
	const junit = Bun.file(report);
	if (!junit.size || junit.size > maxPreviewJUnitBytes) throw new Error('Expected the bounded Bun JUnit report');
	const junitBytes = Buffer.from(await junit.slice(0, maxPreviewJUnitBytes + 1).arrayBuffer());
	const { tests, requiredCasesPassed } = parsePreviewJUnit(junitBytes, Boolean(proof.versions.dotnet));
	let dotnetExecutionSha256: string | undefined;
	if (proof.versions.dotnet) {
		const installation = proof.installations.dotnet;
		const verified = Bun.file(resolve(directory, 'dotnet-execution.json'));
		if (!requiredCasesPassed || !installation?.dotnet || !verified.size || verified.size > 64 * 1024) {
			throw new Error('Expected executed .NET worker and browser evidence');
		}
		const executionBytes = Buffer.from(await verified.arrayBuffer());
		const execution = JSON.parse(executionBytes.toString('utf8')) as { binding?: string; sdkVersion?: string; runtimeVersion?: string;
			sdkRevision?: string; archiveSha256?: string; launcherSha256?: string; toolboxImageId?: string;
			jobSha256?: string; pdfSha256?: string; worker?: { sha256?: string }; engine?: { sha256?: string } };
		if (execution.binding !== 'dotnet' || execution.sdkVersion !== proof.versions.dotnet || execution.sdkRevision !== proof.commit
			|| !execution.runtimeVersion?.startsWith('10.') || execution.archiveSha256 !== installation.archive.sha256
			|| execution.launcherSha256 !== installation.dotnet.launcherSha256 || execution.toolboxImageId !== installation.dotnet.toolboxImageId
			|| execution.worker?.sha256 !== proof.worker.sha256 || !proof.engine || execution.engine?.sha256 !== proof.engine.sha256
			|| !/^[a-f0-9]{64}$/u.test(execution.jobSha256 ?? '') || !/^[a-f0-9]{64}$/u.test(execution.pdfSha256 ?? '')) {
			throw new Error('Expected exact installed .NET render provenance in the packaged proof');
		}
		dotnetExecutionSha256 = createHash('sha256').update(executionBytes).digest('hex');
	}
	const result: PreviewSdkProofResult = {
		commit: proof.commit,
		inputDigest: fingerprintPreviewSdkProof(proof, root),
		workerDigest: proof.worker.sha256,
		archives: {
			ts: proof.installations.ts!.archive.sha256,
			python: proof.installations.python!.archive.sha256,
			php: proof.installations.php!.archive.sha256,
			...(proof.versions.dotnet ? { dotnet: proof.installations.dotnet!.archive.sha256 } : {}),
		},
		tests,
	};
	if (!isSuccessfulPreviewSdkProof(result)) {
		throw new Error('Expected successful package-specific JUnit evidence and certified archive identities');
	}
	if (localEvidence) {
		const previewCommit = proof.previewSource;
		if (typeof previewCommit !== 'string' || !/^[a-f0-9]{40}$/u.test(previewCommit)
			|| git(['rev-parse', '--verify', `${previewCommit}^{commit}`], root).trim() !== previewCommit) {
			throw new Error('Local evidence requires the exact tested Preview commit');
		}
		await writeFile(resolve(directory, 'local-proof-evidence.json'), `${JSON.stringify({
			kind: 'local-preview-sdk-rehearsal',
			...result,
			previewCommit,
			previewInputDigest: fingerprintPreviewSdkProof({ commit: previewCommit, versions: proof.versions }, root),
			junitSha256: createHash('sha256').update(junitBytes).digest('hex'),
			...(dotnetExecutionSha256 && { dotnetExecutionSha256 }),
		}, null, 2)}\n`, { flag: 'wx' });
		return;
	}
	const receipt: PreviewSdkProofReceipt = {
		...result,
		workflowRunId: Number(process.env.GITHUB_RUN_ID),
		expiresAt: Date.now() + 14 * 24 * 60 * 60 * 1000,
		result: 'success',
	};
	if (!canRetainPreviewSdkProof(receipt, receipt, Date.now())) {
		throw new Error('Expected successful package-specific JUnit evidence and certified archive identities');
	}
	await writeFile(resolve(directory, 'proof-receipt.json'), `${JSON.stringify({
		...receipt,
		runner: { os: process.env.ImageOS, imageVersion: process.env.ImageVersion, platform: process.platform, architecture: process.arch },
	}, null, 2)}\n`, { flag: 'wx' });
}

if (values['local-evidence'] && values['record-junit'] === undefined) {
	throw new Error('Local evidence requires --record-junit');
}
if (values.help) {
	console.log(`${usage}\nThe receipts directory must contain a receipt.json and its listed archives for every SDK required by the candidate revision. Registry-candidate mode also requires each provenance.json.\nThe worker directory must contain the exact project's worker-assets.json, worker-builds.json, SHA256SUMS, notices and native assets.\nThe optional project tag and promotion PR enable local rehearsal from verified receipts prepared on the exact project revision. This mode does not produce registry provenance.\nThe output must be new and live under .cache/yampdf.\nUse --find-worker-reuse with a certified project tag and promotion to stage a retained worker bundle and print its original build identity, or null when no run qualifies.\nUse --fingerprint-commit=<sha> to identify the relevant inputs without preparing any packages.\nAdd --local-evidence to --record-junit to write local-proof-evidence.json without issuing a hosted receipt.`);
} else if (values['find-worker-reuse']) {
	const { 'project-tag': tag, 'promotion-pr': pullRequest, output } = values;
	if (!tag || !pullRequest || !/^[1-9]\d*$/u.test(pullRequest) || !output) {
		throw new Error('Finding retained workers requires a project tag, promotion number and new output directory');
	}
	const retained = await findPreviewWorkerReuse({ tag, pullRequest: Number(pullRequest) }, proofDirectory(output), root);
	console.log(JSON.stringify(retained ?? null, null, 2));
} else if (values['project-retained-workers']) {
	const { 'project-tag': tag, 'promotion-pr': pullRequest, 'retained-worker-receipt': receipt, workers, output } = values;
	if (!tag || !pullRequest || !/^[1-9]\d*$/u.test(pullRequest) || !receipt || !workers || !output) throw new Error(usage);
	const current = verifyPreviewProjectRehearsal({ tag, pullRequest: Number(pullRequest) }, root);
	await projectRetainedPreviewWorkers(resolve(workers), resolve(receipt), current, proofDirectory(output), root);
} else if (values['check-evidence'] !== undefined) {
	const receiptFile = Bun.file(values['check-evidence']);
	if (!receiptFile.size || receiptFile.size > 64 * 1024) throw new Error('Expected a bounded Preview proof receipt');
	const receipt = await receiptFile.json() as PreviewSdkProofReceipt;
	const rehearsalPath = values['expected-rehearsal'];
	if (!rehearsalPath) throw new Error('Checking retained evidence requires the independently recorded project rehearsal');
	const rehearsalFile = Bun.file(rehearsalPath);
	if (!rehearsalFile.size || rehearsalFile.size > 64 * 1024) throw new Error('Expected a bounded project rehearsal');
	const rehearsal = await rehearsalFile.json() as PreviewSdkProofInputs & {
		worker: { sha256: string };
		installations: Record<string, { archive: { sha256: string } }>;
		evidenceScope?: string;
	};
	const current = {
		inputDigest: values['expected-digest'] ?? '',
		workerDigest: rehearsal.worker.sha256,
		archives: {
			ts: rehearsal.installations.ts?.archive.sha256 ?? '',
			python: rehearsal.installations.python?.archive.sha256 ?? '',
			php: rehearsal.installations.php?.archive.sha256 ?? '',
			...(rehearsal.versions.dotnet ? { dotnet: rehearsal.installations.dotnet?.archive.sha256 ?? '' } : {}),
		},
	};
	if (rehearsal.evidenceScope !== undefined
		|| receipt.commit !== values['expected-commit'] || rehearsal.commit !== values['expected-commit']
		|| fingerprintPreviewSdkProof(rehearsal, root) !== values['expected-digest']
		|| receipt.workflowRunId !== Number(values['expected-run'])
		|| !canRetainPreviewSdkProof(current, receipt, Date.now())) {
		throw new Error('The previous workflow receipt cannot certify the current Preview proof inputs');
	}
	console.log(receipt.workflowRunId);
} else if (values['record-junit'] !== undefined) {
	if (!values.output) throw new Error('Recording JUnit requires the prepared --output directory');
	await recordRun(values.output, values['record-junit'], values['local-evidence'] ?? false);
} else if (values['fingerprint-commit'] !== undefined) {
	const commit = values['fingerprint-commit'];
	if (!/^[a-f0-9]{40}$/u.test(commit)) throw new Error('Packaged Preview proof requires a full certified commit SHA');
	const ledger = JSON.parse(readRevisionFile(commit, 'releases/state.json', root) ?? '{}') as {
		versions?: Record<string, unknown>;
	};
	const versions = Object.fromEntries(previewSdkComponentsAt(commit, root).map((component) => {
		const version = ledger.versions?.[component];
		if (typeof version !== 'string' || !tryParseVersion(version)) throw new Error(`The release ledger lacks an issued version for ${component}`);
		return [component, version];
	})) as PreviewSdkProofInputs['versions'];
	console.log(fingerprintPreviewSdkProof({ commit, versions }, root));
} else {
	if (!values.receipts || !values.workers || !values.engine || !values.output) throw new Error(usage);
	const tag = values['project-tag'];
	const pullRequest = values['promotion-pr'];
	if ((tag === undefined) !== (pullRequest === undefined) || (pullRequest !== undefined && !/^[1-9]\d*$/u.test(pullRequest))) {
		throw new Error('Project rehearsal requires both --project-tag and a numeric --promotion-pr');
	}
	const output = proofDirectory(values.output);
	const result = await buildSdkProof({
		receipts: resolve(values.receipts), workerBundle: resolve(values.workers), enginePath: resolve(values.engine),
		output, repositoryRoot: root,
		...(values['retained-worker-receipt'] && { retainedWorkerReceipt: resolve(values['retained-worker-receipt']) }),
		...(tag !== undefined && { projectRelease: { tag, pullRequest: Number(pullRequest) } }),
	});
	console.log(JSON.stringify({ plan: resolve(output, 'plan.json'), preview: resolve(output, 'preview-publication.json'),
		worker: result.plan.worker, engine: result.plan.engine }, null, 2));
}
