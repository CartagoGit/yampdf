import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { parseArgs } from 'node:util';
import { openRepositoryFixture } from '../../cache/repository-cache.service.ts';
import { checkRecordedPublicDistribution, planPublicDistribution, provePublicDistribution } from '../../package/public-distribution-matrix.script.ts';
import { assertPublicProofOutput } from '../../package/public-consumer-proof.script.ts';
import { alphaDocumentationPath, alphaSourceDocumentation, distributionEvidenceKey, missingAlphaBootstrapLanes, projectAlphaDistributionEvidence, releaseLifecycleStage, type AlphaDistributionEvidence } from './alpha-distribution-gate.service.ts';
import { observeAlphaPublicDocumentation } from './alpha-public-documentation.service.ts';
import { git, readFile, resolveRevision, ROOT } from './git.helper.ts';
import { lifecycleStageAt } from './lifecycle.helper.ts';
import { loadTargetRegistry } from './registry.helper.ts';

const usage = 'Usage: record-alpha-distribution.script.ts --tag=vPROJECT_VERSION [--inspect-documentation | --live --output=ABS_NEW_MATRIX_FILE [--python-candidate=DIR] [--java-candidate=DIR] [--record]]';
const ledgerPath = 'releases/state.json';
type Plan = ReturnType<typeof planPublicDistribution>;
type DistributionRun = Awaited<ReturnType<typeof provePublicDistribution>>;
type Ledger = {
	publicationReceipts?: Record<string, Record<string, unknown>>;
};

function committedLedger(plan: Plan, root: string): { bytes: string; state: Ledger } {
	const bytes = readFile(plan.ledgerCommit, ledgerPath, root);
	if (bytes === null) throw new Error('Committed release ledger is missing');
	return { bytes, state: JSON.parse(bytes) };
}

/** Write only admission evidence after the exact committed ledger and all public checks agree. */
export function updateDistributionEvidenceLedger(plan: Plan, evidence: AlphaDistributionEvidence, root = ROOT): boolean {
	if (resolveRevision('HEAD', root) !== plan.ledgerCommit) throw new Error('Release ledger commit changed while observing public distribution');
	if (evidence.releaseTag !== plan.release.tag || evidence.releaseCommit !== plan.release.commit) {
		throw new Error('Admission evidence identifies a different release');
	}
	const evidenceKey = distributionEvidenceKey(releaseLifecycleStage(plan.release.commit, plan.release.version, root));
	if (!evidenceKey) throw new Error('Admission evidence requires a pre-alpha, alpha, or beta release');
	const { bytes, state } = committedLedger(plan, root);
	const next = `${JSON.stringify({ ...state, [evidenceKey]: evidence }, null, 2)}\n`;
	const path = join(root, ledgerPath);
	const lockDirectory = join(root, '.cache', 'yampdf', 'locks');
	mkdirSync(lockDirectory, { recursive: true });
	const lock = join(lockDirectory, 'record-alpha-distribution.lock');
	const descriptor = openSync(lock, 'wx', 0o600);
	try {
		writeFileSync(descriptor, `${process.pid}\n`);
		const current = readFileSync(path, 'utf8');
		if (current === next) return false;
		if (current !== bytes) throw new Error('Working release ledger differs from the verified committed ledger');
		const pending = mkdtempSync(join(dirname(path), '.record-alpha-'));
		try {
			const temporary = join(pending, 'state.json');
			writeFileSync(temporary, next);
			if (readFileSync(path, 'utf8') !== bytes || resolveRevision('HEAD', root) !== plan.ledgerCommit) {
				throw new Error('Release ledger changed before the evidence could be recorded');
			}
			renameSync(temporary, path);
		} finally { rmSync(pending, { recursive: true, force: true }); }
		return true;
	} finally {
		closeSync(descriptor);
		rmSync(lock);
	}
}

type ObserveDocumentation = typeof observeAlphaPublicDocumentation;
type DocumentationObservation = Awaited<ReturnType<ObserveDocumentation>>;

export async function inspectAlphaDocumentation(
	plan: Plan, root = ROOT, run?: DistributionRun, observe: ObserveDocumentation = observeAlphaPublicDocumentation,
	options: { deferNative?: boolean; alreadyVerified?: ReadonlyMap<string, DocumentationObservation> } = {},
) {
	const { state } = committedLedger(plan, root);
	const expected = alphaSourceDocumentation(plan, plan.ledgerCommit, root);
	const scratch = openRepositoryFixture(root);
	const pendingBootstrap = missingAlphaBootstrapLanes(plan);
	const observeLane = async (lane: Plan['lanes'][number]) => {
		if (lane.registry === 'native-archive' && options.deferNative) {
			return { id: lane.id, status: 'pending-native-proof' as const };
		}
		const verified = options.alreadyVerified?.get(lane.id);
		if (verified && verified.sourceSha256 === expected[lane.id]) return { id: lane.id, status: 'verified' as const, observation: verified };
		const observedLane = run?.lanes.find(({ id }) => id === lane.id);
		if (lane.availability !== 'verified-publication' && observedLane?.availability !== 'verified-publication') {
			return { id: lane.id, status: 'pending-publication' as const };
		}
		let directory: string | undefined;
		try {
			const catalog = loadTargetRegistry(lane.componentCommit, root).components;
			const definition = catalog[lane.registry === 'native-archive' ? 'core' : lane.id];
			const documentationPath = alphaDocumentationPath(lane.id, catalog);
			const sourceDocumentation = readFile(lane.componentCommit, documentationPath, root);
			if (!definition || sourceDocumentation === null) throw new Error('Tagged SDK documentation is unavailable');
			const proof = observedLane && 'proof' in observedLane ? observedLane.proof as Record<string, unknown> : undefined;
			directory = mkdtempSync(join(scratch.path, 'documentation-'));
			const observation = await observe({
				...lane, documentationPath, sourceDocumentation, sdkPath: definition.path,
				declaresPackageReadme: definition.packageReadme !== undefined,
				receipt: state.publicationReceipts?.[lane.id] ?? {},
				nativeProof: typeof proof?.archiveUrl === 'string' ? { archiveUrl: proof.archiveUrl, archive: proof.archive }
					: !run && lane.nativeArchive && lane.installation ? { archiveUrl: lane.installation.url, archive: lane.nativeArchive } : undefined,
			}, directory);
			if (observation.sourceSha256 !== expected[lane.id]) {
				throw new Error('Published documentation identifies an older SDK README or packaging guide');
			}
			return { id: lane.id, status: 'verified' as const, observation };
		} catch (error) {
			return { id: lane.id, status: 'failed' as const,
				reason: error instanceof Error ? error.message.split('\n')[0] : 'Public documentation observation failed' };
		} finally {
			if (directory) rmSync(directory, { recursive: true, force: true });
		}
	};
	const lanes: Awaited<ReturnType<typeof observeLane>>[] = [];
	try {
		// Limit simultaneous archive buffers and subprocesses. Preserve catalog order even if one registry is slower.
		const concurrentObservations = 2;
		for (let offset = 0; offset < plan.lanes.length; offset += concurrentObservations) {
			lanes.push(...await Promise.all(plan.lanes.slice(offset, offset + concurrentObservations).map(observeLane)));
		}
	} finally { scratch.dispose(); }
	return { kind: 'alpha-public-documentation-observation', release: plan.release, ledgerCommit: plan.ledgerCommit,
		complete: pendingBootstrap.length === 0 && lanes.every(lane => lane.status === 'verified'), pendingBootstrap, lanes };
}

export async function runAlphaEvidence(
	args: readonly string[], root = ROOT, planDistribution = planPublicDistribution, proveDistribution = provePublicDistribution,
	observeDocumentation = observeAlphaPublicDocumentation,
) {
	const { values, positionals } = parseArgs({ args: [...args], options: { tag: { type: 'string' }, help: { type: 'boolean' },
		'inspect-documentation': { type: 'boolean' }, live: { type: 'boolean' }, output: { type: 'string' }, record: { type: 'boolean' },
		'python-candidate': { type: 'string' }, 'java-candidate': { type: 'string' } } });
	if (values.help && args.length === 1) return { help: usage };
	if (values.help || positionals.length || !values.tag?.startsWith('v')) throw new Error(usage);
	const candidates = { pythonCandidate: values['python-candidate'], javaCandidate: values['java-candidate'] };
	if (Object.values(candidates).some(path => path !== undefined && !isAbsolute(path))) throw new Error('Candidate paths must be absolute');
	if (values.live && (!values.output || !isAbsolute(values.output) || values['inspect-documentation'])
		|| !values.live && (values.output || values.record || candidates.pythonCandidate || candidates.javaCandidate)) throw new Error(usage);
	const plan = planDistribution(values.tag, root);
	const stage = releaseLifecycleStage(plan.release.commit, plan.release.version, root);
	if (!distributionEvidenceKey(stage) || lifecycleStageAt(plan.ledgerCommit, root) !== stage) {
		throw new Error('Admission evidence requires the current recorded pre-alpha, alpha, or beta release');
	}
	if (!values.live) return values['inspect-documentation']
		? inspectAlphaDocumentation(plan, root, undefined, observeDocumentation)
		: { kind: 'alpha-distribution-plan', release: plan.release, ledgerCommit: plan.ledgerCommit, pendingBootstrap: missingAlphaBootstrapLanes(plan), lanes: plan.lanes };
	if (values.record) {
		const branch = git(['branch', '--show-current'], root).trim();
		if (!branch.startsWith('wip/')) throw new Error('Record admission evidence in an owned DelendAI worktree');
	}
	if (plan.lanes.some(lane => lane.availability === 'pending-publication') || missingAlphaBootstrapLanes(plan).length > 0) {
		throw new Error('Current release lacks qualified registry receipts for all required ecosystems');
	}
	const requiredCandidates = [
		['python', '--python-candidate', candidates.pythonCandidate],
		['java', '--java-candidate', candidates.javaCandidate],
	] as const;
	const missing = requiredCandidates.filter(([id, , candidate]) =>
		!candidate && plan.lanes.some(lane => lane.id === id && lane.availability === 'verified-publication'));
	if (missing.length) throw new Error(`Provide the exact prepared artifacts with ${missing.map(([, flag]) => flag).join(' and ')} before starting public consumer checks`);
	assertPublicProofOutput(root, values.output!);
	const preflight = await inspectAlphaDocumentation(plan, root, undefined, observeDocumentation, { deferNative: true });
	if (preflight.lanes.some(lane => lane.status === 'failed' || lane.status === 'pending-publication')) {
		return { ...preflight, matrix: null, ledgerUpdated: false };
	}
	if (resolveRevision('HEAD', root) !== plan.ledgerCommit) throw new Error('Release ledger commit changed during public documentation preflight');
	const run = await proveDistribution(values.tag, { output: values.output!, ...candidates }, root);
	if (run.ledgerCommit !== plan.ledgerCommit) throw new Error('Public consumer matrix used a different release ledger commit');
	checkRecordedPublicDistribution(run, root);
	const alreadyVerified = new Map(preflight.lanes.flatMap(lane => lane.status === 'verified' ? [[lane.id, lane.observation] as const] : []));
	const documentation = preflight.complete ? preflight
		: await inspectAlphaDocumentation(plan, root, run, observeDocumentation, { alreadyVerified });
	if (!documentation.complete) return { ...documentation, matrix: values.output, ledgerUpdated: false };
	const observations = Object.fromEntries(documentation.lanes.flatMap(lane => lane.status === 'verified' ? [[lane.id, lane.observation]] : []));
	const evidence = projectAlphaDistributionEvidence(plan, run, alphaSourceDocumentation(plan, plan.ledgerCommit, root), observations, root);
	return { ...documentation, matrix: values.output, evidence,
		ledgerUpdated: values.record === true && updateDistributionEvidenceLedger(plan, evidence, root) };
}

if (import.meta.main) {
	try {
		const result = await runAlphaEvidence(process.argv.slice(2));
		console.log(JSON.stringify(result, null, 2));
		if ('complete' in result && !result.complete) process.exitCode = 1;
	} catch (error) {
		console.error(error instanceof Error ? error.message : usage);
		process.exitCode = 1;
	}
}
