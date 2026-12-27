/** Read-only ordinary crates.io consumer shared by the publisher and release matrix. */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { git, readFile, ROOT } from '../release/engine/git.helper.ts';
import { loadTargetRegistry } from '../release/engine/registry.helper.ts';
import { crateSha256, inspectPublicCrate } from './crates-publication.service.ts';
import { assertOneA5Page, assertRenderedText } from './php-default-render-proof.script.ts';

const usage = 'Usage: bun tools/scripts/package/crates-public-consumer-proof.script.ts --version=VERSION --commit=CORE_COMMIT --sha256=ARCHIVE_SHA256 --live';
const CargoRegistrySource = 'registry+https://github.com/rust-lang/crates.io-index';
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:alpha|beta)\.(0|[1-9]\d*))?$/u;
const digestPattern = /^[a-f0-9]{64}$/u;
const commitPattern = /^[a-f0-9]{40}$/u;
const imagePattern = /^sha256:[a-f0-9]{64}$/u;
const sentinel = 'Public crates.io YamPdf proof';
const platform = 'linux-x64-glibc';

// Necessity: call the released Rust library directly in a clean Cargo consumer.
const consumer = String.raw`
fn main() {
    let job = r#"{ "contractVersion": 0, "operation": "render", "html": "<p>Public crates.io YamPdf proof</p>", "size": "A5" }"#;
    let pdf = yampdf::render_json(job, None).expect("render public crate");
    assert!(pdf.starts_with(b"%PDF-"));
    assert_eq!(yampdf::pdf_service::inspect(&pdf, "inspect").expect("inspect PDF").pages, 1);
    yampdf::save_service::save(&pdf, "proof.pdf", &yampdf::save_service::SaveOptions { overwrite: true }).expect("save PDF");
    let merged = yampdf::pdf_service::merge_bytes(&[pdf.as_slice(), pdf.as_slice()], "merge").expect("merge PDF");
    assert_eq!(yampdf::pdf_service::inspect(&merged, "inspect").expect("inspect merged PDF").pages, 2);
    yampdf::save_service::save(&merged, "merged.pdf", &yampdf::save_service::SaveOptions { overwrite: true }).expect("save merged PDF");
}
`;

export interface CrateConsumerIdentity { version: string; commit: string; archiveSha256: string }
function assertIdentity(identity: CrateConsumerIdentity): void {
	if (!versionPattern.test(identity.version) || !commitPattern.test(identity.commit) || !digestPattern.test(identity.archiveSha256)) throw new Error(usage);
}

export function verifyCratesCargoLock(raw: string, version: string, archiveSha256: string): void {
	const lock = Bun.TOML.parse(raw) as { package?: { name?: string; version?: string; source?: string; checksum?: string }[] };
	const candidates = lock.package?.filter(item => item.name === 'yampdf') ?? [];
	if (candidates.length !== 1 || candidates[0]?.version !== version || candidates[0]?.source !== CargoRegistrySource
		|| candidates[0]?.checksum !== archiveSha256 || !digestPattern.test(archiveSha256)) {
		throw new Error('Public Cargo lock does not bind the exact crates.io archive');
	}
}

export function hasStandaloneCrateCli(manifest: string): boolean {
	const parsed = Bun.TOML.parse(manifest) as { bin?: { name?: string }[] };
	return parsed.bin?.some(binary => binary.name === 'yampdf') ?? false;
}

export function requiresStandaloneCrateCli(commit: string, root = ROOT): boolean {
	const core = loadTargetRegistry(commit, root).components.core;
	const manifest = core && readFile(commit, `${core.path}/Cargo.toml`, root);
	if (!manifest) throw new Error('Certified Rust package manifest unavailable');
	return hasStandaloneCrateCli(manifest);
}

export function matchesStandaloneCrateCli(value: unknown, version: string, required: boolean): boolean {
	if (value === undefined) return !required;
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
	const cli = value as Record<string, unknown>;
	return cli.version === version && cli.network === 'none' && cli.inspectPages === 1
		&& cli.geometry === 'A5' && cli.oracle === 'qpdf+pdftotext'
		&& [cli.binarySha256, cli.pdfSha256].every(hash => typeof hash === 'string' && digestPattern.test(hash))
		&& [cli.installMilliseconds, cli.renderMilliseconds].every(time => typeof time === 'number' && Number.isSafeInteger(time) && time >= 0);
}

export function assertCrateCliVersion(output: string, version: string, contractVersion: number): void {
	const result = JSON.parse(output);
	if (result?.coreVersion !== version || result.contractVersion !== contractVersion) {
		throw new Error('Public Rust CLI returned the wrong package or contract version');
	}
}

export function assertCrateCliInspection(output: string): void {
	if (JSON.parse(output)?.pages !== 1) throw new Error('Public Rust CLI inspection did not report one page');
}

function runContainer(root: string, image: string, network: 'bridge' | 'none', args: string[]): string {
	const name = `yampdf-crates-proof-${randomUUID()}`;
	try {
		return execFileSync('/usr/bin/docker', ['run', '--pull=never', '--rm', '--init', '--name', name,
			'--network', network, '--cpus', '2', '--memory', '3g', '--user', `${process.getuid!()}:${process.getgid!()}`,
			'--mount', `type=bind,src=${root},dst=/proof`, '--workdir', '/proof', image, 'env', '-i',
			'PATH=/usr/local/bin:/usr/bin:/bin', 'HOME=/proof/home', 'CARGO_HOME=/proof/home/cargo',
			'XDG_CACHE_HOME=/proof/cache', 'TMPDIR=/proof/tmp', 'CARGO_BUILD_JOBS=2',
			'CARGO_PROFILE_DEV_DEBUG=0', ...(network === 'none' ? ['YAMPDF_OFFLINE=1'] : []), ...args],
		{ encoding: 'utf8', timeout: 900_000, maxBuffer: 8 * 1024 * 1024 });
	} finally {
		try { execFileSync('/usr/bin/docker', ['rm', '--force', name], { timeout: 15_000, stdio: 'ignore' }); } catch { /* --rm removed the container. */ }
	}
}

export async function proveCrateConsumer(identity: CrateConsumerIdentity, root = ROOT) {
	assertIdentity(identity);
	if (process.platform !== 'linux' || process.arch !== 'x64') throw new Error('Crate consumer requires Linux x64 glibc');
	const tag = `refs/tags/core/v${identity.version}`;
	if (git(['cat-file', '-t', tag], root).trim() !== 'tag' || git(['rev-parse', `${tag}^{}`], root).trim() !== identity.commit) {
		throw new Error('Rust public proof requires the exact annotated component source');
	}
	git(['merge-base', '--is-ancestor', identity.commit, 'refs/remotes/origin/main'], root);
	const core = loadTargetRegistry(identity.commit, root).components.core;
	const pin = core && readFile(identity.commit, `${core.path}/toolchain/chrome-headless-shell.json`, root);
	if (!core || !pin) throw new Error('Certified Rust engine pin unavailable');
	const requiresCli = requiresStandaloneCrateCli(identity.commit, root);
	const engine = JSON.parse(pin);
	const target = engine.targets?.[platform];
	if (!target || engine.revoked?.includes(engine.version)) throw new Error('Certified Rust engine target unavailable');
	if (!(await inspectPublicCrate(identity.version, identity.archiveSha256)).matching) throw new Error('Exact checked crate is unavailable from crates.io');
	const image = execFileSync('/usr/bin/docker', ['image', 'inspect', 'yampdf-toolbox', '--format', '{{.Id}}'], { encoding: 'utf8', timeout: 15_000 }).trim();
	if (!imagePattern.test(image)) throw new Error('Existing toolbox image is unavailable');
	const scratch = createRepositoryFixture(root);
	const contentHash = (path: string) => crateSha256(readFileSync(path));
	try {
		for (const name of ['src', 'home', 'cache', 'tmp']) mkdirSync(join(scratch, name), { mode: 0o700 });
		writeFileSync(join(scratch, 'Cargo.toml'), `[package]\nname = "yampdf-public-consumer"\nversion = "0.0.0"\nedition = "2021"\n[dependencies]\nyampdf = "=${identity.version}"\n`);
		writeFileSync(join(scratch, 'src/main.rs'), consumer);
		const toolbox = (network: 'bridge' | 'none', ...args: string[]) => runContainer(scratch, image, network, args);
		const cargoVersion = toolbox('none', 'cargo', '--version').trim();
		const downloadStarted = Date.now();
		toolbox('bridge', 'cargo', 'generate-lockfile');
		const lockPath = join(scratch, 'Cargo.lock');
		verifyCratesCargoLock(readFileSync(lockPath, 'utf8'), identity.version, identity.archiveSha256);
		toolbox('bridge', 'cargo', 'fetch', '--locked');
		const downloadMilliseconds = Date.now() - downloadStarted;
		const cache = join(scratch, 'home/cargo/registry/cache');
		const archiveName = `yampdf-${identity.version}.crate`;
		const verifyArchive = () => {
			const archives = readdirSync(cache).map(name => join(cache, name, archiveName)).filter(path => existsSync(path));
			if (archives.length !== 1 || contentHash(archives[0]!) !== identity.archiveSha256) {
				throw new Error('Actual Cargo download differs from exact public archive');
			}
		};
		verifyArchive();
		const buildStarted = Date.now();
		toolbox('none', 'cargo', 'build', '--locked', '--offline');
		const buildMilliseconds = Date.now() - buildStarted;
		const oracle = (network: 'bridge' | 'none') => {
			const started = Date.now();
			toolbox(network, '/proof/target/debug/yampdf-public-consumer');
			const milliseconds = Date.now() - started;
			for (const file of ['proof.pdf', 'merged.pdf']) toolbox('none', 'qpdf', '--check', file);
			if (toolbox('none', 'qpdf', '--show-npages', 'merged.pdf').trim() !== '2') throw new Error('Rust consumer merge produced incorrect pages');
			assertOneA5Page(toolbox('none', 'pdfinfo', 'proof.pdf'));
			assertRenderedText(toolbox('none', 'pdftotext', 'proof.pdf', '-'), sentinel);
			return { milliseconds, network, sha256: contentHash(join(scratch, 'proof.pdf')), mergedSha256: contentHash(join(scratch, 'merged.pdf')) };
		};
		const cold = oracle('bridge');
		const engineDir = join(scratch, 'cache/yampdf/engine', engine.version, platform);
		const activationPath = join(engineDir, 'engine.lock.json');
		const binaryPath = join(engineDir, target.archiveRoot, target.executable);
		const activation = JSON.parse(readFileSync(activationPath, 'utf8'));
		const engineRecordSha256 = contentHash(activationPath);
		const engineBinarySha256 = contentHash(binaryPath);
		if (activation.version !== engine.version || activation.sha256 !== target.sha256 || activation.binarySha256 !== engineBinarySha256) {
			throw new Error('Public Rust consumer browser differs from the certified pin');
		}
		const warm = oracle('none');
		if (contentHash(activationPath) !== engineRecordSha256 || contentHash(binaryPath) !== engineBinarySha256) throw new Error('Warm Rust consumer changed browser identity');
		let nativeCli;
		if (requiresCli) {
			const schema = readFile(identity.commit, `${core.path}/contract/job.schema.json`, root);
			const contractVersion = schema && JSON.parse(schema).properties?.contractVersion?.const;
			if (!Number.isSafeInteger(contractVersion) || contractVersion < 0) throw new Error('Certified Rust contract version unavailable');
			const installStarted = Date.now();
			toolbox('bridge', 'cargo', 'install', '--locked', 'yampdf', '--version', `=${identity.version}`,
				'--bin', 'yampdf', '--root', '/proof/cli');
			const installMilliseconds = Date.now() - installStarted;
			verifyArchive();
			const binary = '/proof/cli/bin/yampdf';
			const binarySha256 = contentHash(join(scratch, 'cli/bin/yampdf'));
			assertCrateCliVersion(toolbox('none', binary, '--version'), identity.version, contractVersion);
			writeFileSync(join(scratch, 'cli.html'), `<style>@page { size: A5; }</style><p>${sentinel}</p>`);
			const renderStarted = Date.now();
			toolbox('none', binary, 'render', '--input', 'cli.html', '--output', 'cli.pdf');
			const renderMilliseconds = Date.now() - renderStarted;
			assertCrateCliInspection(toolbox('none', binary, 'inspect', '--input', 'cli.pdf'));
			toolbox('none', 'qpdf', '--check', 'cli.pdf');
			assertOneA5Page(toolbox('none', 'pdfinfo', 'cli.pdf'));
			assertRenderedText(toolbox('none', 'pdftotext', 'cli.pdf', '-'), sentinel);
			if (contentHash(activationPath) !== engineRecordSha256 || contentHash(binaryPath) !== engineBinarySha256) {
				throw new Error('Public Rust CLI changed browser identity');
			}
			nativeCli = { binarySha256, pdfSha256: contentHash(join(scratch, 'cli.pdf')), version: identity.version,
				network: 'none', inspectPages: 1, geometry: 'A5', oracle: 'qpdf+pdftotext', installMilliseconds, renderMilliseconds };
		}
		const proof = { schemaVersion: 1, kind: 'crates-public-default-consumer', registry: 'crates.io', package: 'yampdf', ...identity,
			toolboxImage: image, cargoVersion, cargoLockSha256: contentHash(lockPath), coldPdfSha256: cold.sha256, warmPdfSha256: warm.sha256,
			warmNetwork: 'none', oracle: 'qpdf+pdftotext', defaultRender: true, inspectPages: 1, mergedPages: 2, save: true,
			mergedPdfSha256: warm.mergedSha256, geometry: 'A5', engineRecordSha256, engineBinarySha256, cold, warm, downloadMilliseconds, buildMilliseconds, ...(nativeCli && { nativeCli }) };
		rmSync(scratch, { recursive: true, force: true });
		if (existsSync(scratch)) throw new Error('Rust consumer scratch cleanup failed');
		return { ...proof, cleanup: true, scratchRemoved: true };
	} finally { rmSync(scratch, { recursive: true, force: true }); }
}

if (import.meta.main) {
	try {
		const { values, positionals } = parseArgs({ options: { version: { type: 'string' }, commit: { type: 'string' },
			sha256: { type: 'string' }, live: { type: 'boolean' }, help: { type: 'boolean' } } });
		if (values.help && process.argv.length === 3) console.log(usage);
		else {
			if (positionals.length || values.help || !values.version || !values.commit || !values.sha256 || !values.live) throw new Error(usage);
			console.log(JSON.stringify(await proveCrateConsumer({ version: values.version, commit: values.commit, archiveSha256: values.sha256 }), null, 2));
		}
	} catch (error) {
		console.error(error instanceof Error ? error.message : usage);
		process.exitCode = 1;
	}
}
