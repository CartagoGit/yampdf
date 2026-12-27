import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, constants, lstatSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { compileCapabilityCatalog, parseCoreCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import type { CompiledCapabilityCatalog, CompiledLanguageCapability } from '../../../libs/capabilities/capability.model.ts';
import { buildSdkOperationExample } from '../../../libs/capabilities/sdk-operation-examples.service.ts';
import { buildMergeBytesExample, buildSdkSourceSet, sdkExampleSetup, SDK_EXAMPLE_ONLY_LANGUAGES, SDK_LANGUAGES, type NeutralJob } from '../../../libs/capabilities/sdk-source.registry.ts';
import { resolvePackageDistributions } from '../../../libs/package-downloads/downloads.registry.ts';
import { parseJavaToolchainPin } from '../../../libs/native/java-toolchain.helper.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { parseFrames } from '../../../product/yampdf/bindings/ts/src/worker-frame.service.ts';
import { CONTRACT_VERSION } from '../../../product/yampdf/bindings/ts/src/version.constant.ts';

const CAPABILITY_OUTPUT_BYTES = 256 * 1024;
const CAPABILITY_TIMEOUT_MS = 3_000;

interface InstalledCatalogOptions {
	worker?: string;
	timeoutMs?: number;
}

function nativeCapabilityCatalog(worker: string, timeoutMs = CAPABILITY_TIMEOUT_MS): unknown {
	if (!statSync(worker).isFile()) throw new Error('Configured YamPdf worker must be a regular file');
	accessSync(worker, constants.X_OK);
	const result = spawnSync(worker, [], {
		input: `${JSON.stringify({ contractVersion: CONTRACT_VERSION, operation: 'capabilities' })}\n`,
		maxBuffer: CAPABILITY_OUTPUT_BYTES,
		timeout: timeoutMs,
		killSignal: 'SIGKILL',
	});
	if (result.error) throw new Error('YamPdf worker could not describe its capabilities', { cause: result.error });
	if (result.status !== 0) throw new Error(`YamPdf capability worker exited with ${result.status ?? result.signal}`);
	const [coreCatalog] = parseFrames(result.stdout, 1);
	return coreCatalog;
}

export function compileMcpCapabilityCatalog(root: string, coreCatalog?: unknown): Promise<CompiledCapabilityCatalog> {
	const installations = Object.fromEntries(
		resolvePackageDistributions(root).map(({ identity, installation }) => [identity.componentId, installation]),
	);
	return compileCapabilityCatalog(root, { coreCatalog, installations });
}

function boundedArchiveFile(path: string, maxBytes: number): Buffer | null {
	try {
		const info = lstatSync(path);
		return info.isFile() && info.size > 0 && info.size <= maxBytes ? readFileSync(path) : null;
	} catch {
		return null;
	}
}

function archiveSdkSetup(root: string, verifiedWorker: string) {
	const entries = new Map<string, string>();
	const sums = boundedArchiveFile(join(root, 'SHA256SUMS'), 256 * 1024)?.toString() ?? '';
	for (const line of sums.trimEnd().split('\n')) {
		const item = /^([a-f0-9]{64})  (.+)$/u.exec(line);
		if (!item) continue;
		const [, digest, member] = item;
		entries.set(member!, entries.has(member!) ? '' : digest!);
	}
	const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
	const readMember = (member: string): Buffer | null => {
		const digest = entries.get(member);
		if (!digest) return null;
		const bytes = boundedArchiveFile(join(root, member), 32 * 1024 * 1024);
		return bytes && sha256(bytes) === digest ? bytes : null;
	};
	const archivedWorker = join(root, 'yampdf-worker');
	const useArchivedWorker = resolve(verifiedWorker) === archivedWorker && Boolean(readMember('yampdf-worker'));
	return (language: CompiledLanguageCapability): string[] => {
		if (!useArchivedWorker) return [];
		if (language.id === 'go' && language.packageRef && readMember('bindings/go/go.mod')) {
			return [`Use a local go.mod replace for ${language.packageRef} pointing to bindings/go in this archive.`];
		}
		if (language.id === 'dotnet' && readMember('bindings/dotnet/src/YamPdf.csproj')) {
			return ['Reference bindings/dotnet/src/YamPdf.csproj from your application project inside this archive.'];
		}
		if (language.id !== 'java') return [];
		const pom = readMember('bindings/java/pom.xml');
		const clientJar = 'bindings/java/lib/yampdf-java.jar';
		if (!pom || !readMember(clientJar)) return [];
		try {
			const { jacksonCoreVersion, jacksonCoreSha256 } = parseJavaToolchainPin(pom.toString());
			const jacksonJar = `bindings/java/lib/jackson-core-${jacksonCoreVersion}.jar`;
			const jackson = readMember(jacksonJar);
			return jackson && sha256(jackson) === jacksonCoreSha256
				? [`Compile with ${clientJar} and ${jacksonJar} from this archive.`] : [];
		} catch {
			return [];
		}
	};
}

function withMcpSdkSetup(
	catalog: CompiledCapabilityCatalog,
	archiveSetup?: ReturnType<typeof archiveSdkSetup>,
): CompiledCapabilityCatalog {
	return {
		...catalog,
		languages: catalog.languages.map((language) => {
			const mergeExample = language.purpose === 'code-example';
			const { prerequisites, needsWorker, needsBrowser } = sdkExampleSetup(catalog, language.id, mergeExample ? 'merge' : 'render');
			const archive = mergeExample ? archiveSetup?.(language) ?? [] : [];
			return {
				...language,
				...(archive.length ? { installation: { kind: 'local', version: null } as const } : {}),
				setup: [
					...prerequisites,
					...archive,
					...(needsWorker ? [archive.length ? 'Set YAMPDF_WORKER to yampdf-worker from this archive.' : 'Set YAMPDF_WORKER to the compatible worker executable.'] : []),
					...(needsBrowser ? ['HTML rendering requires a compatible Chromium engine.'] : []),
				],
			};
		}),
	};
}

export async function installedCapabilityCatalog(root: string, options: InstalledCatalogOptions = {}) {
	const worker = resolve(options.worker ?? join(productPaths(root).core, 'target/release/yampdf-worker'));
	return withMcpSdkSetup(await compileMcpCapabilityCatalog(root, nativeCapabilityCatalog(worker, options.timeoutMs)));
}

export function packagedCapabilityCatalog(manifest: string, worker: string): CompiledCapabilityCatalog {
	const { languages, ...expected } = JSON.parse(readFileSync(manifest, 'utf8')) as CompiledCapabilityCatalog;
	const coreCatalog = parseCoreCatalog(nativeCapabilityCatalog(resolve(worker)));
	const definitions = (catalog: Omit<CompiledCapabilityCatalog, 'languages'>) => ({
		...catalog,
		operations: catalog.operations.map(({ available: _available, ...operation }) => operation),
	});
	if (!isDeepStrictEqual(definitions(coreCatalog), definitions(expected))) {
		throw new Error('The configured YamPdf worker differs from the package capability catalog');
	}
	return withMcpSdkSetup({ ...coreCatalog, languages }, archiveSdkSetup(dirname(dirname(resolve(manifest))), worker));
}

export const SDK_EXAMPLE_JOB = {
	contractVersion: 0,
	operation: 'render',
	html: '<main><h1>YamPdf</h1><p>Generated by the installed SDK.</p></main>',
	size: 'A5',
} satisfies NeutralJob;

export function sdkGuide(language: CompiledLanguageCapability, catalog: CompiledCapabilityCatalog) {
	if (language.purpose === 'code-example') {
		const id = SDK_EXAMPLE_ONLY_LANGUAGES.find((candidate) => candidate === language.id);
		const example = id && language.transport === 'local-worker' ? buildMergeBytesExample(id) : null;
		const examples = Object.keys(language.operations).map((operation) => buildSdkOperationExample(catalog, language.id, operation)).filter((candidate) => candidate !== null);
		return { ...language, example: example && { ...example, setup: language.setup }, examples };
	}
	const id = SDK_LANGUAGES.find((candidate) => candidate === language.id);
	const example = id ? buildSdkSourceSet(id, 'inline', SDK_EXAMPLE_JOB) : null;
	return { ...language, example: example && { ...example, setup: language.setup } };
}
