/** Ordinary public registry proof producer; explicit --live only, one existing toolbox. */
import { createHash } from 'node:crypto';
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { assertOneA5Page, assertRenderedText, runPhpProofToolbox } from './php-default-render-proof.script.ts';
import { parseWorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { composerVersions, normalizedPhpVersion, readPublicMetadata, type RegistryRead } from '../release/engine/composer-metadata.service.ts';
import { consumerRecord, validatePublicConsumerReceipt, type PublicConsumerExpectation } from './public-consumer-receipt.service.ts';
import { validatePythonConsumerReceipt } from './public-consumer-receipt.service.ts';
import { admitPythonCandidate, proveInstalledPython, pythonProofBaseDependencies, pythonProducerInputsSha256, writePythonProof } from './python-consumer-proof.service.ts';

export const PUBLIC_PROOF_USAGE = 'Use npm|php|python VERSION CERTIFIED_COMMIT --output=ABS_NEW_CHECKPOINT_JSON [--exact (PHP only)] [--candidate=DIR --promotion=ORIGINAL_PR (Python only)] [--live]; default is an inert plan';
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:alpha|beta)\.(0|[1-9]\d*))?$/u;
const COMMIT = /^[a-f0-9]{40}$/u;
const platform = 'linux-x64-glibc';
const npmRegistry = 'https://registry.npmjs.org';
const npmReadinessWindowMs = 5 * 60_000;
const npmReadinessIntervalMs = 15_000;
const npmTarballProbe = `
	const [url, timeout] = process.argv.slice(1);
	const response = await fetch(url, {
		method: 'HEAD', redirect: 'manual', credentials: 'omit',
		signal: AbortSignal.timeout(Number(timeout)),
	});
	console.log(response.status);
`;

class NpmTarballReadinessError extends Error {}

async function waitForPublicNpmTarball(
	url: string,
	run: (command: string[], network: boolean) => string,
	wait: (milliseconds: number) => Promise<void>,
	monotonicNow: () => number,
): Promise<void> {
	const deadline = monotonicNow() + npmReadinessWindowMs;
	const maximumAttempts = Math.ceil(npmReadinessWindowMs / npmReadinessIntervalMs) + 1;
	for (let attempt = 0; attempt < maximumAttempts; attempt++) {
		const remaining = Math.floor(deadline - monotonicNow());
		if (remaining <= 0) break;
		let status: string;
		try {
			status = run(['node', '--input-type=module', '-e', npmTarballProbe, url,
				String(Math.min(remaining, npmReadinessIntervalMs))], true).trim();
		} catch {
			throw new NpmTarballReadinessError('Public npm tarball readiness probe failed');
		}
		if (status === '200') return;
		if (status !== '404') {
			const detail = /^[1-5]\d{2}$/u.test(status) ? ` (HTTP ${status})` : '';
			throw new NpmTarballReadinessError(`Public npm tarball readiness probe failed${detail}`);
		}
		const delay = Math.min(Math.floor(deadline - monotonicNow()), npmReadinessIntervalMs);
		if (delay <= 0 || attempt + 1 === maximumAttempts) break;
		await wait(delay);
	}
	throw new NpmTarballReadinessError('Public npm tarball remained unavailable after the propagation window (HTTP 404)');
}

const sha = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');
export interface PublicProofOptions { kind: 'npm' | 'php' | 'python'; version: string; commit: string; exact: boolean; live: boolean; output: string; candidate?: string; promotion?: number }
export interface PublicProofDependencies {
	read: RegistryRead;
	git: typeof git;
	toolbox: typeof runPhpProofToolbox;
	createFixture: typeof createRepositoryFixture;
	removeFixture: (path: string) => void;
	wait?: (milliseconds: number) => Promise<void>;
	monotonicNow?: () => number;
}
const defaultDependencies: PublicProofDependencies = {
	read: fetch, git, toolbox: runPhpProofToolbox, createFixture: createRepositoryFixture,
	removeFixture: path => rmSync(path, { recursive: true, force: true }),
};

export function parsePublicConsumerProofArgs(args: readonly string[]): PublicProofOptions | null {
	if (args.length === 1 && args[0] === '--help') return null;
	const [kind, version, commit, ...flags] = args;
	if ((kind !== 'npm' && kind !== 'php' && kind !== 'python') || !VERSION.test(version ?? '') || (version?.length ?? 0) > 64 || !COMMIT.test(commit ?? '')) throw new Error(PUBLIC_PROOF_USAGE);
	const values = new Map<string, string>();
	for (const flag of flags) {
		const index = flag.indexOf('=');
		const key = index < 0 ? flag : flag.slice(0, index);
		const value = index < 0 ? '' : flag.slice(index + 1);
		if (!['--live', '--exact', '--output', '--candidate', '--promotion'].includes(key) || values.has(key)
			|| (!['--output', '--candidate', '--promotion'].includes(key) && index >= 0)) throw new Error(PUBLIC_PROOF_USAGE);
		values.set(key, value);
	}
	const output = values.get('--output');
	if (!output || !isAbsolute(output) || (kind !== 'php' && values.has('--exact'))) throw new Error(PUBLIC_PROOF_USAGE);
	if (kind === 'python') {
		if (!values.get('--candidate') || !/^[1-9]\d*$/u.test(values.get('--promotion') ?? '') || !Number.isSafeInteger(Number(values.get('--promotion')))) throw new Error(PUBLIC_PROOF_USAGE);
	} else if (values.has('--candidate') || values.has('--promotion')) throw new Error(PUBLIC_PROOF_USAGE);
	return { kind, version: version!, commit: commit!, exact: values.has('--exact'), live: values.has('--live'), output,
		...(kind === 'python' ? { candidate: values.get('--candidate')!, promotion: Number(values.get('--promotion')) } : {}) };
}

/** An output is new, private and below this checkout's ignored checkpoint root. Never follow symlinks. */
export function assertPublicProofOutput(root: string, output: string): void {
	const allowed = resolve(root, '.cache/yampdf/checkpoints');
	const path = resolve(output);
	if (!isAbsolute(output) || path !== output) throw new Error('Public proof output must be canonical and absolute');
	const suffix = relative(allowed, path);
	if (!suffix || suffix.startsWith(`..${sep}`) || suffix === '..' || isAbsolute(suffix) || !path.endsWith('.json')) throw new Error('Public proof output must be a new checkpoint JSON');
	let current = dirname(path);
	if (lstatSync(current).uid !== process.getuid?.()) throw new Error('Output parent is not owned by this user');
	for (;;) {
		const info = lstatSync(current);
		if (info.isSymbolicLink() || !info.isDirectory()) throw new Error('Output ancestors must be real directories');
		if ((current === allowed || current.startsWith(allowed + sep))
			&& (info.uid !== process.getuid?.() || (info.mode & 0o022) !== 0)) throw new Error('Checkpoint output parents must be owner controlled');
		const parent = dirname(current);
		if (parent === current) break;
		current = parent;
	}
	try { lstatSync(path); throw new Error('Public proof output already exists'); }
	catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
}

function ensure(condition: unknown, why: string): asserts condition {
	if (!condition) throw new Error(why);
}
function verifyPublicTags(options: PublicProofOptions, root: string, readGit: typeof git): void {
	const tags = options.kind === 'npm' ? [`ts/v${options.version}`] : [options.version, `php/v${options.version}`];
	for (const tag of tags) {
		ensure(readGit(['cat-file', '-t', `refs/tags/${tag}`], root).trim() === 'tag', 'Public proof requires annotated tags');
		ensure(readGit(['rev-parse', `refs/tags/${tag}^{}`], root).trim() === options.commit, 'Public source differs from exact component tag');
	}
	readGit(['merge-base', '--is-ancestor', options.commit, 'refs/remotes/origin/main'], root);
}

/** Bounded official asset download with an explicit redirect allowlist; signed URLs never enter receipts. */
export async function readOfficialManifest(tag: string, read: RegistryRead): Promise<Buffer> {
	let url = `https://github.com/CartagoGit/yampdf/releases/download/${tag}/worker-assets.json`;
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 30_000);
	try {
		for (let redirects = 0; redirects <= 3; redirects++) {
			const parsed = new URL(url);
			ensure(parsed.protocol === 'https:' && !parsed.username && !parsed.password && !parsed.port
				&& ['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(parsed.hostname), 'Unapproved official asset host');
			const response = await read(url, { method: 'GET', redirect: 'manual', credentials: 'omit', signal: controller.signal, headers: { accept: 'application/octet-stream' } });
			if ([301, 302, 303, 307, 308].includes(response.status)) {
				const location = response.headers.get('location');
				await response.body?.cancel();
				ensure(location, 'Official redirect lacks destination');
				url = new URL(location, url).href;
				continue;
			}
			ensure(response.status === 200 && (!response.url || response.url === url), 'Official asset unavailable');
			const reader = response.body?.getReader();
			ensure(reader, 'Official asset body missing');
			const chunks: Uint8Array[] = [];
			let size = 0;
			try {
				for (;;) {
					const part = await reader.read();
					if (part.done) break;
					size += part.value.byteLength;
					ensure(size <= 64 * 1024 && chunks.length < 4096, 'Official manifest exceeds bound');
					chunks.push(part.value);
				}
			} finally { await reader.cancel().catch(() => undefined); }
			return Buffer.concat(chunks);
		}
		throw new Error('Official redirect limit exceeded');
	} finally { clearTimeout(timer); }
}

export async function producePublicConsumerProof(options: PublicProofOptions, root = ROOT, dependencies = defaultDependencies): Promise<Record<string, unknown>> {
	if (options.kind === 'python') {
		ensure(options.live === true && !options.exact && options.candidate && Number.isSafeInteger(options.promotion)
			&& Number(options.promotion) > 0 && VERSION.test(options.version) && COMMIT.test(options.commit), 'Explicit public Python identity/--live required');
		assertPublicProofOutput(root, options.output);
		const deps = { ...pythonProofBaseDependencies, read: dependencies.read, git: dependencies.git,
			toolbox: dependencies.toolbox, fixture: dependencies.createFixture, remove: dependencies.removeFixture,
			readManifest: (tag: string) => readOfficialManifest(tag, dependencies.read) };
		const candidate = await admitPythonCandidate({ directory: options.candidate, tag: `python/v${options.version}`, promotion: options.promotion! }, root, deps);
		ensure(candidate.version === options.version && candidate.commit === options.commit, 'Public Python request differs from certified package source');
		const proof = await proveInstalledPython('public', candidate, root, deps);
		if (proof.result === 'passed') validatePythonConsumerReceipt(proof, { kind: 'python', origin: 'public', version: candidate.version,
			commit: candidate.commit, archives: candidate.archives, worker: candidate.worker,
			engine: { version: candidate.enginePin.version, archiveSha256: candidate.enginePin.targets['linux-x64-glibc']!.sha256 },
			producerInputsSha256: pythonProducerInputsSha256(), workerManifestSha256: sha(candidate.manifestBytes), receiptSha256: candidate.receiptSha256 });
		writePythonProof(options.output, proof);
		return proof;
	}

	ensure(options.live === true && (options.kind === 'npm' || options.kind === 'php')
		&& VERSION.test(options.version) && options.version.length <= 64 && COMMIT.test(options.commit)
		&& typeof options.exact === 'boolean' && !(options.kind === 'npm' && options.exact), 'Explicit --live and canonical public identity are required');
	ensure(process.platform === 'linux' && process.arch === 'x64', 'Public producer currently supports Linux x64 glibc');
	assertPublicProofOutput(root, options.output);
	verifyPublicTags(options, root, dependencies.git);
	const descriptor = openSync(options.output, 'wx', 0o600);
	const { kind, version: expected, commit: revision, exact } = options;
	const sentinel = `YamPdf public ${kind} installed default render`;
	const result: Record<string, unknown> = {
		schemaVersion: 1, protocol: 'public-installed-default-render-v1', producerSourceSha256: sha(readFileSync(import.meta.path)),
		startedAt: new Date().toISOString(), platform, network: { cold: 'bridge', warm: 'none' },
		kind, expectedVersion: expected, expectedCommit: revision, exactConstraint: Boolean(exact), result: 'failed',
	};
	let scratch: string;
	try { scratch = dependencies.createFixture(root); }
	catch {
		Object.assign(result, { error: 'Owned consumer scratch creation failed; cleanup not verified', scratchRemoved: false, finishedAt: new Date().toISOString() });
		try { writeFileSync(descriptor, JSON.stringify(result, null, 2) + '\n'); }
		finally { closeSync(descriptor); }
		return result;
	}
	const consumer = join(scratch, 'consumer');
	const monotonicNow = dependencies.monotonicNow ?? (() => performance.now());
	let validation: PublicConsumerExpectation | undefined;
	const run = (command: string[], network = false) => dependencies.toolbox(scratch, command, network).toString();
	const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
	function oracle(file: string) {
		run(['qpdf', '--check', `/proof/consumer/${file}`]);
		const info = run(['pdfinfo', `/proof/consumer/${file}`]);
		assertOneA5Page(info);
		assertRenderedText(run(['pdftotext', `/proof/consumer/${file}`, '-']), sentinel);
		return { qpdf: 'passed', bytes: statSync(join(consumer, file)).size, sha256: sha(readFileSync(join(consumer, file))), pages: 1, size: 'A5', text: sentinel };
	}
	try {
		for (const name of ['consumer', 'home', 'runtime-cache', 'runtime-tmp', 'composer-home']) mkdirSync(join(scratch, name), { mode: 0o700 });
		let installedManifest: string;
		let workerCache: string;
		const installStart = monotonicNow();
		if (kind === 'npm') {
			const tagSha = dependencies.git(['rev-parse', `refs/tags/ts/v${expected}^{}`], root).trim();
			ensure(tagSha === revision, 'TypeScript tag does not match certified release source');
			const observed = (await readPublicMetadata(`${npmRegistry}/yampdf/${expected}`, dependencies.read, true)).document;
			const tags = (await readPublicMetadata(`${npmRegistry}/-/package/yampdf/dist-tags`, dependencies.read, true)).document;
			const publicDist = consumerRecord(observed.dist);
			const tarball = `${npmRegistry}/yampdf/-/yampdf-${expected}.tgz`;
			ensure(tags.latest === expected && observed.name === 'yampdf' && observed.version === expected
				&& publicDist.tarball === tarball && typeof publicDist.integrity === 'string'
				&& /^sha512-[A-Za-z0-9+/]+={0,2}$/u.test(publicDist.integrity)
				&& (observed.gitHead === undefined || observed.gitHead === revision), 'Public npm default source or integrity differs');
			await waitForPublicNpmTarball(tarball, run, dependencies.wait ?? Bun.sleep, monotonicNow);
			writeFileSync(join(consumer, 'package.json'), JSON.stringify({name:'yampdf-public-proof',version:'0.0.0',private:true}));
			run(['npm','install','yampdf','--no-audit','--no-fund'], true);
			const installed = json(join(consumer,'node_modules/yampdf/package.json'));
			const lock = json(join(consumer,'package-lock.json')).packages['node_modules/yampdf'];
			ensure(installed.version === expected && lock?.version === expected && lock?.integrity === publicDist.integrity, 'Installed npm version or archive integrity differs from public registry');
			const top = readdirSync(join(consumer,'node_modules')).filter(name => !name.startsWith('.'));
			ensure(top.length === 1 && top[0] === 'yampdf', 'Unexpected top-level npm package');
			result.registry = { tags: { latest: tags.latest }, integrity: publicDist.integrity, installed: installed.version, topLevelPackages: top, runtime: run(['node','--version']).trim() };
			installedManifest = join(consumer, 'node_modules/yampdf/dist/worker-assets.json');
			workerCache = join(scratch, 'home/.cache/yampdf/workers');
			writeFileSync(join(consumer, 'probe.cjs'), `
	const assert = require('node:assert/strict');
	const fs = require('node:fs');
	const api = require('yampdf');
	const warm = process.argv[2] === 'warm';
	const file = warm ? 'warm.pdf' : 'cold.pdf';
	const pdf = api.render({ html: ${JSON.stringify(`<h1>${sentinel}</h1>`)}, size: 'A5' });
	assert.ok(Buffer.isBuffer(pdf));
	fs.writeFileSync(file, pdf);
	const info = api.inspect(file);
	assert.equal(info.pages, 1);
	let active = [];
	for (let attempt = 0; attempt < 20; attempt++) {
			active = fs.readdirSync('/proc').filter(p => /^\\d+$/.test(p)).filter(p => {
					try {
							const executable = fs.readlinkSync('/proc/' + p + '/exe');
							return executable.startsWith('/proof/') && /yampdf-worker|chrome-headless-shell/.test(executable);
					} catch { return false; }
			});
			if (!active.length) break;
			Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
	}
	assert.equal(active.length, 0, 'Runtime descendants remain');
	console.log(JSON.stringify({ version: api.version(), pages: info.pages, noWorkerProcessRemained: true }));
	`);
			run(['node','-e',"require('yampdf');"], false);
		} else {
			const tagSha = dependencies.git(['rev-parse', `refs/tags/${expected}^{}`], root).trim();
			ensure(tagSha === revision && dependencies.git(['rev-parse', `refs/tags/php/v${expected}^{}`], root).trim() === revision, 'Numeric Composer alias and PHP primary tag do not match certified source');
			// Composer's p2 metadata is current; the human-facing JSON API can lag up to 12 hours.
			// The actual Composer lock expands minified metadata and proves source/dist identity below.
			const versions = await composerVersions(dependencies.read);
			const alias = versions.get(normalizedPhpVersion(expected));
			ensure(alias?.version === expected && alias.sourceReference === revision && alias.distReference === revision,
				'Current Composer alias source/dist differs from certified identity');
			writeFileSync(join(consumer, 'composer.json'), JSON.stringify({name:'fixture/yampdf-public-proof',type:'project',require:{}}));
			run(['env','-u','COMPOSER_DISABLE_NETWORK','composer','require',exact ? `yampdf/yampdf:${expected}` : 'yampdf/yampdf','--prefer-dist','--no-interaction','--no-progress'], true);
			const installed = json(join(consumer,'composer.lock')).packages.find((value: {name:string}) => value.name === 'yampdf/yampdf');
			ensure(installed?.version?.replace(/^v/u,'') === expected && installed?.source?.type === 'git'
				&& /^https:\/\/github\.com\/CartagoGit\/yampdf(?:\.git)?$/u.test(installed?.source?.url ?? '')
				&& installed?.source?.reference === revision && installed?.dist?.type === 'zip' && installed?.dist?.reference === revision
				&& installed?.dist?.url === `https://api.github.com/repos/CartagoGit/yampdf/zipball/${revision}`, 'Installed Composer source/dist differs from certified alias');
			const packageRoot = join(consumer,'vendor/yampdf/yampdf');
			ensure(json(join(packageRoot,'composer.json')).version === expected, 'Installed root Composer metadata version differs');
			result.registry = { installed:installed.version,source:installed.source,dist:installed.dist,runtime:run(['php','-r','echo PHP_VERSION;']).trim() };
			installedManifest = join(packageRoot,'product/yampdf/bindings/php/src/worker-assets.json');
			workerCache = join(scratch,'runtime-cache/yampdf/workers');
			writeFileSync(join(consumer,'probe.php'), `<?php
	require __DIR__.'/vendor/autoload.php';
	$warm = ($argv[1] ?? '') === 'warm';
	$file = $warm ? 'warm.pdf' : 'cold.pdf';
	$pdf = YamPdf\\render(['html' => ${JSON.stringify(`<h1>${sentinel}</h1>`)}, 'size' => 'A5']);
	file_put_contents($file, $pdf);
	$info = YamPdf\\inspect($file);
	if ($info['pages'] !== 1) throw new RuntimeException('Unexpected pages');
	$active = false;
	for ($attempt = 0; $attempt < 20; $attempt++) {
					$active = false;
					foreach (glob('/proc/[0-9]*/exe') as $path) {
									$exe = @readlink($path) ?: '';
									if (str_starts_with($exe, '/proof/') && preg_match('/yampdf-worker|chrome-headless-shell/', $exe)) $active = true;
					}
					if (!$active) break;
					usleep(100000);
	}
	if ($active) throw new RuntimeException('Runtime descendants remain');
	echo json_encode(['version'=>YamPdf\\version(), 'pages'=>$info['pages'], 'noWorkerProcessRemained'=>true], JSON_THROW_ON_ERROR);
	`);
			run(['php','-r',"require 'vendor/autoload.php';"], false);
		}
		result.installMilliseconds = Math.round(monotonicNow() - installStart);
		const manifestBytes = readFileSync(installedManifest);
		const manifest = parseWorkerAssetManifest(JSON.parse(manifestBytes.toString()));
		const asset = manifest.assets.find(value => value.target === platform);
		if (!asset) throw new Error('Installed worker manifest lacks Linux x64 glibc');
		ensure(dependencies.git(['cat-file', '-t', `refs/tags/${manifest.releaseTag}`], root).trim() === 'tag', 'Worker release requires an annotated tag');
		ensure(dependencies.git(['rev-parse', `refs/tags/${manifest.releaseTag}^{}`], root).trim() === manifest.revision, 'Adopted worker release tag does not match manifest revision');
		dependencies.git(['merge-base', '--is-ancestor', manifest.revision, 'refs/remotes/origin/main'], root);
		ensure(kind !== 'npm' || manifest.revision === revision, 'Installed npm worker source differs from certified SDK source');
		if (kind === 'php') {
			const adopted = parseWorkerAssetManifest(JSON.parse(dependencies.git(['show', `${revision}:product/yampdf/bindings/php/src/worker-assets.json`], root)));
			ensure(JSON.stringify(adopted) === JSON.stringify(manifest), 'Installed PHP worker differs from exact adopted source');
		}
		const published = (await readPublicMetadata(`https://api.github.com/repos/CartagoGit/yampdf/releases/tags/${manifest.releaseTag}`, dependencies.read)).document;
		ensure(published.tag_name === manifest.releaseTag && published.draft === false && Array.isArray(published.assets)
			&& published.assets.length <= 1024, 'Official released worker metadata missing');
		const assets = (published.assets as unknown[]).map(consumerRecord);
		ensure(new Set(assets.map(value => value.name)).size === assets.length, 'Ambiguous official asset metadata');
		const official = assets.find(value => value.name === asset.filename);
		ensure(official?.digest === `sha256:${asset.sha256}` && official?.size === asset.bytes, 'Worker asset digest or bytes differ');
		const officialManifest = assets.find(value => value.name === 'worker-assets.json');
		ensure(officialManifest && Number.isSafeInteger(officialManifest.size) && Number(officialManifest.size) > 0
			&& Number(officialManifest.size) <= 64 * 1024 && typeof officialManifest.digest === 'string', 'Official manifest metadata missing');
		const officialBytes = await readOfficialManifest(manifest.releaseTag, dependencies.read);
		ensure(officialBytes.length === officialManifest.size && `sha256:${sha(officialBytes)}` === officialManifest.digest,
			'Official manifest bytes differ from published digest');
		ensure(JSON.stringify(parseWorkerAssetManifest(JSON.parse(officialBytes.toString()))) === JSON.stringify(manifest),
			'Installed worker differs from official released manifest');
		const workerPath = join(workerCache, manifest.releaseTag, asset.sha256, asset.filename);
		const enginePin = JSON.parse(dependencies.git(['show',`${manifest.revision}:product/yampdf/core/toolchain/chrome-headless-shell.json`],root));
		const engineTarget = enginePin.targets[platform];
		ensure(engineTarget && !enginePin.revoked?.includes(enginePin.version), 'Adopted browser target unavailable or revoked');
		const engineRoot = join(scratch,'runtime-cache/yampdf/engine',enginePin.version,platform);
		const recordPath = join(engineRoot,'engine.lock.json');
		const noRuntimeFiles = !existsSync(join(scratch,'runtime-cache/yampdf'));
		let workerAbsent = false;try {statSync(workerPath);} catch (error) {if ((error as NodeJS.ErrnoException).code==='ENOENT')workerAbsent=true;else throw error;}
		ensure(noRuntimeFiles && workerAbsent, 'Install/import provisioned runtime before first render');
		result.importInert = true;
		const probe = kind === 'npm' ? ['node','probe.cjs'] : ['php','probe.php'];
		const coldStart = monotonicNow();
		const cold = JSON.parse(run(probe,true));
		ensure(cold.version?.bindingVersion===expected && cold.version?.coreVersion===manifest.coreVersion && cold.noWorkerProcessRemained===true, 'Cold runtime version or cleanup differs from expected SDK');
		result.cold = { ...cold, milliseconds: Math.round(monotonicNow() - coldStart), ...oracle('cold.pdf') };
		ensure(statSync(workerPath).size === asset.bytes && sha(readFileSync(workerPath))===asset.sha256, 'Downloaded worker integrity differs from released asset');
		const recordBytes = readFileSync(recordPath);const activation=JSON.parse(recordBytes.toString());
		const binary = join(engineRoot, engineTarget.archiveRoot, engineTarget.executable);
		ensure(activation.version===enginePin.version && activation.sha256===engineTarget.sha256 && activation.binarySha256===sha(readFileSync(binary)), 'Engine activation differs from exact adopted core pin');
		const warmStart = monotonicNow();
		const warm = JSON.parse(run(['env','YAMPDF_OFFLINE=1',...probe,'warm']));
		ensure(warm.version?.bindingVersion===expected && warm.version?.coreVersion===manifest.coreVersion && warm.noWorkerProcessRemained===true, 'Warm runtime version or cleanup differs from expected SDK');
		result.warm = { ...warm, milliseconds: Math.round(monotonicNow() - warmStart), ...oracle('warm.pdf') };
		ensure(readFileSync(recordPath).equals(recordBytes), 'Warm disconnected run changed engine activation');
		result.worker={releaseTag:manifest.releaseTag,revision:manifest.revision,coreVersion:manifest.coreVersion,sha256:asset.sha256,bytes:asset.bytes};
		result.engine={version:activation.version,archiveSha256:activation.sha256,binarySha256:activation.binarySha256,recordSha256:sha(recordBytes)};
		result.result='passed';
		validation = { kind, version: expected, commit: revision, worker: manifest, engine: { version: enginePin.version, archiveSha256: engineTarget.sha256 }, exactConstraint: Boolean(exact), ...(kind === 'npm' ? { npmIntegrity: consumerRecord(result.registry).integrity as string } : {}) };
	} catch (error) {
		result.error = error instanceof NpmTarballReadinessError
			? error.message
			: 'Public registry installation or managed default-render verification failed';
		result.result = 'failed';
	} finally {
		try {
			dependencies.removeFixture(scratch);
			ensure(!existsSync(scratch), 'Owned consumer scratch remains');
			result.scratchRemoved = true;
		} catch {
			result.scratchRemoved = false;
			result.result = 'failed';
			result.error = 'Owned public consumer cleanup failed';
		}
		result.finishedAt = new Date().toISOString();
		if (result.result === 'passed') {
			try { ensure(validation, 'No measured public proof'); validatePublicConsumerReceipt(result, validation); }
			catch { result.result = 'failed'; result.error = 'Completed public receipt did not pass its canonical validator'; }
		}
		let serialized = JSON.stringify(result, null, 2) + '\n';
		if (Buffer.byteLength(serialized) > 64 * 1024) {
			delete result.registry;
			delete result.cold;
			delete result.warm;
			result.result = 'failed';
			result.error = 'Public consumer receipt exceeded its size bound';
			serialized = JSON.stringify(result, null, 2) + '\n';
		}
		try { writeFileSync(descriptor, serialized); }
		finally { closeSync(descriptor); }
	}
	return result;
}

export async function runPublicConsumerProof(args: readonly string[], root = ROOT, dependencies = defaultDependencies) {
	const options = parsePublicConsumerProofArgs(args);
	if (!options) return { help: PUBLIC_PROOF_USAGE };
	assertPublicProofOutput(root, options.output);
	if (!options.live) return { mode: 'read-only-plan', kind: options.kind, expectedVersion: options.version,
		expectedCommit: options.commit, exactConstraint: options.exact, output: options.output,
		consumerNetwork: { cold: 'bridge', warm: 'none' }, credentials: 'never-forwarded' };
	return producePublicConsumerProof(options, root, dependencies);
}

if (import.meta.main) {
	try {
		const result = await runPublicConsumerProof(process.argv.slice(2));
		console.log(JSON.stringify(result, null, 2));
		if ('result' in result && result.result !== 'passed') process.exitCode = 1;
	} catch { console.error(PUBLIC_PROOF_USAGE); process.exitCode = 1; }
}
