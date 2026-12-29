/** Admit read-only native qualification once the public npm receipt has landed. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { verifyRecordedNpmProject } from './public-npm-native-proof.script.ts';

const ledgerPath = 'releases/state.json';
const revisionPattern = /^[a-f0-9]{40}$/u;
const digestPattern = /^[a-f0-9]{64}$/u;

interface NpmReceipt {
	version?: string;
	commit?: string;
	projectTag?: string;
	publicDefaultConsumer?: {
		version?: string;
		commit?: string;
		sha256?: string;
		protocol?: string;
	};
}
interface PublicationLedger {
	lastRelease?: { tag?: string; revision?: string };
	publicationReceipts?: { ts?: NpmReceipt };
}

function qualifiedReceipt(receipt: NpmReceipt | undefined): receipt is NpmReceipt & {
	version: string;
	commit: string;
	projectTag: string;
} {
	const proof = receipt?.publicDefaultConsumer;
	return typeof receipt?.version === 'string' && typeof receipt.commit === 'string'
		&& typeof receipt.projectTag === 'string' && proof !== undefined && proof.version === receipt.version
		&& proof.commit === receipt.commit
		&& (proof.protocol === 'public-installed-default-render-v1' || proof.protocol === 'public-consumer-checkpoint-v1')
		&& typeof proof.sha256 === 'string' && digestPattern.test(proof.sha256);
}

export function newPublicNpmRelease(before: PublicationLedger, after: PublicationLedger): string | undefined {
	const current = after.publicationReceipts?.ts;
	const release = after.lastRelease;
	if (!release || !qualifiedReceipt(current) || current.projectTag !== release.tag
		|| current.commit !== release.revision) return;
	const previous = before.publicationReceipts?.ts;
	if (qualifiedReceipt(previous) && current.version === previous.version
		&& current.commit === previous.commit && current.projectTag === previous.projectTag) return;
	return current.projectTag;
}

export function manualPublicNpmRelease(current: PublicationLedger, requestedTag: string | undefined): string {
	if (!requestedTag || requestedTag !== current.lastRelease?.tag || !qualifiedReceipt(current.publicationReceipts?.ts)) {
		throw new Error('The requested project release lacks a verified public npm consumer receipt');
	}
	return requestedTag;
}

if (import.meta.main) {
	const current = JSON.parse(readFileSync(join(ROOT, ledgerPath), 'utf8')) as PublicationLedger;
	let releaseTag: string | undefined;
	if (process.env.GITHUB_EVENT_NAME === 'push') {
		const previousRevision = process.env.PREVIOUS_REVISION ?? '';
		if (!revisionPattern.test(previousRevision)) throw new Error('Expected the immutable pre-push revision');
		if (previousRevision === '0'.repeat(40)) process.exit(0);
		const before = JSON.parse(git(['show', `${previousRevision}:${ledgerPath}`])) as PublicationLedger;
		releaseTag = newPublicNpmRelease(before, current);
	} else if (process.env.GITHUB_EVENT_NAME === 'workflow_dispatch') {
		releaseTag = manualPublicNpmRelease(current, process.env.REQUESTED_RELEASE);
	} else {
		throw new Error('Expected a develop push or an explicit project release');
	}
	if (releaseTag) {
		verifyRecordedNpmProject(releaseTag, current);
		console.log(releaseTag);
	}
}
