import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dotnetSdkProofTests } from '../../../apps/preview/tests/sdk-proof.helper.ts';
import { contractPaths, matchesProductionInput } from '../release/engine/fingerprint.service.ts';
import { git, readFile } from '../release/engine/git.helper.ts';
import { hashJson } from '../release/engine/hash.helper.ts';
import { loadRegistryAt, productionInputPaths } from '../release/engine/registry.helper.ts';
import {
	previewSdkComponents,
	type PreviewProjectRehearsal,
	type PreviewSdkVersions,
} from './preview-project-rehearsal.service.ts';

const proofPaths = [
	'.github/.node-lts-version',
	'.github/workflows/pr.yml',
	'.github/workflows/preview-sdk-proof.yml',
	'.github/workflows/publish-npm.yml',
	'.github/workflows/registry-candidate.yml',
	'.github/workflows/worker-artifacts.yml',
	'apps/preview/tests',
	'apps/preview/sdk-execution/dotnet',
	'bun.lock',
	'bunfig.toml',
	'docker/toolbox',
	'libs/native',
	'tools/scripts/engine',
	'tools/scripts/package',
	'tools/scripts/release',
	'tools/scripts/rust',
];

const isWithin = (path: string, parent: string) => path === parent || path.startsWith(`${parent}/`);
const digestPattern = /^[a-f0-9]{64}$/u;
const commitPattern = /^[a-f0-9]{40}$/u;

export type PreviewSdkProofInputs = Pick<PreviewProjectRehearsal, 'commit' | 'versions'>;

export function fingerprintPreviewSdkProof({ commit, versions }: PreviewSdkProofInputs, root: string): string {
	if (!commitPattern.test(commit)) throw new Error('Packaged Preview proof requires a full certified commit SHA');
	const registry = loadRegistryAt(commit, root);
	if (!registry) throw new Error('Packaged Preview proof requires the component registry from the certified commit');

	const components = versions.dotnet ? [...previewSdkComponents, 'dotnet'] : previewSdkComponents;
	const production = ['core', 'preview', ...components].flatMap((id) => {
		const component = registry.components[id];
		if (!component) throw new Error(`Packaged Preview proof cannot resolve the ${id} component`);
		return [...productionInputPaths(component), ...contractPaths(component)];
	});
	const paths = [...new Set([...production, ...proofPaths])];
	const entries = git(['ls-tree', '-r', '-z', commit, '--', ...paths], root).split('\0').filter((entry) => {
		if (!entry) return false;
		const path = entry.slice(entry.indexOf('\t') + 1);
		return production.some((parent) => matchesProductionInput(parent, path))
			|| (!path.endsWith('.md') && proofPaths.some((parent) => isWithin(path, parent)));
	});
	const manifest = readFile(commit, 'package.json', root);
	if (!manifest) throw new Error('Packaged Preview proof requires the workspace manifest at the certified commit');
	const { scripts, devDependencies, dependencies, workspaces } = JSON.parse(manifest) as {
		scripts: Record<string, string>;
		devDependencies?: Record<string, string>;
		dependencies?: Record<string, string>;
		workspaces?: readonly string[];
	};
	const selectedVersions = Object.fromEntries(components.map((component) => [component, versions[component as keyof PreviewSdkVersions]]));
	return hashJson({
		versions: selectedVersions,
		entries,
		workspace: {
			build: scripts.build,
			toolbox: scripts.toolbox,
			fetchEngine: scripts['fetch-engine'],
			devDependencies,
			dependencies,
			workspaces,
		},
	});
}

export interface PreviewSdkProofIdentity {
	readonly inputDigest: string;
	readonly archives: Readonly<PreviewSdkVersions>;
	readonly workerDigest: string;
}

export interface PreviewSdkProofResult extends PreviewSdkProofIdentity {
	readonly commit: string;
	readonly tests: { readonly passed: number; readonly failed: number; readonly skipped: number };
}

export interface PreviewSdkProofReceipt extends PreviewSdkProofResult {
	readonly workflowRunId: number;
	readonly expiresAt: number;
	readonly result: 'success' | 'failure';
}

export function isSuccessfulPreviewSdkProof(result: PreviewSdkProofResult): boolean {
	return commitPattern.test(result.commit)
		&& Number.isSafeInteger(result.tests.passed)
		&& result.tests.passed > 0
		&& result.tests.failed === 0
		&& result.tests.skipped === 0
		&& /^sha256:[a-f0-9]{64}$/u.test(result.inputDigest)
		&& digestPattern.test(result.workerDigest)
		&& (result.archives.dotnet === undefined || digestPattern.test(result.archives.dotnet))
		&& previewSdkComponents.every((component) => digestPattern.test(result.archives[component]));
}

export function canRetainPreviewSdkProof(
	current: PreviewSdkProofIdentity,
	verified: PreviewSdkProofReceipt,
	now: number,
): boolean {
	return verified.result === 'success'
		&& Number.isSafeInteger(verified.workflowRunId)
		&& verified.workflowRunId > 0
		&& Number.isSafeInteger(verified.expiresAt)
		&& verified.expiresAt > now
		&& isSuccessfulPreviewSdkProof(verified)
		&& current.inputDigest === verified.inputDigest
		&& current.workerDigest === verified.workerDigest
		&& current.archives.dotnet === verified.archives.dotnet
		&& previewSdkComponents.every((component) => current.archives[component] === verified.archives[component]);
}

export const maxPreviewJUnitBytes = 2 * 1024 * 1024;

export function parsePreviewJUnit(bytes: Uint8Array, requireDotnet = false): {
	tests: PreviewSdkProofResult['tests'];
	requiredCasesPassed: boolean;
} {
	if (!bytes.byteLength || bytes.byteLength > maxPreviewJUnitBytes) throw new Error('Expected the bounded Bun JUnit report');
	const parser = fileURLToPath(new URL('./preview_junit_helper.py', import.meta.url));
	const names = requireDotnet ? Object.values(dotnetSdkProofTests) : [];
	const output = execFileSync('python3', ['-I', parser, ...names], {
		input: bytes, encoding: 'utf8', timeout: 5000, maxBuffer: 8 * 1024, stdio: ['pipe', 'pipe', 'pipe'],
	});
	return JSON.parse(output) as ReturnType<typeof parsePreviewJUnit>;
}
