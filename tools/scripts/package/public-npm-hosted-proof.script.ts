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
import { parseUbuntuSandboxInstallation, type UbuntuSandboxExpectation } from './ubuntu-system-sandbox-evidence.service.ts';

const commitPattern = /^[a-f0-9]{40}$/u;
const digestPattern = /^[a-f0-9]{64}$/u;
const warmPolicy = 'host-connected-sdk-offline-policy';
const ordinaryWorkflow = '.github/workflows/public-npm-consumer.yml';
const admissionJob = 'admit-public-receipt';
const sandboxWorkflow = '.github/workflows/ubuntu-system-sandbox-proof.yml';

interface HostedAttempt {
	run: number;
	attempt: number;
	head: string;
}

type NpmIdentity = ReturnType<typeof exactNpmReleaseIdentity>;
type WorkerManifest = ReturnType<typeof parseWorkerAssetManifest>;

type NpmWorkflowShape = 'legacy' | 'receipt-admission' | 'ubuntu-system-sandbox';

export function readPublicNpmJobs({ run, attempt, head }: HostedAttempt, targets: readonly string[], read = readRegistryGithub, shape: NpmWorkflowShape = 'legacy') {
	const ubuntuSystemSandbox = shape === 'ubuntu-system-sandbox';
	const receiptAdmission = shape === 'receipt-admission';
	if (![run, attempt].every(value => Number.isSafeInteger(value) && value > 0) || !commitPattern.test(head)) {
		throw new Error('Invalid npm workflow attempt identity');
	}
	const endpoint = `actions/runs/${run}/attempts/${attempt}`;
	const workflow = JSON.parse(read(endpoint).toString());
	if (workflow?.id !== run || workflow.run_attempt !== attempt || workflow.head_sha !== head
		|| workflow.path !== (ubuntuSystemSandbox ? sandboxWorkflow : ordinaryWorkflow)
		|| (workflow.event !== 'workflow_dispatch' && !(receiptAdmission && workflow.event === 'push'))
		|| workflow.head_branch !== 'develop' || workflow.status !== 'completed' || workflow.conclusion !== 'success'
		|| workflow.repository?.full_name !== CANONICAL_RELEASE_REPOSITORY
		|| workflow.head_repository?.full_name !== CANONICAL_RELEASE_REPOSITORY) {
		throw new Error('Expected the successful canonical public npm workflow attempt');
	}
	const { total_count: totalCount, jobs } = JSON.parse(read(`${endpoint}/jobs?per_page=20`).toString());
	const expectedJobs = targets.length + Number(receiptAdmission);
	if (targets.length < 1 || expectedJobs > 20 || new Set(targets).size !== targets.length
		|| !Array.isArray(jobs) || jobs.length !== expectedJobs || totalCount !== expectedJobs) {
		throw new Error('Unexpected public npm workflow job inventory');
	}

	function successfulJobId(name: string, label: string): number {
		const matches = jobs.filter((job: unknown) => job && typeof job === 'object' && 'name' in job && job.name === name);
		const detail = `Missing exact successful public npm job for ${label}`;
		if (matches.length !== 1) throw new Error(detail);
		const job = consumerRecord(matches[0]);
		if (typeof job.id !== 'number' || !Number.isSafeInteger(job.id) || job.id <= 0
			|| job.status !== 'completed' || job.conclusion !== 'success' || job.head_sha !== head) {
			throw new Error(detail);
		}
		return job.id;
	}

	if (receiptAdmission) successfulJobId(admissionJob, 'receipt admission');
	return targets.map(target => {
		const name = ubuntuSystemSandbox ? `${target} Ubuntu 24.04 public npm sandbox` : `${target} ordinary npm consumer`;
		const id = successfulJobId(name, target);
		return { target, url: `https://github.com/${CANONICAL_RELEASE_REPOSITORY}/actions/runs/${run}/job/${id}` };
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
	sandbox?: UbuntuSandboxExpectation;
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
	const expectedKind = expected.sandbox ? 'public-npm-ubuntu-system-sandbox-consumer' : 'public-npm-native-consumer';
	if (receipt.kind !== expectedKind || receipt.schemaVersion !== 1 || receipt.result !== 'passed'
		|| (expected.sandbox === undefined && receipt.sandbox !== undefined)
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
	const sandbox = expected.sandbox && parseUbuntuSandboxInstallation(receipt.sandbox, expected.sandbox);
	if (sandbox) {
		const host = consumerRecord(receipt.sandbox);
		if (host.hostRelease !== '24.04' || host.confinementAfterRender !== 'restricted') {
			throw new Error(`Public npm Ubuntu sandbox confinement changed for ${target}`);
		}
	}
	return {
		...(sandbox && { sandbox: { ...sandbox, hostRelease: '24.04', confinementAfterRender: 'restricted' } }),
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

function ubuntuSandboxWorkflowPins(head: string) {
	const document = consumerRecord(Bun.YAML.parse(git(['show', `${head}:${sandboxWorkflow}`])));
	const job = consumerRecord(consumerRecord(document.jobs)['package-consumer']);
	const entries = consumerRecord(consumerRecord(job.strategy).matrix).include;
	const version = consumerRecord(job.env).CHROME_PACKAGE_VERSION;
	if (!Array.isArray(entries) || entries.length !== 2 || typeof version !== 'string') {
		throw new Error('Invalid Ubuntu sandbox workflow pins');
	}
	return entries.map(consumerRecord).map(entry => {
		const { runtime_target: target, arch, sha256 } = entry;
		if (typeof target !== 'string' || (arch !== 'amd64' && arch !== 'arm64') || typeof sha256 !== 'string'
			|| target !== `linux-${arch === 'amd64' ? 'x64' : 'arm64'}-glibc` || !digestPattern.test(sha256)) {
			throw new Error('Invalid Ubuntu sandbox architecture pin');
		}
		return { target, arch, version, packageSha256: sha256 };
	});
}

function ordinaryWorkflowShape(head: string): NpmWorkflowShape {
	const document = consumerRecord(Bun.YAML.parse(git(['show', `${head}:${ordinaryWorkflow}`])));
	return Object.hasOwn(consumerRecord(document.jobs), admissionJob) ? 'receipt-admission' : 'legacy';
}

async function verifyPublicNpmAttempt(tag: string, attempt: HostedAttempt, ubuntuSystemSandbox = false) {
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
	const sandboxPins = ubuntuSystemSandbox ? ubuntuSandboxWorkflowPins(head) : [];
	const workflowShape = ubuntuSystemSandbox ? 'ubuntu-system-sandbox' : ordinaryWorkflowShape(head);
	const jobs = readPublicNpmJobs(attempt, ubuntuSystemSandbox ? sandboxPins.map(({ target }) => target) : Object.keys(pins.targets).sort(),
		readRegistryGithub, workflowShape);
	const manifest = parseWorkerAssetManifest(JSON.parse((await readOfficialManifest(identity.workerTag, fetch)).toString()));
	if (manifest.revision !== identity.commit || manifest.releaseTag !== identity.workerTag) throw new Error('The official worker manifest identifies a different release');
	const node = `v${git(['show', `${head}:.github/.node-version`]).trim()}`;
	const oracleNode = `v${git(['show', `${head}:.github/.node-lts-version`]).trim()}`;
	const lanes = jobs.map(({ target, url }) => {
		const sandbox = sandboxPins.find(pin => pin.target === target);
		const prefix = sandbox ? `npm-public-ubuntu-sandbox-${sandbox.arch}` : `npm-public-${target}`;
		const name = `${prefix}-${run}-${attempt.attempt}`;
		const { zip, id, sha256 } = readRegistryWorkflowArchive(run, name, head);
		const receipt = JSON.parse(readRegistryArchiveMember(zip, 'public-npm-native.json', ubuntuSystemSandbox).toString());
		return { target, conclusion: 'success', url, artifact: { name, id, sha256 },
			...verifyPublicNpmReceipt(receipt, { tag, releaseCommit, identity, manifest, target, node, oracleNode,
				sandbox: sandbox && { ...sandbox, revision: head },
				browser: { version: pins.version, sha256: pins.targets[target].sha256 } }) };
	});
	return { kind: ubuntuSystemSandbox ? 'verified-public-npm-ubuntu-system-sandbox-matrix' : 'verified-public-npm-native-matrix', run, attempt: attempt.attempt, head, releaseTag: tag,
		releaseCommit, npm: identity, complete: true, lanes };
}

if (import.meta.main) {
	const { values } = parseArgs({ options: { tag: { type: 'string' }, run: { type: 'string' },
		attempt: { type: 'string' }, head: { type: 'string' }, 'ubuntu-system-sandbox': { type: 'boolean' } }, strict: true });
	const { tag, run, attempt, head } = values;
	if (!tag || !head || !run || !attempt || ![run, attempt].every(value => /^[1-9]\d*$/u.test(value))) {
		throw new Error('Supply --tag=PROJECT_TAG --run=RUN --attempt=ATTEMPT --head=DEVELOP_SHA [--ubuntu-system-sandbox]');
	}
	console.log(JSON.stringify(await verifyPublicNpmAttempt(tag, { run: Number(run), attempt: Number(attempt), head }, values['ubuntu-system-sandbox']), null, 2));
}
