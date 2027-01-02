import { assertCertification, assertGreenChecks, assertSameTree, type CheckRecord, type Promotion, type PullRequestWorkflowRun } from '../release.script.ts';

const shaPattern = /^[a-f0-9]{40}$/u;
const candidateRefPattern = /^release\/candidate\/[a-z0-9][a-z0-9-]{0,79}$/u;

export interface FixedPromotionPin {
	readonly ref: string;
	readonly candidate: string;
	readonly tree: string;
	readonly base: string;
	readonly pushRun: number;
	readonly pushAttempt: number;
}

interface RefSnapshot {
	readonly main: string;
	readonly candidateRef: string;
}

export interface FixedPromotionObservation extends RefSnapshot {
	readonly beforeOpening: RefSnapshot;
	readonly beforeMerge: RefSnapshot;
	readonly develop: string;
	readonly competingPromotions: readonly number[];
	readonly pr: Promotion;
	readonly testedMergeResult: string;
	readonly checks: readonly (CheckRecord & { readonly runId?: number })[];
	readonly push: FixedWorkflowEvidence;
	readonly pull: FixedWorkflowEvidence;
}

interface FixedWorkflowEvidence {
	readonly run: PullRequestWorkflowRun;
	readonly artifact: {
		readonly runId: number;
		readonly attempt: number;
		readonly content: string;
	};
	readonly jobs: readonly { readonly name: string; readonly conclusion: string }[];
	readonly pullRequests?: readonly number[];
}

export interface FixedPromotionGit {
	isAncestor(ancestor: string, commit: string): boolean;
	readCommit(commit: string): { readonly tree: string; readonly parents: readonly string[] };
}

function successfulRun(evidence: FixedWorkflowEvidence, event: 'push' | 'pull_request', branch: string, head: string): boolean {
	const { run, jobs, artifact } = evidence;
	return ['ci', 'gate'].every(name => jobs.filter(job => job.name === name).length === 1
		&& jobs.some(job => job.name === name && job.conclusion === 'success'))
		&& Number.isSafeInteger(run.databaseId) && run.databaseId > 0
		&& Number.isSafeInteger(run.attempt) && run.attempt > 0
		&& artifact.runId === run.databaseId && artifact.attempt === run.attempt
		&& ['pr', 'pr.yml'].includes(run.workflowName.toLowerCase())
		&& run.event === event && run.headBranch === branch && run.headSha === head
		&& run.status === 'completed' && run.conclusion === 'success';
}

/** Rehearse exact evidence for the proposed fixed-ref route. Callers must acquire the observations independently. */
export function assertFixedPromotionEvidence(pin: FixedPromotionPin, observed: FixedPromotionObservation, git: FixedPromotionGit): void {
	const { pr, testedMergeResult, push, pull } = observed;
	if (!candidateRefPattern.test(pin.ref)
		|| ![pin.base, pin.candidate, pin.tree, observed.main, observed.develop, observed.candidateRef, testedMergeResult, pr.headRefOid].every(sha => shaPattern.test(sha))
		|| pin.candidate === pin.base) {
		throw new Error('Invalid fixed promotion identity');
	}
	for (const refs of [observed.beforeOpening, observed.beforeMerge]) {
		if (refs.candidateRef !== pin.candidate || refs.main !== pin.base) {
			throw new Error('Remote refs changed between fixed promotion checkpoints');
		}
	}
	if (observed.candidateRef !== pin.candidate || pr.headRefName !== pin.ref || pr.headRefOid !== pin.candidate || pr.baseRefName !== 'main') {
		throw new Error('Fixed candidate ref or pull request changed');
	}
	if (!Number.isSafeInteger(pr.number) || pr.number < 1 || observed.competingPromotions.length !== 0) {
		throw new Error('Expected exactly one fixed promotion');
	}
	if (pr.state === 'OPEN' ? observed.main !== pin.base
		: pr.state !== 'MERGED' || pr.mergeCommit?.oid !== observed.main) {
		throw new Error('Main or the promotion state changed');
	}
	if (!git.isAncestor(pin.base, pin.candidate) || !git.isAncestor(pin.candidate, observed.develop)) {
		throw new Error('Candidate must preserve the main base and certified develop history');
	}
	assertSameTree(pin.tree, git.readCommit(pin.candidate).tree);
	for (const result of pr.state === 'MERGED' ? [testedMergeResult, observed.main] : [testedMergeResult]) {
		const merge = git.readCommit(result);
		if (merge.parents.length !== 2 || merge.parents[0] !== pin.base || merge.parents[1] !== pin.candidate) {
			throw new Error('Exact merge parents differ from the pinned base and candidate');
		}
		assertSameTree(pin.tree, merge.tree);
	}
	if (!successfulRun(push, 'push', 'develop', pin.candidate) || push.run.databaseId !== pin.pushRun || push.run.attempt !== pin.pushAttempt) {
		throw new Error('Missing exact successful develop push certification');
	}
	assertCertification(push.artifact.content, pin.candidate);
	if (!successfulRun(pull, 'pull_request', pin.ref, pin.candidate)
		|| pull.run.databaseId === push.run.databaseId || !pull.pullRequests?.includes(pr.number)) {
		throw new Error('Missing exact successful fixed promotion PR certification');
	}
	assertGreenChecks(observed.checks);
	if (!['ci', 'gate'].every(name => observed.checks.filter(check => check.name === name).length === 1
		&& observed.checks.some(check => check.name === name && check.runId === pull.run.databaseId))) {
		throw new Error('Protected checks must link to the exact fixed promotion PR run');
	}
	assertCertification(pull.artifact.content, testedMergeResult);
}
