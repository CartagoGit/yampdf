import { isDeepStrictEqual, parseArgs } from 'node:util';
import { nativePlatformTargets } from '../../../libs/native/platform-package.service.ts';
import { parseWorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { CANONICAL_RELEASE_REPOSITORY } from '../../../libs/package-downloads/downloads.model.ts';
import { git } from '../release/engine/git.helper.ts';
import {
	readRegistryArchiveMember, readRegistryGithub, readRegistryWorkflowArchive,
} from '../release/engine/registry-workflow-artifact.service.ts';
import { tryParseVersion } from '../release/engine/version.helper.ts';
import { readOfficialManifest } from './public-consumer-proof.script.ts';
import { consumerRecord } from './public-consumer-receipt.service.ts';
import { exactNpmReleaseIdentity, isA5PageBox } from './public-npm-native-proof.script.ts';

const commitPattern = /^[a-f0-9]{40}$/u;
const digestPattern = /^[a-f0-9]{64}$/u;
const warmPolicy = 'host-connected-sdk-offline-policy';

interface HostedAttempt {
	run: number;
	attempt: number;
	head: string;
}

type NpmIdentity = ReturnType<typeof exactNpmReleaseIdentity>;
type WorkerManifest = ReturnType<typeof parseWorkerAssetManifest>;

export function readPublicNpmJobs({ run, attempt, head }: HostedAttempt, targets: readonly string[], read = readRegistryGithub) {
	if (![run, attempt].every(value => Number.isSafeInteger(value) && value > 0) || !commitPattern.test(head)) {
		throw new Error('Invalid npm workflow attempt identity');
	}
	const endpoint = `actions/runs/${run}/attempts/${attempt}`;
	const workflow = JSON.parse(read(endpoint).toString());
	if (workflow?.id !== run || workflow.run_attempt !== attempt || workflow.head_sha !== head
		|| workflow.path !== '.github/workflows/public-npm-consumer.yml' || workflow.event !== 'workflow_dispatch'
		|| workflow.head_branch !== 'develop' || workflow.status !== 'completed' || workflow.conclusion !== 'success'
		|| workflow.repository?.full_name !== CANONICAL_RELEASE_REPOSITORY
		|| workflow.head_repository?.full_name !== CANONICAL_RELEASE_REPOSITORY) {
		throw new Error('Expected the successful canonical public npm workflow attempt');
	}
	const { total_count: totalCount, jobs } = JSON.parse(read(`${endpoint}/jobs?per_page=20`).toString());
	if (targets.length < 1 || targets.length > 20 || !Array.isArray(jobs) || jobs.length !== targets.length || totalCount !== targets.length) {
		throw new Error('Unexpected public npm workflow job inventory');
	}
	return targets.map(target => {
		const matches = jobs.filter(job => job?.name === `${target} ordinary npm consumer`);
		const job = matches[0];
		if (matches.length !== 1 || !Number.isSafeInteger(job.id) || job.id <= 0
			|| job.status !== 'completed' || job.conclusion !== 'success' || job.head_sha !== head) {
			throw new Error(`Missing exact successful public npm job for ${target}`);
		}
		return { target, url: `https://github.com/${CANONICAL_RELEASE_REPOSITORY}/actions/runs/${run}/job/${job.id}` };
	});
}

interface ReceiptExpectation {
	tag: string;
	releaseCommit: string;
	identity: NpmIdentity;
	manifest: WorkerManifest;
	browser: { version: string; sha256: string };
	target: string;
	node: string;
	oracleNode: string;
}

const isDigest = (value: unknown) => typeof value === 'string' && digestPattern.test(value);
const isMilliseconds = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export function verifyPublicNpmReceipt(value: unknown, expected: ReceiptExpectation) {
	const receipt = consumerRecord(value);
	const { target, identity, manifest } = expected;
	const worker = manifest.assets.find(asset => asset.target === target);
	const platform = nativePlatformTargets().find(item => item.id === target);
	const runtimeHost = consumerRecord(receipt.runtimeHost);
	const browser = consumerRecord(receipt.browser);
	const network = consumerRecord(receipt.network);
	const cold = consumerRecord(receipt.cold);
	const warm = consumerRecord(receipt.warm);
	const rendersMatch = [cold, warm].every(render => {
		const version = consumerRecord(render.version);
		return render.pages === 1 && Array.isArray(render.box) && isA5PageBox(render.box) && isDigest(render.sha256)
			&& isMilliseconds(render.milliseconds) && version.bindingVersion === identity.version && version.coreVersion === manifest.coreVersion;
	});
	if (receipt.kind !== 'public-npm-native-consumer' || receipt.schemaVersion !== 1 || receipt.result !== 'passed'
		|| receipt.target !== target || receipt.projectTag !== expected.tag || receipt.projectCommit !== expected.releaseCommit
		|| !isDeepStrictEqual(receipt.sdk, identity) || receipt.registry !== new URL(identity.tarball).origin
		|| receipt.importInert !== true || receipt.ownedProcessesStopped !== true || receipt.scratchRemoved !== true
		|| receipt.node !== expected.node || receipt.oracleNode !== expected.oracleNode
		|| typeof receipt.npm !== 'string' || !tryParseVersion(receipt.npm)
		|| !worker || !isDeepStrictEqual(receipt.worker, worker)
		|| !platform || runtimeHost.platform !== platform.npmOs || runtimeHost.arch !== platform.cpu
		|| typeof runtimeHost.kernelVersion !== 'string' || !runtimeHost.kernelVersion
		|| typeof runtimeHost.runnerImage !== 'string' || !runtimeHost.runnerImage
		|| browser.version !== expected.browser.version || browser.sha256 !== expected.browser.sha256
		|| !isDigest(browser.binarySha256) || !isDigest(browser.recordSha256)
		|| network.cold !== 'host-connected' || network.warm !== warmPolicy
		|| !isMilliseconds(receipt.installMilliseconds) || !rendersMatch) {
		throw new Error(`Public npm native receipt differs for ${target}`);
	}
	return {
		node: receipt.node, npm: receipt.npm, oracleNode: receipt.oracleNode, runtimeHost,
		installMilliseconds: receipt.installMilliseconds, coldMilliseconds: cold.milliseconds, warmMilliseconds: warm.milliseconds, warmPolicy,
	};
}

function annotatedMainTag(tag: string) {
	const ref = `refs/tags/${tag}`;
	if (git(['cat-file', '-t', ref]).trim() !== 'tag') throw new Error(`Expected annotated tag ${tag}`);
	const revision = git(['rev-parse', '--verify', `${ref}^{commit}`]).trim();
	git(['merge-base', '--is-ancestor', revision, 'refs/remotes/origin/main']);
	return revision;
}

async function verifyPublicNpmAttempt(tag: string, attempt: HostedAttempt) {
	const { run, head } = attempt;
	if (!tag.startsWith('v') || !tryParseVersion(tag.slice(1)) || !commitPattern.test(head)) throw new Error('Invalid release tag or workflow head');
	git(['merge-base', '--is-ancestor', head, 'refs/remotes/origin/develop']);
	const releaseCommit = annotatedMainTag(tag);
	git(['merge-base', '--is-ancestor', releaseCommit, head]);
	const identity = exactNpmReleaseIdentity(JSON.parse(git(['show', `${head}:releases/state.json`])), tag, releaseCommit);
	if (annotatedMainTag(identity.tag) !== identity.commit || annotatedMainTag(identity.workerTag) !== identity.commit) {
		throw new Error('The npm component and worker tags identify a different release');
	}
	const pins = JSON.parse(git(['show', `${identity.commit}:product/yampdf/core/toolchain/chrome-headless-shell.json`]));
	if (!pins.version || pins.revoked?.includes(pins.version)) throw new Error('The npm release lacks an active renderer pin');
	const jobs = readPublicNpmJobs(attempt, Object.keys(pins.targets).sort());
	const manifest = parseWorkerAssetManifest(JSON.parse((await readOfficialManifest(identity.workerTag, fetch)).toString()));
	if (manifest.revision !== identity.commit || manifest.releaseTag !== identity.workerTag) throw new Error('The official worker manifest identifies a different release');
	const node = `v${git(['show', `${head}:.github/.node-version`]).trim()}`;
	const oracleNode = `v${git(['show', `${head}:.github/.node-lts-version`]).trim()}`;
	const lanes = jobs.map(({ target, url }) => {
		const name = `npm-public-${target}-${run}-${attempt.attempt}`;
		const { zip, id, sha256 } = readRegistryWorkflowArchive(run, name, head);
		const receipt = JSON.parse(readRegistryArchiveMember(zip, 'public-npm-native.json').toString());
		return { target, conclusion: 'success', url, artifact: { name, id, sha256 },
			...verifyPublicNpmReceipt(receipt, { tag, releaseCommit, identity, manifest, target, node, oracleNode,
				browser: { version: pins.version, sha256: pins.targets[target].sha256 } }) };
	});
	return { kind: 'verified-public-npm-native-matrix', run, attempt: attempt.attempt, head, releaseTag: tag,
		releaseCommit, npm: identity, complete: true, lanes };
}

if (import.meta.main) {
	const { values } = parseArgs({ options: { tag: { type: 'string' }, run: { type: 'string' },
		attempt: { type: 'string' }, head: { type: 'string' } }, strict: true });
	const { tag, run, attempt, head } = values;
	if (!tag || !head || !run || !attempt || ![run, attempt].every(value => /^[1-9]\d*$/u.test(value))) {
		throw new Error('Supply --tag=PROJECT_TAG --run=RUN --attempt=ATTEMPT --head=DEVELOP_SHA');
	}
	console.log(JSON.stringify(await verifyPublicNpmAttempt(tag, { run: Number(run), attempt: Number(attempt), head }), null, 2));
}
