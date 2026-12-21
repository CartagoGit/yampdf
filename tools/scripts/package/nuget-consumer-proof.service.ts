/** One historical NuGet proof invocation shared by hosted publication and public matrix. */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { admitNugetCandidate, validateNugetConsumerProof, type AdmittedNugetCandidate, type NugetPublicationRequest } from './nuget-publication.script.ts';
import { assertNugetContent, observeNugetVersion, type NugetArchiveIdentity } from './nuget-publication.service.ts';

export interface NugetConsumerDependencies {
	admit: typeof admitNugetCandidate;
	observe: typeof observeNugetVersion;
	git: typeof git;
	fixture: typeof createRepositoryFixture;
	runHistorical: (scratch: string, candidate: AdmittedNugetCandidate, origin: 'private' | 'public', root: string) => Buffer;
	remove: (path: string) => void;
}
function ensure(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(message); }

/** The actual proof script and test fixture are taken from the exact certified package source. */
export function runHistoricalNugetProof(scratch: string, candidate: AdmittedNugetCandidate, origin: 'private' | 'public', root: string): Buffer {
	const source = join(scratch, 'source');
	const home = join(scratch, 'home');
	mkdirSync(home, { mode: 0o700 });
	const env = { PATH: process.env.PATH ?? '/usr/local/bin:/usr/bin:/bin', HOME: home, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8', GIT_CONFIG_NOSYSTEM: '1' };
	execFileSync('git', ['clone', '--no-hardlinks', '--no-checkout', root, source], { env, timeout: 120_000, stdio: 'pipe' });
	execFileSync('git', ['-C', source, 'checkout', '--detach', candidate.commit], { env, timeout: 120_000, stdio: 'pipe' });
	ensure(execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { env, encoding: 'utf8' }).trim() === candidate.commit, 'Historical NuGet proof source differs');
	const directory = join(source, '.cache/yampdf/checkpoints');
	mkdirSync(directory, { recursive: true });
	const output = join(directory, 'nuget-consumer-proof.json');
	execFileSync('bun', ['tools/scripts/package/dotnet-default-proof.script.ts', '--live', `--version=${candidate.version}`, `--output=${output}`,
		...(origin === 'private' ? [`--candidate=${resolve(candidate.path)}`] : [])], { cwd: source, env, timeout: 600_000, maxBuffer: 1024 * 1024 });
	return readFileSync(output);
}
const deps: NugetConsumerDependencies = { admit: admitNugetCandidate, observe: observeNugetVersion, git, fixture: createRepositoryFixture,
	runHistorical: runHistoricalNugetProof, remove: path => rmSync(path, { recursive: true, force: true }) };

export async function proveNugetConsumer(origin: 'private' | 'public', request: NugetPublicationRequest, root = ROOT, dependencies = deps): Promise<{
	candidate: AdmittedNugetCandidate; archive: NugetArchiveIdentity; proof: Record<string, unknown>; bytes: Buffer;
}> {
	ensure(request.apply === false && (origin === 'private' || origin === 'public'), 'NuGet consumer proof is read-only');
	const candidate = await dependencies.admit(request, root);
	dependencies.git(['merge-base', '--is-ancestor', candidate.commit, 'refs/remotes/origin/main'], root);
	let archive = candidate.identity;
	if (origin === 'public') {
		const observation = await dependencies.observe(candidate.version, candidate.identity);
		ensure(observation.status === 'verified' && observation.repositorySignaturesVerified === true, 'Exact signed public NuGet package unavailable');
		archive = observation.archive;
		assertNugetContent(candidate.identity, archive);
	}
	const scratch = dependencies.fixture(root);
	let proof: Record<string, unknown> | undefined;
	let bytes: Buffer | undefined;
	try {
		bytes = dependencies.runHistorical(scratch, candidate, origin, root);
		ensure(bytes.length > 0 && bytes.length <= 64 * 1024, 'NuGet consumer proof exceeds its bound');
		proof = validateNugetConsumerProof(JSON.parse(bytes.toString()), candidate, origin, archive.sha256);
		if (origin === 'public') {
			const after = await dependencies.observe(candidate.version, candidate.identity);
			ensure(after.status === 'verified' && after.repositorySignaturesVerified === true && after.archive.sha256 === archive.sha256
				&& after.archive.contentSha256 === archive.contentSha256, 'Public NuGet archive changed during ordinary consumer proof');
		}
	} finally { dependencies.remove(scratch); }
	ensure(proof && bytes && !existsSync(scratch), 'Historical NuGet proof scratch was not removed');
	return { candidate, archive, proof, bytes };
}
