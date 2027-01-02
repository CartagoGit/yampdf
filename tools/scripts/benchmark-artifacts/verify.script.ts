import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { manifestDigest, verifyAttemptEnvelope } from '../../../libs/benchmark-contract/artifacts/refresh.service.ts';
import { verifyBenchmarkArtifact } from '../../../libs/benchmark-contract/artifacts/verify.service.ts';

const ROOT = resolve(import.meta.dir, '../../..');

export function parseVerifyArgs(argv: readonly string[]) {
	const values = new Map<string, string>();
	for (const token of argv) {
		if (!token.startsWith('--') || !token.includes('=')) throw new Error(`Invalid argument: ${token}`);
		const [key, ...parts] = token.slice(2).split('=');
		values.set(key!, parts.join('='));
	}
	const profile = values.get('profile') ?? '';
	const artifact = values.get('artifact') ?? (values.has('attempt') ? undefined : resolve(ROOT, '.cache/yampdf/benchmark-refresh-local'));
	const attempt = values.get('attempt');
	const lastGoodArtifact = values.get('last-good-artifact');
	if (profile !== 'smoke' || (!artifact && !attempt)
		|| [...values.keys()].some((key) => !['profile', 'artifact', 'attempt', 'last-good-artifact'].includes(key))) {
		throw new Error('Usage: bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke [--artifact=<verified-artifact-dir> | --attempt=<attempt.json> [--last-good-artifact=<verified-artifact-dir>]]');
	}
	return { profile, artifact: artifact ? (values.has('artifact') ? resolve(artifact) : artifact) : null, attempt: attempt ? resolve(attempt) : null, lastGoodArtifact: lastGoodArtifact ? resolve(lastGoodArtifact) : null };
}

async function main() {
	const args = parseVerifyArgs(Bun.argv.slice(2));
	let manifest = args.artifact ? await verifyBenchmarkArtifact(args.artifact, args.profile) : null;
	if (!manifest && args.lastGoodArtifact) manifest = await verifyBenchmarkArtifact(args.lastGoodArtifact, args.profile);
	let attempt: Record<string, unknown> | null = null;
	const attemptPath = args.attempt ?? (args.artifact ? resolve(args.artifact, 'attempt.json') : null);
	if (attemptPath) {
		try {
			const wrapper = JSON.parse(await readFile(attemptPath, 'utf8')) as unknown;
			const parsedAttempt = verifyAttemptEnvelope(wrapper, manifest ?? undefined);
			if (manifest && parsedAttempt.status === 'measured'
				&& (parsedAttempt.schemaVersion === 1 ? parsedAttempt.planKey !== manifest.current[parsedAttempt.workloadId]
					: parsedAttempt.planKey !== manifest.current[parsedAttempt.slotKey ?? ''])) {
				throw new Error('Measured attempt does not point at the retained current record.');
			}
			if (isObject(wrapper) && isDigest(wrapper.lastGoodManifestSha256) && manifest && wrapper.lastGoodManifestSha256 !== manifestDigest(manifest)) {
				throw new Error('Attempt receipt does not reference the verified last-good manifest.');
			}
			attempt = parsedAttempt as unknown as Record<string, unknown>;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		}
	}
	if (!manifest && !attempt) throw new Error('No verified benchmark manifest or refresh-attempt receipt was provided.');
	console.log(JSON.stringify({ status: 'verified', profile: args.profile, records: manifest?.records.length ?? 0,
		current: manifest?.current ?? {}, latestAttempt: attempt ? { status: attempt.status, candidateVersion: attempt.candidateVersion, currentVersion: attempt.currentVersion } : null }, null, 2));
}

function isObject(value: unknown): value is Record<string, unknown> { return Boolean(value) && typeof value === 'object' && !Array.isArray(value); }
function isDigest(value: unknown): value is string { return typeof value === 'string' && /^sha256:[a-f0-9]{64}$/u.test(value); }

if (import.meta.main) main().catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
