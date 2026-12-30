import { execFileSync } from 'node:child_process';
import { parseWorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { readOfficialManifest } from './public-consumer-proof.script.ts';

const repository = 'CartagoGit/yampdf';
export const pythonWorkerReleaseAssets = ['worker-assets.json', 'worker-builds.json', 'yampdf-worker-linux-x64-glibc'] as const;

interface WorkerSource {
	readonly tag: string;
	readonly commit: string;
}

interface Release {
	readonly tagName: string;
	readonly isDraft: boolean;
	readonly assets: readonly { readonly name: string; readonly state: string }[];
}

interface Producer {
	readonly headSha: string;
	readonly status: string;
}

interface Observation {
	readRelease(tag: string): Release;
	readManifest(tag: string): Promise<unknown>;
	readProducers(commit: string): readonly Producer[];
	now(): number;
	sleep(milliseconds: number): Promise<unknown>;
}

const waitingStatuses = ['requested', 'waiting', 'pending', 'queued', 'in_progress'];
const commitPattern = /^[a-f0-9]{40}$/u;

const workerWaitMs = 20 * 60_000;

/** Charge the independent toolbox build against the same deadline as worker polling. */
export function remainingWorkerWait(startedMs: string | undefined, now: number): number {
	if (startedMs === undefined) return workerWaitMs;
	const start = Number(startedMs);
	if (!/^[1-9]\d*$/.test(startedMs) || !Number.isSafeInteger(start) || start > now) {
		throw new Error('Invalid worker wait start');
	}
	return Math.max(0, workerWaitMs - (now - start));
}

export async function awaitPythonWorkerRelease({ tag, commit }: WorkerSource, observation: Observation, timeoutMs = workerWaitMs): Promise<void> {
	if (!commitPattern.test(commit) || !/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(tag)) throw new Error('Invalid certified worker source');
	const deadline = observation.now() + timeoutMs;
	for (;;) {
		const release = observation.readRelease(tag);
		if (release.tagName !== tag || release.isDraft !== false || !Array.isArray(release.assets)) throw new Error('Expected the exact published project release');
		const ready = pythonWorkerReleaseAssets.map(name => {
			const matching = release.assets.filter(asset => asset.name === name);
			if (matching.length > 1) throw new Error(`Duplicate worker release asset: ${name}`);
			return matching[0]?.state === 'uploaded';
		});
		const publishedManifest = ready[0] ? await observation.readManifest(tag) : null;
		if (publishedManifest !== null) {
			const manifest = parseWorkerAssetManifest(publishedManifest);
			if (manifest.releaseTag !== tag || manifest.revision !== commit) throw new Error('Attached worker manifest differs from the certified project source');
			if (ready.every(Boolean)) return;
		}

		const producers = observation.readProducers(commit);
		if (!Array.isArray(producers) || producers.length >= 50 || producers.some(run => run.headSha !== commit)) throw new Error('Expected bounded worker producer history for the certified commit');
		if (!producers.some(run => waitingStatuses.includes(run.status))) throw new Error('The exact project worker bundle is incomplete and its certified producer is no longer active');
		const remaining = deadline - observation.now();
		if (remaining <= 0) throw new Error('Timed out waiting for the exact certified worker bundle');
		await observation.sleep(Math.min(30_000, remaining));
	}
}

function resolveWorkerSource(commit: string): WorkerSource {
	if (!commitPattern.test(commit)) throw new Error('Expected an exact certified commit');
	const [tag, ...otherTags] = git(['tag', '--points-at', commit, '--list', 'v[0-9]*'], ROOT).trim().split('\n');
	if (!tag || otherTags.length || git(['cat-file', '-t', `refs/tags/${tag}`], ROOT).trim() !== 'tag'
		|| git(['rev-parse', `refs/tags/${tag}^{commit}`], ROOT).trim() !== commit) {
		throw new Error('Expected one annotated project tag at the certified commit');
	}
	return { tag, commit };
}

function ghJson<T>(args: readonly string[]): T {
	return JSON.parse(execFileSync('gh', [...args, '--repo', repository], { cwd: ROOT, encoding: 'utf8', timeout: 30_000, maxBuffer: 1024 * 1024 }));
}

class WorkerManifestPropagation extends Error {}

async function readPublishedManifest(tag: string): Promise<unknown> {
	try {
		const bytes = await readOfficialManifest(tag, async (url, init) => {
			const response = await fetch(url, init);
			if (response.status === 404 || [502, 503, 504].includes(response.status)) {
				await response.body?.cancel();
				throw new WorkerManifestPropagation();
			}
			return response;
		});
		return JSON.parse(bytes.toString());
	} catch (error) {
		if (error instanceof WorkerManifestPropagation) return null;
		throw error;
	}
}

if (import.meta.main) {
	try {
		const [revision, ...extra] = process.argv.slice(2);
		if (!revision || extra.length) throw new Error('Supply the exact certified commit');
		const source = resolveWorkerSource(revision);
		await awaitPythonWorkerRelease(source, {
			readRelease: tag => ghJson(['release', 'view', tag, '--json', 'tagName,isDraft,assets']),
			readManifest: readPublishedManifest,
			readProducers: commit => {
				const exactRuns = ['--event', 'workflow_dispatch', '--branch', 'main', '--commit', commit,
					'--limit', '50', '--json', 'headSha,status,displayTitle'];
				const npmRuns = ghJson<Producer[]>(['run', 'list', '--workflow', 'publish-npm.yml', ...exactRuns]);
				if (!git(['ls-tree', '--name-only', commit, '--', '.github/workflows/publish-project-workers.yml'], ROOT).trim()) return npmRuns;
				const projectRuns = ghJson<(Producer & { displayTitle: string })[]>(
					['run', 'list', '--workflow', 'publish-project-workers.yml', ...exactRuns],
				);
				return [...npmRuns, ...projectRuns.filter(run => run.displayTitle === `Project workers ${source.tag}`)];
			},
			now: Date.now,
			sleep: Bun.sleep,
		}, remainingWorkerWait(process.env.WORKER_WAIT_STARTED_MS, Date.now()));
		console.log(source.tag);
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
