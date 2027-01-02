import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, realpath } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import type { BenchmarkPlan, Sha256 } from '../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';
import { verifyPinnedPreviewTestBrowser } from '../../../libs/native/native.helper.ts';
import { wheelLockPackageDigest } from '../benchmark/benchmark.service.ts';

interface EngineManifest { version: string; targets: Record<string, { url: string; sha256: string; archiveRoot: string; executable: string }> }
interface WeasyWheel { name: string; version: string; filename: string; url: string; sha256: string; license: string }
interface WeasyWheelLock { schemaVersion: number; comparator: string; version: string; target: string; source: string; wheels: WeasyWheel[] }

function validateWheelLock(lock: WeasyWheelLock): void {
	if (lock.schemaVersion !== 1 || lock.comparator !== 'weasyprint' || !/^\d+(?:\.\d+){1,2}$/u.test(lock.version)
		|| lock.target !== 'cpython-3.11-linux-x86_64-glibc' || !Array.isArray(lock.wheels)
		|| !lock.wheels.some(({ name, version }) => name.toLowerCase() === 'weasyprint' && version === lock.version)) {
		throw new Error('WeasyPrint wheel lock is invalid or incomplete.');
	}
	const filenames = new Set<string>();
	for (const { filename, url, sha256 } of lock.wheels) {
		const source = new URL(url);
		if (!/^[a-f0-9]{64}$/u.test(sha256) || source.origin !== 'https://files.pythonhosted.org'
			|| !/^[\w.+-]+\.whl$/u.test(filename) || basename(source.pathname) !== filename || filenames.has(filename)) {
			throw new Error('Invalid or duplicate WeasyPrint wheel pin.');
		}
		filenames.add(filename);
	}
}

async function fileDigest(path: string): Promise<string> {
	const hash = createHash('sha256');
	for await (const bytes of createReadStream(path)) hash.update(bytes);
	return hash.digest('hex');
}

/** Use the same admission checks when planning a run and when starting the offline runner. */
export async function resolveRenderInputs(root: string, engine: string, wheelDirectory: string) {
	const enginePath = await realpath(engine);
	const engineHash = await fileDigest(enginePath);
	const [engineManifestText, wheelLockText] = await Promise.all([
		readFile(join(root, 'product/yampdf/core/toolchain/chrome-headless-shell.json'), 'utf8'),
		readFile(join(root, 'tools/scripts/benchmark/weasyprint-wheels.registry.json'), 'utf8'),
	]);
	const officialEngine = JSON.parse(engineManifestText) as EngineManifest;
	const target = officialEngine.targets['linux-x64-glibc'];
	const engineProof = verifyPinnedPreviewTestBrowser(enginePath);
	if (!target || engineProof.version !== officialEngine.version || engineProof.sha256 !== target.sha256
		|| basename(enginePath) !== target.executable || basename(dirname(enginePath)) !== target.archiveRoot) {
		throw new Error('Chrome executable is not the currently verified managed pin used by Preview.');
	}
	const wheelLock = JSON.parse(wheelLockText) as WeasyWheelLock;
	validateWheelLock(wheelLock);
	const wheelhouse = await realpath(wheelDirectory);
	const wheelPaths = await Promise.all(wheelLock.wheels.map(async (entry) => {
		const path = await realpath(join(wheelhouse, entry.filename));
		if (dirname(path) !== wheelhouse || basename(path) !== entry.filename || await fileDigest(path) !== entry.sha256) throw new Error(`Offline comparator wheel failed its locked SHA-256: ${entry.filename}`);
		return path;
	}));
	return { enginePath, engineVersion: engineProof.version, engineSha256: engineHash, archiveSha256: engineProof.sha256, wheelLock, wheelPaths };
}

export function renderComparison(inputs: Awaited<ReturnType<typeof resolveRenderInputs>>, sdk: BenchmarkPlan['participants'][number]):
	Pick<BenchmarkPlan, 'participants' | 'packageClosure' | 'renderEngine'> {
	const { wheelLock, engineVersion, archiveSha256, engineSha256 } = inputs;
	return {
		renderEngine: { version: engineVersion, archiveSha256: `sha256:${archiveSha256}`, executableSha256: `sha256:${engineSha256}` },
		participants: [sdk, {
			id: 'weasyprint', language: 'python', version: wheelLock.version, source: 'public-registry',
			artifact: 'weasyprint-wheels.registry.json', sha256: wheelLockPackageDigest(wheelLock.wheels) as Sha256,
		}],
		packageClosure: wheelLock.wheels.map(({ name, version, filename, sha256 }) => ({
			name, version, filename, sha256: `sha256:${sha256}` as Sha256, integrity: `sha256:${sha256}`,
		})),
	};
}
