/** Shared read-only public Cargo consumer proof. Hosted and matrix callers use identical measurements. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { tryParseVersion } from '../release/engine/version.helper.ts';
import { inspectPublicCrate } from './crates-publication.service.ts';
import { assertOneA5Page, assertRenderedText, runPhpProofToolbox } from './php-default-render-proof.script.ts';

const sha256 = /^[a-f0-9]{64}$/u;
const commitPattern = /^[a-f0-9]{40}$/u;
const platform = 'linux-x64-glibc';
const consumerText = 'Public crates.io YamPdf proof';
const consumerSource = `fn main() {
    let job = r#"{ "contractVersion": 0, "operation": "render", "html": "<p>${consumerText}</p>", "size": "A5" }"#;
    let pdf = yampdf::render_json(job, None).expect("render public crate");
    assert!(pdf.starts_with(b"%PDF-"));
    assert_eq!(yampdf::pdf_service::inspect(&pdf, "inspect").expect("inspect PDF").pages, 1);
    yampdf::save_service::save(&pdf, "proof.pdf", &yampdf::save_service::SaveOptions { overwrite: true }).expect("save PDF");
    let merged = yampdf::pdf_service::merge_bytes(&[pdf.as_slice(), pdf.as_slice()], "merge").expect("merge PDF");
    assert_eq!(yampdf::pdf_service::inspect(&merged, "inspect").expect("inspect merged PDF").pages, 2);
    yampdf::save_service::save(&merged, "merged.pdf", &yampdf::save_service::SaveOptions { overwrite: true }).expect("save merged PDF");
}\n`;
const digest = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
function ensure(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(message); }

export interface CratesConsumerIdentity { version: string; commit: string; archiveSha256: string }
export interface CratesConsumerDependencies {
	git: typeof git;
	observe: typeof inspectPublicCrate;
	toolbox: typeof runPhpProofToolbox;
	image: () => string;
	fixture: typeof createRepositoryFixture;
	remove: (path: string) => void;
	clock: () => number;
}
const dependencies: CratesConsumerDependencies = {
	git, observe: inspectPublicCrate, toolbox: runPhpProofToolbox,
	image: () => execFileSync('docker', ['image', 'inspect', 'yampdf-toolbox', '--format', '{{.Id}}'], { encoding: 'utf8', timeout: 15_000 }).trim(),
	fixture: createRepositoryFixture, remove: path => rmSync(path, { recursive: true, force: true }), clock: () => performance.now(),
};

/** Validate the ordinary consumer's Cargo resolution before compiling any dependency. */
export function assertCratesLock(lock: string, expected: CratesConsumerIdentity): void {
	const packages = (Bun.TOML.parse(lock) as { package?: Record<string, unknown>[] }).package;
	ensure(Array.isArray(packages), 'Cargo.lock package inventory missing');
	const selected = packages.filter(pkg => pkg.name === 'yampdf');
	ensure(selected.length === 1 && selected[0]?.version === expected.version
		&& selected[0]?.source === 'registry+https://github.com/rust-lang/crates.io-index'
		&& selected[0]?.checksum === expected.archiveSha256, 'Cargo resolution is not the exact public crate');
}

/** Historical workflow receipts and fresh matrix measurements share this validation. */
export function validateCratesConsumerMeasurement(value: unknown, expected: CratesConsumerIdentity): Record<string, unknown> {
	ensure(value && typeof value === 'object' && !Array.isArray(value), 'Expected public crate proof');
	const row = value as Record<string, unknown>;
	ensure(row.schemaVersion === 1 && row.kind === 'crates-public-default-consumer' && row.registry === 'crates.io' && row.package === 'yampdf'
		&& Object.entries(expected).every(([key, item]) => row[key] === item)
		&& row.defaultRender === true && row.inspectPages === 1 && row.mergedPages === 2 && row.save === true && row.warmNetwork === 'none'
		&& row.oracle === 'qpdf+pdftotext' && row.geometry === 'A5' && row.cleanup === true
		&& ['coldPdfSha256', 'warmPdfSha256', 'cargoLockSha256', 'engineRecordSha256', 'mergedPdfSha256'].every(key => typeof row[key] === 'string' && sha256.test(row[key] as string))
		&& typeof row.toolboxImage === 'string' && /^sha256:[a-f0-9]{64}$/u.test(row.toolboxImage), 'Public crate consumer proof differs');
	return row;
}

function enginePathSegment(value: unknown): string {
	ensure(typeof value === 'string' && /^[a-zA-Z0-9_.-]+$/u.test(value) && value !== '.' && value !== '..', 'Invalid certified engine path');
	return value;
}

export async function proveCratesConsumer(identity: CratesConsumerIdentity, root = ROOT, deps = dependencies): Promise<Record<string, unknown>> {
	ensure(process.platform === 'linux' && process.arch === 'x64' && tryParseVersion(identity.version) && commitPattern.test(identity.commit)
		&& sha256.test(identity.archiveSha256), 'Exact Linux x64 public crate identity required');
	const tag = `refs/tags/core/v${identity.version}`;
	ensure(deps.git(['cat-file', '-t', tag], root).trim() === 'tag'
		&& deps.git(['rev-parse', `${tag}^{commit}`], root).trim() === identity.commit, 'Public crate source differs from annotated tag');
	deps.git(['merge-base', '--is-ancestor', identity.commit, 'refs/remotes/origin/main'], root);
	ensure((await deps.observe(identity.version, identity.archiveSha256)).matching, 'Public crate archive differs from certified identity');
	const pin = JSON.parse(deps.git(['show', `${identity.commit}:product/yampdf/core/toolchain/chrome-headless-shell.json`], root));
	const engineVersion = enginePathSegment(pin.version);
	const engine = pin.targets?.[platform];
	ensure(engine && sha256.test(engine.sha256) && !pin.revoked?.includes(engineVersion), 'Certified engine pin unavailable');
	const engineRootName = enginePathSegment(engine.archiveRoot);
	const engineExecutable = enginePathSegment(engine.executable);
	const image = deps.image();
	ensure(/^sha256:[a-f0-9]{64}$/u.test(image), 'Exact toolbox image unavailable');
	const scratch = deps.fixture(root);
	let proof: Record<string, unknown> | undefined;
	try {
		for (const name of ['consumer', 'consumer/src', 'home', 'cache', 'runtime-tmp']) mkdirSync(join(scratch, name), { mode: 0o700 });
		const consumer = join(scratch, 'consumer');
		writeFileSync(join(consumer, 'Cargo.toml'), `[package]\nname = "yampdf-public-consumer"\nversion = "0.0.0"\nedition = "2021"\n[dependencies]\nyampdf = "=${identity.version}"\n`);
		writeFileSync(join(consumer, 'src/main.rs'), consumerSource);
		const run = (command: string[], network: boolean) => deps.toolbox(scratch, ['env', 'CARGO_HOME=/proof/home/cargo', 'CARGO_BUILD_JOBS=2',
			'XDG_CACHE_HOME=/proof/cache', ...command], network, { image, timeoutMs: 1_200_000 });
		const lock = join(consumer, 'Cargo.lock');
		const verifyOutput = () => {
			run(['qpdf', '--check', 'proof.pdf'], false);
			run(['qpdf', '--check', 'merged.pdf'], false);
			ensure(run(['qpdf', '--show-npages', 'proof.pdf'], false).toString().trim() === '1'
				&& run(['qpdf', '--show-npages', 'merged.pdf'], false).toString().trim() === '2', 'Public Cargo PDF page count differs');
			assertOneA5Page(run(['pdfinfo', 'proof.pdf'], false).toString());
			assertRenderedText(run(['pdftotext', 'proof.pdf', '-'], false).toString(), consumerText);
			return { document: digest(join(consumer, 'proof.pdf')), merged: digest(join(consumer, 'merged.pdf')) };
		};
		const coldStart = deps.clock();
		run(['cargo', 'generate-lockfile'], true);
		assertCratesLock(readFileSync(lock, 'utf8'), identity);
		const lockDigest = digest(lock);
		run(['cargo', 'run', '--locked'], true);
		const cold = verifyOutput();
		const coldMilliseconds = Math.round(deps.clock() - coldStart);
		const engineRoot = join(scratch, 'cache/yampdf/engine', engineVersion, platform);
		const recordPath = join(engineRoot, 'engine.lock.json');
		const binaryPath = join(engineRoot, engineRootName, engineExecutable);
		const activation = JSON.parse(readFileSync(recordPath, 'utf8'));
		const binaryDigest = digest(binaryPath);
		ensure(activation.version === engineVersion && activation.sha256 === engine.sha256 && activation.binarySha256 === binaryDigest, 'Engine activation differs from certified pin');
		const recordDigest = digest(recordPath);
		// Remove the cold output so a no-op warm runner cannot inherit it.
		for (const file of ['proof.pdf', 'merged.pdf']) rmSync(join(consumer, file));
		const warmStart = deps.clock();
		run(['env', 'YAMPDF_OFFLINE=1', 'cargo', 'run', '--locked', '--offline'], false);
		const warm = verifyOutput();
		const warmMilliseconds = Math.round(deps.clock() - warmStart);
		ensure(digest(lock) === lockDigest && digest(recordPath) === recordDigest && digest(binaryPath) === binaryDigest, 'Disconnected engine or Cargo resolution changed');
		proof = { schemaVersion: 1, kind: 'crates-public-default-consumer', registry: 'crates.io', package: 'yampdf', ...identity,
			toolboxImage: image, cargoLockSha256: lockDigest, coldPdfSha256: cold.document, warmPdfSha256: warm.document,
			warmNetwork: 'none', oracle: 'qpdf+pdftotext', defaultRender: true, inspectPages: 1, mergedPages: 2, save: true,
			mergedPdfSha256: warm.merged, geometry: 'A5', engineRecordSha256: recordDigest,
			coldMilliseconds, warmMilliseconds, coldMergedPdfSha256: cold.merged, engineBinarySha256: binaryDigest };
	} finally { deps.remove(scratch); }
	ensure(proof && !existsSync(scratch), 'Public Cargo consumer scratch was not removed');
	return validateCratesConsumerMeasurement({ ...proof, cleanup: true }, identity);
}
