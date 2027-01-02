import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, createReadStream, existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { parseArgs } from 'node:util';
import { cleanupWasVerified } from '../../../libs/benchmark-contract/toolbox-evidence.service.ts';
import { parseWorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { RUBY_CONSUMER_DOCUMENTS as reports } from '../../../libs/package-downloads/ruby-public-evidence.service.ts';
import { CANONICAL_RELEASE_REPOSITORY, PACKAGE_REGISTRY_ORIGINS } from '../../../libs/package-downloads/downloads.model.ts';
import { openRepositoryFixture } from '../cache/repository-cache.service.ts';
import { ROOT, readFile as revisionFile } from '../release/engine/git.helper.ts';
import { loadRegistryAt } from '../release/engine/registry.helper.ts';
import { npmReleaseVersionsAt } from './npm-worker-input.service.ts';
import { assertRenderedText } from './php-default-render-proof.script.ts';
import { assertPublicProofOutput } from './public-consumer-proof.script.ts';

const usage = 'Usage: bun tools/scripts/package/ruby-default-proof.script.ts --version=GEM_VERSION --commit=SHA --sha256=SHA256 --output=ABS_NEW_CHECKPOINT_JSON [--candidate=ABS_GEM]';
const toolbox = 'yampdf-toolbox:ruby-qualification';
const platform = 'linux-x64-glibc';
const provider = PACKAGE_REGISTRY_ORIGINS.rubygems;
const ruby = '/usr/local/bin/ruby';
const gem = [ruby, '/usr/local/bin/gem'];
const fixturePaths = ['fixtures/contract/cases.json', 'product/yampdf/core/contract/fixtures/render-job-operations.json'] as const;

export function parseRubyProofArgs(args: readonly string[]) {
	const { values, tokens } = parseArgs({ args: [...args], tokens: true, options: {
		version: { type: 'string' }, commit: { type: 'string' }, sha256: { type: 'string' },
		output: { type: 'string' }, candidate: { type: 'string' },
	} });
	const { version, commit, sha256, output, candidate } = values;
	if (!version || !/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:\.(?:alpha|beta)\.(?:0|[1-9]\d*))?$/u.test(version)
		|| !commit || !/^[a-f0-9]{40}$/u.test(commit) || !sha256 || !/^[a-f0-9]{64}$/u.test(sha256)
		|| !output || !isAbsolute(output) || (candidate !== undefined && (!isAbsolute(candidate) || !candidate.endsWith('.gem')))
		|| new Set(tokens.map(({ kind, index }) => kind === 'option' ? args[index]?.split('=')[0] : index)).size !== tokens.length) {
		throw new Error(usage);
	}
	return { version, commit, sha256, output, candidate };
}

type ProofArgs = ReturnType<typeof parseRubyProofArgs>;

function exactSourceFile(revision: string, path: string, root: string): string {
	const content = revisionFile(revision, path, root);
	if (content === null) throw new Error(`Missing ${path} in ${revision}`);
	return content;
}

async function digestFile(path: string) {
	const hash = createHash('sha256');
	for await (const chunk of createReadStream(path)) hash.update(chunk);
	return hash.digest('hex');
}

type RubyRegistryRead = (url: string, options: RequestInit) => Promise<Response>;

async function probeRubyGemMetadata(version: string, sha256: string, source: string, request: RubyRegistryRead) {
	const url = `${provider}/api/v2/rubygems/yampdf/versions/${encodeURIComponent(version)}.json?platform=ruby`;
	const response = await request(url, { signal: AbortSignal.timeout(15_000), redirect: 'error', credentials: 'omit',
		headers: { accept: 'application/json', 'cache-control': 'no-cache' } });
	if (response.status === 404) {
		await response.body?.cancel();
		return null;
	}
	if (response.status !== 200 || !response.body) {
		await response.body?.cancel();
		throw new Error(`RubyGems did not expose yampdf ${version} (HTTP ${response.status})`);
	}
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let bytes = 0;
	try {
		for (;;) {
			const chunk = await reader.read();
			if (chunk.done) break;
			bytes += chunk.value.byteLength;
			if (bytes > 64 * 1024) throw new Error('RubyGems metadata exceeds its size limit');
			chunks.push(chunk.value);
		}
	} finally { await reader.cancel().catch(() => undefined); }
	const body = Buffer.concat(chunks);
	const metadata = JSON.parse(body.toString('utf8'));
	if (metadata?.name !== 'yampdf' || metadata.version !== version || metadata.platform !== 'ruby'
		|| metadata.yanked !== false || metadata.sha !== sha256 || metadata.source_code_uri !== source) {
		throw new Error('Public RubyGems metadata differs from the admitted package, artifact or source');
	}
	return { url, sha256, source, metadataSha256: createHash('sha256').update(body).digest('hex') };
}

export async function inspectPublicRubyGem(version: string, sha256: string, source: string, request: RubyRegistryRead = fetch) {
	const metadata = await probeRubyGemMetadata(version, sha256, source, request);
	if (!metadata) throw new Error(`RubyGems did not expose yampdf ${version} (HTTP 404)`);
	return metadata;
}

/** A public version is verified only when both the ordinary metadata and the immutable archive match. */
export async function observePublicRubyGem(version: string, archive: { sha256: string; bytes: number }, source: string, request: RubyRegistryRead = fetch) {
	if (!Number.isSafeInteger(archive.bytes) || archive.bytes < 1 || archive.bytes > 8 * 1024 * 1024 || !/^[a-f0-9]{64}$/u.test(archive.sha256)) {
		throw new Error('Invalid admitted Ruby archive identity');
	}
	const metadata = await probeRubyGemMetadata(version, archive.sha256, source, request);
	const url = `${provider}/gems/yampdf-${encodeURIComponent(version)}.gem`;
	const response = await request(url, { signal: AbortSignal.timeout(30_000), redirect: 'error', credentials: 'omit', headers: { 'cache-control': 'no-cache' } });
	if (response.status === 404 || response.status === 403) {
		await response.body?.cancel();
		return { status: !metadata && response.status === 404 ? 'missing' : 'unconfirmed', archiveHttpStatus: response.status, metadataHttpStatus: metadata ? 200 : 404 } as const;
	}
	if (response.status !== 200 || !response.body) {
		await response.body?.cancel();
		throw new Error(`RubyGems archive observation failed (HTTP ${response.status})`);
	}
	const reader = response.body.getReader();
	const hash = createHash('sha256');
	let bytes = 0;
	try {
		for (;;) {
			const chunk = await reader.read();
			if (chunk.done) break;
			bytes += chunk.value.byteLength;
			if (bytes > archive.bytes) throw new Error('Public RubyGems archive exceeds the admitted size');
			hash.update(chunk.value);
		}
	} finally { await reader.cancel().catch(() => undefined); }
	if (bytes !== archive.bytes || hash.digest('hex') !== archive.sha256) throw new Error('Public RubyGems archive differs from the admitted package');
	if (!metadata) return { status: 'unconfirmed', archiveHttpStatus: 200, metadataHttpStatus: 404 } as const;
	return { status: 'verified', archiveHttpStatus: 200, metadataHttpStatus: 200, archive: { ...archive, url }, metadata } as const;
}

class ConsumerCleanupError extends Error {}

function runToolbox(scratch: string, workingDirectory: string, network: 'bridge' | 'none', command: readonly string[]) {
	const name = `yampdf-ruby-proof-${randomUUID()}`;
	const started = performance.now();
	try {
		const result = spawnSync('/usr/bin/docker', ['run', '--name', name, '--init', '--rm', '--pull=never',
			'--network', network, '--cpus', '2', '--memory', '1536m', '--user', `${process.getuid!()}:${process.getgid!()}`,
			'--mount', `type=bind,src=${scratch},dst=/proof`, '--workdir', `/proof/${workingDirectory}`, toolbox,
			'env', '-i', 'PATH=/usr/local/bin:/usr/bin:/bin', 'LANG=C.UTF-8', 'LC_ALL=C.UTF-8', 'HOME=/proof/home',
			'XDG_CACHE_HOME=/proof/home/.cache', 'GEM_HOME=/proof/install', 'YAMPDF_RUBY_INSTALLED_AT=/proof/install',
			'YAMPDF_RUBY_FIXTURES=/proof', 'YAMPDF_NO_SANDBOX=1', ...command],
		{ encoding: 'utf8', timeout: 240_000, maxBuffer: 1024 * 1024 });
		if (result.error) throw result.error;
		if (result.status !== 0) throw new Error(`Ruby proof ${workingDirectory} failed: ${(result.stderr || result.stdout).trim().slice(-3000)}`);
		return { stdout: result.stdout.trim(), milliseconds: Math.round(performance.now() - started), network };
	} finally {
		const cleanup = spawnSync('/usr/bin/docker', ['rm', '--force', name], { encoding: 'utf8', timeout: 15_000 });
		if (!cleanupWasVerified(cleanup.status, cleanup.stdout ?? '', cleanup.stderr ?? '')) {
			throw new ConsumerCleanupError(`Could not confirm teardown of ${name}`);
		}
	}
}

const installedCheck = `
spec = Gem.loaded_specs.fetch('yampdf')
abort 'Unexpected installed Ruby gem identity' unless spec.name == 'yampdf' && spec.version.to_s == ENV.fetch('GEM_VERSION') &&
  spec.platform == Gem::Platform::RUBY && spec.dependencies.empty? &&
  spec.metadata.fetch('source_code_uri') == ENV.fetch('YAMPDF_SOURCE') &&
  Digest::SHA256.file(File.join(spec.full_gem_path, 'lib/yampdf/worker-assets.json')).hexdigest == ENV.fetch('YAMPDF_MANIFEST_SHA')
puts RUBY_VERSION
`;

const pdfOracle = `
set -eu
for expected in ${reports.map(([file, pages]) => `${file}:${pages}`).join(' ')}; do
  pdf=\${expected%:*}
  test "$(qpdf --show-npages "$pdf")" = "\${expected#*:}"
  qpdf --check "$pdf" >/dev/null
done
pdfinfo -box render.pdf
pdftotext -layout merge.pdf -
`;

export async function proveRuby(args: ProofArgs, root = ROOT) {
	if (process.platform !== 'linux' || process.arch !== 'x64' || process.getuid === undefined) {
		throw new Error('Ruby qualification requires the Linux x64 toolbox');
	}
	assertPublicProofOutput(root, args.output);
	if (npmReleaseVersionsAt(args.commit, root).ruby?.replace('-', '.') !== args.version) {
		throw new Error('Ruby gem version differs from the exact source release ledger');
	}
	const definitions = loadRegistryAt(args.commit, root)?.components;
	if (!definitions?.ruby?.workerManifest) throw new Error('The exact Ruby source has no release worker pin');
	const manifestText = exactSourceFile(args.commit, definitions.ruby.workerManifest, root);
	const manifestSha = createHash('sha256').update(manifestText).digest('hex');
	const manifest = parseWorkerAssetManifest(JSON.parse(manifestText));
	const target = manifest.assets.find(asset => asset.target === platform);
	if (!target) throw new Error('The exact Ruby source does not admit a Linux x64 glibc worker');
	const pin = JSON.parse(exactSourceFile(manifest.revision, `${definitions.core!.path}/toolchain/chrome-headless-shell.json`, root));
	const browser = pin.targets[platform];
	const expectedSource = `https://github.com/${CANONICAL_RELEASE_REPOSITORY}/tree/${args.commit}/${definitions.ruby.path}`;
	const publicMetadata = args.candidate ? null : await inspectPublicRubyGem(args.version, args.sha256, expectedSource);
	const name = `yampdf-${args.version}.gem`;
	const fixture = openRepositoryFixture(root);
	const scratch = fixture.path;
	let teardown = true;
	let receipt;
	try {
		for (const directory of ['home', 'install', 'cold', 'warm', 'fixtures/contract', 'product/yampdf/core/contract/fixtures']) {
			mkdirSync(join(scratch, directory), { recursive: true });
		}
		for (const path of fixturePaths) writeFileSync(join(scratch, path), exactSourceFile(args.commit, path, root));
		writeFileSync(join(scratch, 'consumer.rb'), exactSourceFile(args.commit, `${definitions.ruby.path}/test/client_spec.rb`, root));
		const archive = join(scratch, 'install', name);
		const acquisition = args.candidate ? null : runToolbox(scratch, 'install', 'bridge', [...gem, 'fetch', 'yampdf',
			'--version', args.version, '--platform', 'ruby', '--clear-sources', '--source', provider,
			...(args.version.split('.').length > 3 ? ['--prerelease'] : [])]);
		if (args.candidate) {
			if (basename(args.candidate) !== name || !lstatSync(args.candidate).isFile()) throw new Error(`The private archive must be ${name}`);
			copyFileSync(args.candidate, archive);
		}
		if (!lstatSync(archive).isFile() || await digestFile(archive) !== args.sha256) throw new Error('Gem bytes differ from the admitted SHA-256');
		const install = runToolbox(scratch, 'install', 'none', [...gem, 'install', '--local', `/proof/install/${name}`, '--no-document', '--install-dir', '/proof/install']);
		const versions = [ruby, '/usr/bin/ruby'] as const;
		const identity = (interpreter: string) => runToolbox(scratch, 'install', 'none', ['env', `GEM_VERSION=${args.version}`,
			`YAMPDF_SOURCE=${expectedSource}`, `YAMPDF_MANIFEST_SHA=${manifestSha}`, interpreter, '-rdigest', '-ryampdf', '-e', installedCheck]).stdout;
		const importProof = runToolbox(scratch, 'install', 'none', ['env', 'YAMPDF_RUBY_IMPORT_ONLY=1', 'YAMPDF_WORKER_CACHE=/proof/unused-cache', ruby, '/proof/consumer.rb']);
		if (existsSync(join(scratch, 'home/.cache/yampdf'))) throw new Error('Ruby import provisioned native assets');
		const phases = [];
		for (const [index, [phase, network]] of ([['cold', 'bridge'], ['warm', 'none']] as const).entries()) {
			const interpreter = versions[index]!;
			const runtime = identity(interpreter);
			const run = runToolbox(scratch, phase, network, [...(phase === 'warm' ? ['env', 'YAMPDF_OFFLINE=1'] : []), interpreter, '/proof/consumer.rb']);
			const oracle = runToolbox(scratch, phase, 'none', ['/bin/sh', '-c', pdfOracle]).stdout;
			assertRenderedText(oracle, 'LABEL100');
			const geometry = /^Page size:\s+([0-9.]+) x ([0-9.]+) pts/mu.exec(oracle);
			const fixture = JSON.parse(readFileSync(join(scratch, fixturePaths[0]), 'utf8')).cases.find((entry: { id: string }) => entry.id === 'label-100x50');
			const expectedMillimetres = fixture.size.map((value: string) => Number(value.replace(/mm$/u, '')));
			if (!geometry || geometry.slice(1).some((points, dimension) => Math.abs(Number(points) * 25.4 / 72 - expectedMillimetres[dimension]) > 1)) {
				throw new Error('Independent Ruby PDF geometry differs from the shared label fixture');
			}
			phases.push({ phase, runtime, ...run, documents: await Promise.all(reports.map(async ([file, pages]) => ({
				file, pages, sha256: await digestFile(join(scratch, phase, file)),
			}))) });
		}
		const cache = join(scratch, 'home/.cache/yampdf');
		const workerPath = join(cache, 'workers', manifest.releaseTag, target.sha256, target.filename);
		const engineRoot = join(cache, 'engine', pin.version, platform);
		const engineRecord = JSON.parse(readFileSync(join(engineRoot, 'engine.lock.json'), 'utf8'));
		const binarySha = await digestFile(join(engineRoot, browser.archiveRoot, browser.executable));
		if (lstatSync(workerPath).size !== target.bytes || await digestFile(workerPath) !== target.sha256
			|| engineRecord.version !== pin.version || engineRecord.sha256 !== browser.sha256 || engineRecord.binarySha256 !== binarySha) {
			throw new Error('Managed Ruby assets differ from their admitted worker and browser pins');
		}
		receipt = { schemaVersion: 1, kind: args.candidate ? 'ruby-private-managed-consumer' : 'ruby-public-managed-consumer',
			version: args.version, commit: args.commit, packageSha256: args.sha256, origin: args.candidate ? 'private-qualified-gem' : provider,
			manifestSha256: manifestSha, worker: { ...target, revision: manifest.revision, releaseTag: manifest.releaseTag },
			browser: { version: pin.version, archiveSha256: browser.sha256, binarySha256: binarySha }, publicMetadata, acquisition, install, importProof, phases };
	} catch (error) {
		if (error instanceof ConsumerCleanupError) teardown = false;
		throw error;
	} finally {
		if (teardown) fixture.dispose();
	}
	const result = { ...receipt, scratchRemoved: !existsSync(scratch) };
	writeFileSync(args.output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
	return result;
}

if (import.meta.main) {
	if (process.argv.length === 2 || process.argv[2] === '--help') console.log(usage);
	else {
		try { console.log(JSON.stringify(await proveRuby(parseRubyProofArgs(process.argv.slice(2))), null, 2)); }
		catch (error) { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; }
	}
}
