/** Read-only public distribution plan and sequential isolated proof coordinator. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { resolvePackageDistributions } from '../../../libs/package-downloads/downloads.registry.ts';
import type { PackageDistribution } from '../../../libs/package-downloads/downloads.model.ts';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { tryParseVersion } from '../release/engine/version.helper.ts';
import { assertPublicProofOutput, runPublicConsumerProof } from './public-consumer-proof.script.ts';

type ComponentDefinition = { tagPrefix: string; registry: string | null };
type MatrixCatalog = { components: Record<string, ComponentDefinition> };
type DistributionCatalog = { candidateFormats: Record<string, { plannedRegistry?: string }> };
type ReleaseVersions = { versions: Record<string, string> };
export interface MatrixLane {
	component: string;
	registry: string;
	version: string;
	componentTag: string;
	commit: string;
	publicUrl: string | null;
	installation: string | null;
	status: 'unverified' | 'ready';
}

/** The candidate catalog determines required lanes, including planned registries. */
export function planMatrixLanes(catalog: MatrixCatalog, distribution: DistributionCatalog, release: ReleaseVersions,
	packages: readonly PackageDistribution[], resolveTag: (tag: string) => string): MatrixLane[] {
	return Object.entries(distribution.candidateFormats).map(([component, format]) => {
		const definition = catalog.components[component];
		const version = release.versions[component];
		const registry = definition?.registry ?? format.plannedRegistry;
		if (!definition || !registry || !version || !tryParseVersion(version)) throw new Error(`Missing matrix release identity for ${component}`);
		const componentTag = `${definition.tagPrefix}${version}`;
		const commit = resolveTag(componentTag);
		const item = packages.find(value => value.identity.componentId === component);
		const installation = item?.installation;
		const verified = item?.identity.published === true && item.verifiedPublishedVersion === version
			&& item.identity.registry === registry && item.releasedCommit === commit && installation?.kind === 'published' && installation.version === version;
		return { component, registry, version, componentTag, commit, publicUrl: verified ? installation.url : null,
			installation: verified ? installation.command : null, status: verified ? 'ready' : 'unverified' };
	});
}

export function planPublicDistributionMatrix(tag: string, root = ROOT) {
	if (!tag.startsWith('v') || !tryParseVersion(tag.slice(1))) throw new Error('Exact project release tag required');
	const resolveTag = (name: string) => {
		const ref = `refs/tags/${name}`;
		if (git(['cat-file', '-t', ref], root).trim() !== 'tag') throw new Error(`Expected annotated tag ${name}`);
		return git(['rev-parse', `${ref}^{commit}`], root).trim();
	};
	const commit = resolveTag(tag);
	git(['merge-base', '--is-ancestor', commit, 'refs/remotes/origin/main'], root);
	const read = <T>(file: string): T => JSON.parse(git(['show', `${commit}:releases/${file}.json`], root));
	const lanes = planMatrixLanes(read<MatrixCatalog>('components'), read<DistributionCatalog>('distribution'), read<ReleaseVersions>('state'),
		resolvePackageDistributions(root), name => {
			const componentCommit = resolveTag(name);
			git(['merge-base', '--is-ancestor', componentCommit, commit], root);
			return componentCommit;
		});
	return { schemaVersion: 1, tag, commit, lanes };
}

/** A verified listing is only a prerequisite; each live lane must return a fresh proof. */
export async function executeMatrixLanes(lanes: readonly MatrixLane[], prove: (lane: MatrixLane) => Promise<{ receiptSha256: string; receiptFile: string } | null>) {
	const results = [];
	for (const lane of lanes) {
		if (lane.status !== 'ready') {
			results.push({ ...lane, result: 'pending', reason: 'Public installation receipt unavailable' });
			continue;
		}
		try {
			const proof = await prove(lane);
			results.push(proof && /^[a-f0-9]{64}$/u.test(proof.receiptSha256) && /^[a-zA-Z0-9._-]+\.json$/u.test(proof.receiptFile)
				? { ...lane, result: 'passed', ...proof }
				: { ...lane, result: 'pending', reason: 'Public proof runner unavailable' });
		} catch {
			results.push({ ...lane, result: 'failed', reason: 'Public consumer proof failed' });
		}
	}
	return { complete: results.length > 0 && results.every(lane => lane.result === 'passed'), results };
}

if (import.meta.main) {
	try {
		const { values, positionals } = parseArgs({ options: { tag: { type: 'string' }, live: { type: 'boolean' }, output: { type: 'string' } }, strict: true });
		if (!values.tag || positionals.length) throw new Error('Use --tag=vVERSION [--live --output=ABS_NEW_CHECKPOINT_JSON]');
		const plan = planPublicDistributionMatrix(values.tag);
		if (!values.live) console.log(JSON.stringify({ mode: 'plan', ...plan }, null, 2));
		else {
			if (!values.output) throw new Error('Live proof requires a new checkpoint output');
			assertPublicProofOutput(ROOT, values.output);
			const result = await executeMatrixLanes(plan.lanes, async lane => {
				const kind = lane.component === 'ts' ? 'npm' : lane.component === 'php' ? 'php' : null;
				if (!kind) return null;
				const path = join(dirname(values.output!), `${basename(values.output!, '.json')}-${lane.component}-${lane.version}-public-consumer.json`);
				const proof = await runPublicConsumerProof([kind, lane.version, lane.commit, `--output=${path}`, '--live', ...(kind === 'php' ? ['--exact'] : [])]);
				if (!('result' in proof) || proof.result !== 'passed') throw new Error('Consumer producer did not pass');
				return { receiptSha256: createHash('sha256').update(readFileSync(path)).digest('hex'), receiptFile: basename(path) };
			});
			const report = { mode: 'live', ...plan, ...result };
			writeFileSync(values.output, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
			console.log(JSON.stringify(report, null, 2));
			if (!result.complete) process.exitCode = 1;
		}
	} catch (error) {
		console.error(error instanceof Error ? error.message : 'Public distribution proof failed');
		process.exitCode = 1;
	}
}
