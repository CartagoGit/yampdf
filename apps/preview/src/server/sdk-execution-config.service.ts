import { isAbsolute } from 'node:path';
import type { CompiledCapabilityCatalog } from '../../../../libs/capabilities/capability.model.ts';
import { selectSdkExecution } from '../../../../libs/capabilities/sdk-execution.model.ts';
import type { ProjectionDeadline } from './projection-boundary.model.ts';
import { ProjectionRuntimeError, projectionError } from './projection-resource.service.ts';
import { executeSdkRender, type SdkRenderEnvironment } from './sdk-execution.service.ts';

type BoundInstallation = SdkRenderEnvironment['installation'] & { readonly sha256: string };
const maxConfigBytes = 16 * 1024;
const identifier = /^[a-z][a-z0-9-]{0,40}$/u;
const revision = /^[a-f0-9]{40}$/u;
const digest = /^[a-f0-9]{64}$/u;
const version = /^v?\d+\.\d+\.\d+(?:\.\d+)?(?:[-+][\da-z.-]+)?$/iu;

function invalidConfig(): never {
	throw new Error('Invalid local Preview SDK installation manifest');
}

function record(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) invalidConfig();
	return value as Record<string, unknown>;
}

function field(value: unknown, pattern: RegExp): string {
	if (typeof value !== 'string' || value.length > 128 || !pattern.test(value)) invalidConfig();
	return value;
}

function localPath(value: unknown): string {
	if (typeof value !== 'string' || value.length > 4096 || value.includes('\0') || !isAbsolute(value)) invalidConfig();
	return value;
}

function artifactOrigin(value: unknown): 'package' | 'workspace' {
	if (value !== 'package' && value !== 'workspace') invalidConfig();
	return value;
}

function binary(value: unknown): SdkRenderEnvironment['engine'] {
	const entry = record(value);
	return { path: localPath(entry.path), sha256: field(entry.sha256, digest), version: field(entry.version, version) };
}

/**
 * Read an explicit, host-owned installation manifest once at server startup.
 * The expected hashes must come from the verified archives or workspace build.
 */
export async function previewSdkExecution(repositoryPath: string, manifestPath?: string) {
	if (manifestPath === undefined) return new PreviewSdkExecution(repositoryPath, new Map());
	const file = Bun.file(manifestPath);
	let configuration: Record<string, unknown>;
	try {
		if (!await file.exists() || file.size < 1 || file.size > maxConfigBytes) invalidConfig();
		const contents = await file.text();
		if (Buffer.byteLength(contents) > maxConfigBytes) invalidConfig();
		configuration = record(JSON.parse(contents));
	} catch {
		invalidConfig();
	}
	if (configuration.schema !== 1) invalidConfig();
	const installations = new Map<string, BoundInstallation>(
		Object.entries(record(configuration.installations)).map(([key, value]) => {
			const entry = record(value);
			const dotnet = entry.dotnet === undefined ? undefined : record(entry.dotnet);
			if (dotnet && key !== 'dotnet') invalidConfig();
			return [field(key, identifier), {
				directory: localPath(entry.directory),
				version: field(entry.version, version),
				origin: artifactOrigin(entry.origin),
				revision: field(entry.revision, revision),
				sha256: field(entry.sha256, digest),
				...(dotnet ? { dotnet: {
					archivePath: localPath(dotnet.archivePath),
					archiveSha256: field(dotnet.archiveSha256, digest),
					launcherSha256: field(dotnet.launcherSha256, digest),
					toolboxImageId: field(dotnet.toolboxImageId, /^sha256:[a-f0-9]{64}$/u),
				} } : {}),
			}];
		}),
	);
	const worker = { ...binary(configuration.worker), origin: artifactOrigin(record(configuration.worker).origin) };
	return new PreviewSdkExecution(repositoryPath, installations, {
		worker,
		engine: binary(configuration.engine),
	});
}

type SdkBinaries = Pick<SdkRenderEnvironment, 'worker' | 'engine'>;

class PreviewSdkExecution {
	constructor(
		private readonly repositoryPath: string,
		private readonly installations: ReadonlyMap<string, BoundInstallation>,
		private readonly binaries?: SdkBinaries,
	) {}

	selections(catalog: CompiledCapabilityCatalog) {
		return catalog.languages.filter(({ sdkExecution }) => sdkExecution !== undefined)
			.map(({ id, bindingId, sdkExecution }) => ({
				language: id,
				configured: sdkExecution?.runtime === 'dotnet' ? this.installations.get(bindingId)?.dotnet !== undefined : this.installations.has(bindingId),
			}));
	}

	async render(
		catalog: CompiledCapabilityCatalog,
		language: string,
		job: Record<string, unknown>,
		signal: AbortSignal,
		deadline?: ProjectionDeadline,
	) {
		const selection = selectSdkExecution(catalog, language, String(job.operation));
		if (!selection.ok) throw projectionError(selection.code, 'The selected SDK cannot execute this job');
		const installation = this.installations.get(selection.target.binding);
		if (!installation || !this.binaries) throw projectionError('RUNTIME_UNAVAILABLE', 'The selected SDK is not configured in this Preview');
		try {
			return await executeSdkRender(catalog, language, job, {
				repositoryPath: this.repositoryPath,
				installation,
				...this.binaries,
				signal,
				deadline,
			});
		} catch (error) {
			if (error instanceof ProjectionRuntimeError) throw error;
			throw projectionError('RUNTIME_UNAVAILABLE', 'The configured SDK or its renderer could not be verified');
		}
	}
}
