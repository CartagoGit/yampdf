#!/usr/bin/env bun
// YamPdf preview inspector server — explicitly launched local tool,
// localhost ONLY, no resident process by default. Renders through the Rust
// core via bun:ffi, measurements from the core inspect (lopdf, no Docker), saves
// explicitly (no overwrite by default). Business data (HTML/PDF) stays in
// memory only — never persisted automatically (product doc).
// Tools convention §3.1 (TS + Bun). Launch: bun run preview
// (builds the native core on demand — single deployable command).
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { h } from 'preact';
import { render as renderHtml } from 'preact-render-to-string';
import { BRAND_ASSET_DIRECTORY, BRAND_ASSETS } from '../../../../libs/app-shell/brand-assets.constant.ts';
import { buildBrandLogoVariants } from '../../../../libs/app-shell/brand-variants.service.ts';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, renameSync, statSync, watch, type FSWatcher } from 'node:fs';
import { copyFile } from 'node:fs/promises';
import { compileAsync } from 'sass';
import { createClientReload, type ClientDirectoryWatcher, type ClientInputWatches, type ClientReloadActivity } from './client-reload.service.ts';
import {
	nativeEngineStatusAsync, nativeImageEvidenceMetadataLimit, NativeError, prepareNativeWorker,
	type NativeEngineStatus, type NativeProjectionEvidence,
} from '../../../../libs/native/native.helper.ts';
import { createNeutralPublicationIdentity, createPublicationIdentity, type PublicationIdentity } from '../client/publication-identity.model.ts';
import { DocumentFingerprintService } from '../domain/document-fingerprint.service.ts';
import {
	createDocumentPublicationModel, type DocumentPublicationModel, type PublicationSdkReceipt, type SdkExecutionObservation, type SessionGeneration,
} from '../domain/document-publication.model.ts';
import type { ImageEvidenceDescriptor, PublishedImageEvidence } from '../domain/image-evidence.model.ts';
import { selectedStyleSourceFromUnknown, type SelectedStyleSource } from '../domain/selected-style.model.ts';
// The core's save, through the public binding: the preview demonstrates the
// same API a consumer uses, and keeps no second save implementation.
import { save as coreSave } from '../../../../product/yampdf/bindings/ts/src/index.ts';
import { mergeEncodedWithInspectionAsync, YamPdfBindingError, type MergeWork } from '../../../../product/yampdf/bindings/ts/src/client.service.ts';
import { expectedMergeRevision, MERGE_REQUEST_LIMIT, readMergeRequest } from './pdf-merge.service.ts';
import { PREVIEW_JSON_LIMIT, PREVIEW_REQUEST_BODY_TIMEOUT_MS, readBoundedJson } from './request-json.service.ts';
import { previewCapabilityCatalog } from './capabilities.service.ts';
import { selectSdkExecution } from '../../../../libs/capabilities/sdk-execution.model.ts';
import { previewSdkExecution } from './sdk-execution-config.service.ts';
import { DraftRenderService, DraftRenderUnavailable } from './draft-render.service.ts';
import { renderPreviewPdf } from './preview-pdf.service.ts';
import { renderLocalRepeatToFile, type LocalRepeatPublication } from './local-repeat-worker.service.ts';
import { previewPdfResponse } from './preview-pdf-response.service.ts';
import { reportOwnedPublicationCleanup, type LocalPdfPublication } from './local-pdf-publication.service.ts';
import { mergeLocalFiles, type LocalFileMergePublication, type LocalMergeMetrics } from './local-file-merge.service.ts';
import { LocalFileMergeSessions, type LocalFileMergeSessionLimits } from './local-file-merge-session.service.ts';
import { FILE_MERGE_CONTENT_TYPE, FILE_MERGE_UPLOAD_PATH, FILE_MERGE_UPLOAD_COMMIT_PATH } from '../domain/file-merge-upload.model.ts';
import { remainingProjectionTime, startProjectionDeadline } from './projection-resource.service.ts';
import { PREVIEW_VERSION } from './version.constant.ts';
import { PreviewChrome } from '../../../../libs/app-shell/preview-chrome.component.tsx';
import { PREVIEW_CHROME_TRANSLATIONS } from '../../../../libs/app-shell/preview-chrome.constant.ts';
import { requestedAppLocale, requestedAppTheme } from '../../../../libs/app-shell/preferences.service.ts';
import {
	compileTypeScriptProjectionSource,
	executeServerProjection,
	ProjectionRuntimeError,
	validateServerProjectionSource,
	type ServerProjectionRequest,
} from './projection-runtime.service.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const SERVER_PROJECTION_RUNTIMES = new Set<ServerProjectionRequest['runtime']>(['server-ts', 'server-js', 'server-php', 'server-python']);

const CLIENT_JAVASCRIPT = 'text/javascript; charset=utf-8';
const PREVIEW_CHUNK_PATH = /^\/preview-chunks\/[\w.-]+-[a-z0-9]+\.js$/u;

interface PreviewAssetRepresentation {
	readonly bytes: Uint8Array<ArrayBuffer>;
	readonly etag: string;
}

interface PreviewAsset {
	readonly contentType: string;
	readonly identity: PreviewAssetRepresentation;
	readonly gzip: PreviewAssetRepresentation;
}

interface PreviewClientAssets {
	readonly inputs: readonly string[];
	readonly app: PreviewAsset;
	readonly style: PreviewAsset;
	readonly chunks: ReadonlyMap<string, PreviewAsset>;
}

function isWorkspaceClientInput(root: string, input: string): boolean {
	const path = relative(root, input);
	const parts = path.split(sep);
	return path !== '' && !isAbsolute(path) && parts[0] !== '..' && !parts.includes('node_modules') && !parts.includes('.git');
}

function clientInputDirectories(root: string, inputs: readonly string[], buildError?: unknown): ClientInputWatches {
	const directories = new Map<string, { files: Set<string>; recoverDirectory: boolean }>();
	function watchName(directory: string, name: string | null): void {
		const subscription = directories.get(directory) ?? { files: new Set<string>(), recoverDirectory: false };
		if (name === null) subscription.recoverDirectory = true;
		else subscription.files.add(name);
		directories.set(directory, subscription);
	}

	for (const input of inputs) {
		if (isWorkspaceClientInput(root, input)) watchName(dirname(input), basename(input));
	}
	if (buildError instanceof AggregateError) {
		for (const diagnostic of buildError.errors) {
			if (!(diagnostic instanceof ResolveMessage) || !diagnostic.position?.file) continue;
			const { specifier } = diagnostic;
			if (!specifier.startsWith('./') && !specifier.startsWith('../')) continue;
			const input = resolve(dirname(diagnostic.position.file), specifier);
			if (!isWorkspaceClientInput(root, input)) continue;

			// A directory can be created with the dependency already inside it.
			// When it exists, watch it while Bun resolves the extension.
			let directory = dirname(input);
			let missingDirectory: string | null = null;
			while (directory !== root && !statSync(directory, { throwIfNoEntry: false })?.isDirectory()) {
				missingDirectory = basename(directory);
				directory = dirname(directory);
			}
			watchName(directory, missingDirectory);
		}
	}
	return directories;
}

function previewAsset(bytes: Uint8Array<ArrayBuffer>, contentType: string): PreviewAsset {
	const representation = (body: Uint8Array<ArrayBuffer>): PreviewAssetRepresentation => ({
		bytes: body,
		etag: `"${createHash('sha256').update(body).digest('hex')}"`,
	});
	return {
		contentType,
		identity: representation(bytes),
		gzip: representation(Bun.gzipSync(bytes)),
	};
}

function previewAssetEncoding(header: string | null): 'gzip' | 'identity' | null {
	// When the client sends no preference, use identity. An empty field explicitly asks for identity.
	if (!header) return 'identity';
	const weights = new Map<string, number>();
	for (const token of header.split(',')) {
		const match = /^\s*(gzip|x-gzip|identity|\*)\s*(?:;\s*q=(0(?:\.[0-9]{0,3})?|1(?:\.0{0,3})?))?\s*$/iu.exec(token);
		if (!match) continue;
		const coding = match[1]!.toLowerCase().replace(/^x-/u, '');
		const weight = match[2] === undefined ? 1 : Number(match[2]);
		weights.set(coding, Math.max(weights.get(coding) ?? 0, weight));
	}
	const wildcard = weights.get('*');
	const gzip = weights.get('gzip') ?? wildcard ?? 0;
	const identity = weights.get('identity') ?? (wildcard === 0 ? 0 : 1);
	if (gzip > 0 && gzip >= identity) return 'gzip';
	return identity > 0 ? 'identity' : null;
}

function ifNoneMatchMatches(header: string | null, etag: string): boolean {
	if (header === null) return false;
	if (header.trim() === '*') return true;
	const candidates = header.match(/(?:W\/)?"[^"]*"/gu) ?? [];
	return candidates.some((candidate) => candidate.replace(/^W\//u, '') === etag);
}

function previewAssetResponse(req: Request, asset: PreviewAsset): Response {
	if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
	const headers = new Headers({ 'cache-control': 'no-cache', vary: 'Accept-Encoding' });
	const encoding = previewAssetEncoding(req.headers.get('accept-encoding'));
	if (!encoding) return new Response(null, { status: 406, headers });
	const { bytes, etag } = asset[encoding];
	headers.set('content-type', asset.contentType);
	headers.set('etag', etag);
	if (encoding === 'gzip') headers.set('content-encoding', encoding);
	if (ifNoneMatchMatches(req.headers.get('if-none-match'), etag)) return new Response(null, { status: 304, headers });
	headers.set('content-length', String(bytes.byteLength));
	return new Response(req.method === 'HEAD' ? null : bytes, { headers });
}

function serverProjectionRuntime(value: unknown): ServerProjectionRequest['runtime'] | null {
	return typeof value === 'string' && SERVER_PROJECTION_RUNTIMES.has(value as ServerProjectionRequest['runtime'])
		? value as ServerProjectionRequest['runtime']
		: null;
}

export function publishImageEvidence(evidence: NativeProjectionEvidence | null, publicationId: string): PublishedImageEvidence | null {
	if (!evidence) return null;
	if ('available' in evidence) {
		return { ...evidence, publicationId, documents: [], sourceDescriptors: [] };
	}
	const descriptors = new Map<string, ImageEvidenceDescriptor>();
	const documents = evidence.documents.map((document) => {
		if (!document.evidence) return { sourceOrdinal: document.sourceOrdinal, evidence: null };
		const placements = document.evidence.placements.map((placement) => {
			const descriptor = {
				kind: placement.source.kind,
				mime: placement.source.mime,
				sha256: placement.source.sha256,
				pixelSha256: placement.source.pixelSha256,
				byteLength: placement.source.byteLength,
				widthPx: placement.natural.widthPx,
				heightPx: placement.natural.heightPx,
			};
			const descriptorId = createHash('sha256').update(JSON.stringify(descriptor)).digest('hex');
			descriptors.set(descriptorId, { id: descriptorId, ...descriptor });
			return {
				...placement,
				sourceId: `${document.sourceOrdinal}:${placement.placementId}`,
				sourceDescriptorId: descriptorId,
				publicationId,
			};
		});
		return { sourceOrdinal: document.sourceOrdinal, evidence: { ...document.evidence, placements } };
	});
	const published = { schemaVersion: 1 as const, publicationId, documents, sourceDescriptors: [...descriptors.values()] };
	if (Buffer.byteLength(JSON.stringify(published), 'utf8') <= nativeImageEvidenceMetadataLimit()) return published;
	return { schemaVersion: 1, publicationId, available: false, reason: 'metadataLimit', documents: [], sourceDescriptors: [] };
}

/**
 * The routes that CHANGE state: they render a document, run a projection or
 * write a file. They are declared ONCE, with the operation each one reports,
 * so the guard is a single decision and a route added later is in the set, or
 * visibly not in it.
 */
const STATE_CHANGING_ROUTES = new Map<string, string>([
	['/api/merge', 'merge'],
	[FILE_MERGE_UPLOAD_PATH, 'merge'],
	[FILE_MERGE_UPLOAD_COMMIT_PATH, 'merge'],
	['/api/render', 'render'],
	['/api/preview', 'preview'],
	['/api/session/commit', 'session.commit'],
	['/api/templates/export', 'templates.export'],
	['/api/save', 'save'],
	['/api/projection', 'projection'],
	['/api/projection/validate', 'projection'],
]);

/**
 * A request the preview refuses. The shape is the one the caller already
 * knows: a code, an operation and a message, with no sensitive data.
 */
class PreviewRequestError extends Error {
	constructor(readonly diagnostic: { code: string; operation: string; message: string }) {
		super(`[${diagnostic.code}] ${diagnostic.operation}: ${diagnostic.message}`);
	}
}

/**
 * The authorities the preview answers to. The server binds 127.0.0.1, but
 * the user may type `localhost` or `[::1]` in the browser, and those name
 * the SAME address — the Host header then carries the loopback name the
 * user typed, and the check must accept it.
 */
function ownHosts(port: number): string[] {
	return ['127.0.0.1', 'localhost', '[::1]'].map((host) => `${host}:${port}`);
}

/**
 * The guard.
 *
 * The Host header is checked against the address the server actually bound
 * to, and the check applies to EVERY route. In Bun.serve the request URL is
 * rebuilt FROM the Host header, so a check against `url.origin` compares the
 * caller against ITSELF: a rebound name (`Host: attacker.test`) agrees with
 * its own Origin and passes by construction. The Host check is what closes
 * that hole, and it closes the read side too — a rebound GET must not be
 * able to take the rendered PDF either.
 *
 * The Origin header is checked against the same address when it is present,
 * and a state-changing route REFUSES a request that carries none: every
 * browser sends Origin on a POST, so a missing Origin is not the preview's
 * own request.
 */
function assertTrustedRequest(req: Request, hosts: string[], operation: string, needsOrigin: boolean): void {
	const host = req.headers.get('host');
	if (host === null || !hosts.includes(host)) {
		throw new PreviewRequestError({ code: 'INVALID_ORIGIN', operation, message: 'the request must address the preview itself' });
	}
	const origin = req.headers.get('origin');
	if (needsOrigin && origin === null) {
		throw new PreviewRequestError({ code: 'INVALID_ORIGIN', operation, message: 'a state-changing request must carry its origin' });
	}
	if (origin !== null && !hosts.includes(origin.replace(/^https?:\/\//, ''))) {
		throw new PreviewRequestError({ code: 'INVALID_ORIGIN', operation, message: 'the request must come from the local preview origin' });
	}
}

export interface PreviewServer {
	port: number;
	url: string;
	stop(): void;
	stopAndWaitForClientBuild(): Promise<void>;
}

function publicationIdentityFromRequest(value: unknown, fallbackToken: string): PublicationIdentity {
	if (value === undefined) return createNeutralPublicationIdentity(fallbackToken);
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		throw new PreviewRequestError({ code: 'INVALID_INPUT', operation: 'session.commit', message: 'publication identity is invalid' });
	}
	const candidate = value as Record<string, unknown>;
	if ((candidate.templateId !== null && typeof candidate.templateId !== 'string')
		|| (candidate.applicationIntentId !== null && typeof candidate.applicationIntentId !== 'string')
		|| typeof candidate.publicationIndependentToken !== 'string') {
		throw new PreviewRequestError({ code: 'INVALID_INPUT', operation: 'session.commit', message: 'publication identity is invalid' });
	}
	try {
		return createPublicationIdentity(
			candidate.templateId as string | null,
			candidate.applicationIntentId as string | null,
			candidate.publicationIndependentToken,
		);
	} catch {
		throw new PreviewRequestError({ code: 'INVALID_INPUT', operation: 'session.commit', message: 'publication identity is invalid' });
	}
}

interface SessionInfo {
	readonly pages: number;
	readonly boxesMm: readonly { readonly w: number; readonly h: number }[];
	readonly encrypted: boolean;
	readonly repeatGeometry?: LocalRepeatPublication['geometry'];
}

/** One committed PDF and every identity/measurement field derived from it. */
interface FinalSessionSnapshot {
	readonly revision: number;
	readonly pdf: Buffer | LocalPdfPublication;
	readonly info: SessionInfo;
	readonly sourceKind: SessionSource['kind'];
	readonly job: Record<string, unknown> | null;
	readonly publication: DocumentPublicationModel;
	readonly generation: SessionGeneration;
	readonly imageEvidence: PublishedImageEvidence | null;
}

function pdfByteLength(pdf: Buffer | LocalPdfPublication): number {
	return pdf.byteLength;
}
type SessionSource = { kind: 'render'; job: Record<string, unknown>; editorSourceSha256?: string }
	| { kind: 'merge'; inputCount: number; inputBytes: number; sourceSha256: string };
const MAX_STAGED_RECORDS = 4;
const MAX_SUPERSEDED_STAGE_METADATA_BYTES = 16 * 1024 * 1024;

interface StagedSession {
	readonly execution?: SdkExecutionObservation;
	readonly kind: 'ready';
	readonly pdf: Buffer;
	readonly byteLength: number;
	readonly info: SessionInfo;
	readonly job: Record<string, unknown>;
	readonly selectedStyleSource: SelectedStyleSource | null;
	readonly renderDurationMs: number;
	readonly jobBytes: number;
	readonly requestSignal: AbortSignal;
	readonly projectionDeadline?: ReturnType<typeof startProjectionDeadline>;
	readonly imageEvidence: PublishedImageEvidence | null;
	readonly publicationId: string;
}

type StageEntry = StagedSession | { readonly kind: 'superseded'; readonly metadata: Buffer | null };

function stagedMetadata(staged: StagedSession) {
	const { info, job, byteLength, renderDurationMs, publicationId, imageEvidence, selectedStyleSource, execution } = staged;
	return { ok: true, info, job, byteLength, renderDurationMs, publicationId, imageEvidence, selectedStyleSource, execution };
}

function requestedSdk(value: unknown, operation: string): string | null {
	if (value === undefined || value === null || value === 'native') return null;
	if (typeof value !== 'string' || !/^[a-z][a-z0-9-]{0,40}$/u.test(value)) {
		throw new PreviewRequestError({ code: 'INVALID_INPUT', operation, message: 'SDK execution selection is invalid' });
	}
	return value;
}

function assertExecutionIntegrity(execution: SdkExecutionObservation, job: Record<string, unknown>, pdf: Buffer): void {
	if (execution.jobSha256 !== createHash('sha256').update(JSON.stringify(job)).digest('hex')
		|| execution.pdfSha256 !== createHash('sha256').update(pdf).digest('hex')) {
		throw new PreviewRequestError({ code: 'INVALID_EXECUTION_RECEIPT', operation: 'render', message: 'SDK receipt does not match the final job and PDF' });
	}
}

function compactSupersededStage(staged: StagedSession): StageEntry {
	const stylesheetBytes = staged.selectedStyleSource ? Buffer.byteLength(staged.selectedStyleSource.content) : 0;
	// The serialized job and stylesheet alone can already exceed the retention budget.
	if (staged.jobBytes + stylesheetBytes > MAX_SUPERSEDED_STAGE_METADATA_BYTES) return { kind: 'superseded', metadata: null };
	const json = JSON.stringify(stagedMetadata(staged));
	const metadata = Buffer.byteLength(json) <= MAX_SUPERSEDED_STAGE_METADATA_BYTES ? Buffer.from(json) : null;
	return { kind: 'superseded', metadata };
}

export async function createPreviewServer(opts: {
	port?: number;
	onMergeMetrics?: (metrics: MergeWork) => void;
	onLocalMergeMetrics?: (metrics: LocalMergeMetrics) => void;
	localMergeUploadLimits?: LocalFileMergeSessionLimits;
	projectionTimeoutMs?: number;
	draftScratchRoot?: string;
	clientSourceRoot?: string;
	watchClientDirectory?: ClientDirectoryWatcher;
	observeClientReload?: (activity: ClientReloadActivity) => void;
	sdkManifestPath?: string;
	readEngineStatus?: typeof nativeEngineStatusAsync;
} = {}): Promise<PreviewServer> {
	let finalSession: FinalSessionSnapshot | null = null;
	function retireFinalSession(): void {
		const previous = finalSession;
		finalSession = null;
		if (previous && !Buffer.isBuffer(previous.pdf)) void previous.pdf.release().catch(reportOwnedPublicationCleanup);
	}
	function replaceFinalSession(snapshot: FinalSessionSnapshot): void {
		retireFinalSession();
		finalSession = snapshot;
		void localMergeSessions.invalidateRevision().catch(reportOwnedPublicationCleanup);
	}
	const drafts = new DraftRenderService(opts.draftScratchRoot);
	const healthLifetime = new AbortController();
	const readEngineStatus = opts.readEngineStatus ?? nativeEngineStatusAsync;
	let pendingHealth: Promise<NativeEngineStatus> | null = null;
	function engineHealth(): Promise<NativeEngineStatus> {
		pendingHealth ??= readEngineStatus(healthLifetime.signal)
			.catch((error: unknown) => {
				// Keep the health endpoint's established diagnostic for a failed status probe.
				if (!(error instanceof NativeError) || error.diagnostic.code === 'ENGINE_UNAVAILABLE') throw error;
				throw new NativeError({ ...error.diagnostic, code: 'ENGINE_UNAVAILABLE' });
			})
			.finally(() => { pendingHealth = null; });
		return pendingHealth;
	}
	let mergeUploading = false;
	const fingerprintService = new DocumentFingerprintService();
	const stagedSessions = new Map<string, StageEntry>();
	let latestStagedToken: string | null = null;
	let pendingFinal: AbortController | null = null;
	const ROOT = join(HERE, '../../../..');
	const localMergeSessions = new LocalFileMergeSessions(join(ROOT, '.cache/yampdf'), () => finalSession?.revision ?? 0, opts.localMergeUploadLimits);
	let localMergeCleanup: Promise<void> | undefined;
	const sdkExecution = await previewSdkExecution(ROOT, opts.sdkManifestPath);
	const APP_ROOT = join(HERE, '../..');
	const clientSource = opts.clientSourceRoot ?? join(HERE, '../client');

	async function buildClientAssets(): Promise<PreviewClientAssets> {
		const bundle = await Bun.build({
			entrypoints: [join(clientSource, 'app.ui.tsx')],
			metafile: true,
			target: 'browser',
			format: 'esm',
			splitting: true,
			naming: { entry: 'app.js', chunk: 'preview-chunks/[name]-[hash].[ext]' },
			jsx: {
				factory: 'h',
				fragment: 'Fragment',
				runtime: 'automatic',
				importSource: 'preact',
			},
			minify: true,
		});
		if (!bundle.success) throw new Error(`UI build failed: ${bundle.logs.join('; ')}`);
		const style = await compileAsync(join(clientSource, 'styles/style.scss'), { style: 'compressed' });
		const entry = bundle.outputs.find((output) => output.kind === 'entry-point' && output.path === './app.js');
		if (!entry) throw new Error('UI build did not produce app.js');
		const chunks = new Map<string, PreviewAsset>();
		for (const output of bundle.outputs) {
			if (output === entry) continue;
			const path = output.path.slice(1);
			if (output.kind !== 'chunk' || !output.path.startsWith('./') || !PREVIEW_CHUNK_PATH.test(path) || chunks.has(path)) {
				throw new Error(`Unexpected UI build output: ${output.path}`);
			}
			chunks.set(path, previewAsset(new Uint8Array(await output.arrayBuffer()), CLIENT_JAVASCRIPT));
		}
		return {
			inputs: [
				...Object.keys(bundle.metafile!.inputs).map((path) => resolve(path)),
				...style.loadedUrls.filter(({ protocol }) => protocol === 'file:').map((url) => fileURLToPath(url)),
			],
			app: previewAsset(new Uint8Array(await entry.arrayBuffer()), CLIENT_JAVASCRIPT),
			style: previewAsset(new TextEncoder().encode(style.css), 'text/css; charset=utf-8'),
			chunks,
		};
	}

	const pendingLogoVariants = buildBrandLogoVariants(ROOT).catch((error: unknown) => {
		console.warn('[preview] Responsive logo unavailable. Using the source logo.', error);
		return [];
	});
	let clientAssets = await buildClientAssets();
	const logoVariants = await pendingLogoVariants;
	let previousClientChunks: ReadonlyMap<string, PreviewAsset> = new Map();
	// The installed worker is fixed for this server process and shared with every generation.
	const pdfWorker = previewAsset(
		new Uint8Array(await Bun.file(join(APP_ROOT, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs')).arrayBuffer()),
		CLIENT_JAVASCRIPT,
	);
	// Prepare before serving so a projection request never builds the worker inline.
	prepareNativeWorker();
	const liveClients = new Set<ReadableStreamDefaultController<Uint8Array>>();
	const liveEncoder = new TextEncoder();
	let stopped = false;
	let clientInputs: ClientInputWatches = new Map();
	let previousBuildFailed = false;
	const clientWatchers = new Map<string, ReturnType<ClientDirectoryWatcher>>();
	const watchClientDirectory: ClientDirectoryWatcher = opts.watchClientDirectory
		?? ((directory, onChange) => watch(directory, (_event, file) => onChange(file)));

	const reload = createClientReload({
		watchedInputs: () => clientInputs,
		observe: opts.observeClientReload,
		async rebuild(publicChanged) {
			const next = await buildClientAssets();
			if (stopped) return;
			watchClientInputs(next.inputs);
			const chunksChanged = next.chunks.size !== clientAssets.chunks.size
				|| [...next.chunks].some(([path, asset]) => clientAssets.chunks.get(path)?.identity.etag !== asset.identity.etag);
			const changed = chunksChanged
				|| next.app.identity.etag !== clientAssets.app.identity.etag
				|| next.style.identity.etag !== clientAssets.style.identity.etag;
			if (chunksChanged) previousClientChunks = clientAssets.chunks;
			clientAssets = next;
			if (changed || publicChanged || previousBuildFailed) notifyLiveClients('reload');
			previousBuildFailed = false;
		},
		reportError(error) {
			previousBuildFailed = true;
			console.error(`[preview hot reload] ${String((error as Error).message ?? error)}`);
			try {
				watchClientInputs(clientAssets.inputs, error);
			} catch (watchError) {
				console.error('[preview hot reload] Unable to update recovery watches', watchError);
			}
			notifyLiveClients('rebuild-error');
		},
	});

	function notifyLiveClients(message: 'reload' | 'rebuild-error' | 'session-merge'): void {
		const frame = liveEncoder.encode(`data: ${message}\n\n`);
		for (const client of liveClients) {
			try { client.enqueue(frame); }
			catch { liveClients.delete(client); }
		}
		reload.setSubscribed(liveClients.size > 0);
	}

	function watchClientInputs(inputs: readonly string[], buildError?: unknown): void {
		const next = clientInputDirectories(ROOT, inputs, buildError);
		const opened = new Map<string, ReturnType<ClientDirectoryWatcher>>();
		try {
			// Watch each directory once so an editor can replace an input atomically.
			for (const directory of next.keys()) {
				if (clientWatchers.has(directory)) continue;
				opened.set(directory, watchClientDirectory(directory, (file) => {
					const subscription = clientInputs.get(directory);
					if (subscription && (file === null || subscription.recoverDirectory || subscription.files.has(file))) reload.inputHint();
				}));
			}
		} catch (error) {
			for (const watcher of opened.values()) watcher.close();
			throw error;
		}
		for (const [directory, watcher] of clientWatchers) {
			if (next.has(directory)) continue;
			watcher.close();
			clientWatchers.delete(directory);
		}
		for (const [directory, watcher] of opened) clientWatchers.set(directory, watcher);
		clientInputs = next;
	}

	function json(body: unknown, status = 200): Response {
		return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
	}
	function errJson(e: unknown): Response {
		if (e instanceof DraftRenderUnavailable) return json({ ok: false, code: 'RUNTIME_UNAVAILABLE', operation: 'preview', message: e.message }, 503);
		if (e instanceof NativeError) return json({ ...e.diagnostic }, e.diagnostic.code === 'RUNTIME_TIMEOUT' ? 504 : 400);
		if (e instanceof YamPdfBindingError) {
			const status = e.diagnostic.code === 'ENGINE_UNAVAILABLE' ? 503
				: e.diagnostic.code === 'RENDER_TIMEOUT' || e.diagnostic.code === 'RUNTIME_TIMEOUT' ? 504
					: e.diagnostic.code === 'STALE_RENDER' || e.diagnostic.code === 'RUNTIME_CANCELLED' ? 409 : e.diagnostic.code === 'IO_ERROR' ? 500 : 400;
			return json({ ok: false, ...e.diagnostic }, status);
		}
		if (e instanceof PreviewRequestError) {
			const { code } = e.diagnostic;
			const status = code === 'INVALID_ORIGIN' ? 403 : code === 'STALE_RENDER' || code === 'RUNTIME_CANCELLED' ? 409 : 400;
			return json({ ok: false, ...e.diagnostic }, status);
		}
		if (e instanceof ProjectionRuntimeError) {
			const status = e.diagnostic.code === 'RUNTIME_TIMEOUT'
				? 504
				: e.diagnostic.code === 'RUNTIME_UNAVAILABLE'
					? 503
					: e.diagnostic.code === 'INVALID_ORIGIN'
						? 403
						: 400;
			return json({ ok: false, ...e.diagnostic }, status);
		}
		return json({ ok: false, code: 'IO_ERROR', operation: 'preview', message: String((e as Error).message ?? e).slice(0, 300) }, 500);
	}

	function cloneJob(job: Record<string, unknown>): Record<string, unknown> {
		return JSON.parse(JSON.stringify(job)) as Record<string, unknown>;
	}
	function assertPreviewRepeatOutput(job: Record<string, unknown>, operation: string): void {
		const repeat = job.repeat;
		const optedIn = repeat !== null && typeof repeat === 'object'
			&& (repeat as Record<string, unknown>).allowLargeOutput === true;
		if (job.operation === 'repeat' && (optedIn || Object.hasOwn(job, 'outputPath'))) {
			throw new PreviewRequestError({
				code: 'INVALID_INPUT', operation, message: 'file-backed repeat requires the local worker',
			});
		}
	}
	function sourceJobByteLength(job: Record<string, unknown>): number {
		return Buffer.byteLength(JSON.stringify(job), 'utf8');
	}
	function sourceRenderCount(job: Record<string, unknown>): number {
		if (job.operation === 'repeat') return 1;
		if (job.operation === 'renderBatch' && Array.isArray(job.documents)) return job.documents.length;
		return 1;
	}
	function selectedStyleSourceMetadata(value: unknown, operation = 'render'): SelectedStyleSource | null {
		const source = selectedStyleSourceFromUnknown(value);
		if (value !== undefined && value !== null && source === null) {
			throw new PreviewRequestError({ code: 'INVALID_INPUT', operation, message: 'selected stylesheet source is invalid' });
		}
		if (source && Buffer.byteLength(source.content, 'utf8') > PREVIEW_JSON_LIMIT) {
			throw new PreviewRequestError({ code: 'INVALID_INPUT', operation, message: 'selected stylesheet source exceeds the request limit' });
		}
		return source;
	}
	function sessionGeneration(
		pdf: Buffer | LocalPdfPublication,
		source: SessionSource,
		info: SessionInfo,
		renderDurationMs: number,
		publication: DocumentPublicationModel,
		selectedStyleSource: SelectedStyleSource | null,
		execution?: PublicationSdkReceipt,
	): SessionGeneration {
		const repeat = source.kind === 'render' && source.job.operation === 'repeat'
			&& source.job.repeat && typeof source.job.repeat === 'object'
			&& Number.isSafeInteger((source.job.repeat as Record<string, unknown>).count)
			? (() => {
				const copyCount = (source.job.repeat as Record<string, unknown>).count as number;
				return copyCount > 0 && info.pages % copyCount === 0
					? { copyCount, sourcePageCount: info.pages / copyCount, totalPageCount: info.pages, order: 'sequential' as const }
					: null;
			})()
			: null;
		return Object.freeze({
			...(execution ? { execution } : {}),
			byteLength: pdf.byteLength,
			sourceByteLength: source.kind === 'render' ? sourceJobByteLength(source.job) : source.inputBytes,
			renderDurationMs,
			sourceRenderCount: source.kind === 'render' ? sourceRenderCount(source.job) : 0,
			...(source.kind === 'merge' ? { mergeInputCount: source.inputCount } : {}),
			finalPageCount: info.pages,
			publicationId: publication.publicationId,
			...publication.identity,
			generationRevision: publication.revision,
			pdfSha256: publication.pdfSha256,
			sourceSha256: publication.sourceSha256,
			...(source.kind === 'render' && source.editorSourceSha256 !== undefined
				? { editorSourceSha256: source.editorSourceSha256 }
				: {}),
			selectedStyleSource,
			repeat,
		});
	}
	function deepFreeze<T>(value: T): T {
		if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
		for (const child of Object.values(value)) deepFreeze(child);
		return Object.freeze(value);
	}
	function nextPublicationId(suffix: string): string {
		return `session-${(finalSession?.revision ?? 0) + 1}-${suffix}`;
	}
	function fileFinalSnapshot(
		file: LocalRepeatPublication,
		job: Record<string, unknown>,
		started: number,
		selectedStyleSource: SelectedStyleSource | null,
		identity: PublicationIdentity,
	): FinalSessionSnapshot {
		const revision = (finalSession?.revision ?? 0) + 1;
		const publicationId = nextPublicationId('repeat');
		const source = selectedStyleSource ? { neutralJob: job, selectedStyleSource } : job;
		const sourceSha256 = createHash('sha256').update(JSON.stringify(source)).digest('hex');
		const publication = createDocumentPublicationModel(publicationId, revision, identity, { pdfSha256: file.pdfSha256, sourceSha256 });
		const info = {
			pages: file.geometry.totalPageCount,
			boxesMm: [],
			encrypted: false,
			repeatGeometry: file.geometry,
		} satisfies SessionInfo;
		const generation: SessionGeneration = {
			...publication.identity, ...publication,
			byteLength: file.byteLength, sourceByteLength: Buffer.byteLength(JSON.stringify(job)), renderDurationMs: Math.max(0, Math.round(performance.now() - started)), sourceRenderCount: 1,
			finalPageCount: file.geometry.totalPageCount, publicationId, generationRevision: revision, selectedStyleSource, editorSourceSha256: undefined, repeat: file.geometry,
		};
		return Object.freeze({ revision, pdf: file, info, sourceKind: 'render', job: structuredClone(job), publication, generation, imageEvidence: null });
	}
	function createFinalSessionSnapshot(
		pdf: Buffer,
		source: SessionSource,
		info: SessionInfo,
		renderDurationMs: number,
		publicationSuffix: string,
		identity: PublicationIdentity,
		imageEvidence: PublishedImageEvidence | null = null,
		selectedStyleSource: SelectedStyleSource | null = null,
		execution?: SdkExecutionObservation,
	): FinalSessionSnapshot {
		const revision = (finalSession?.revision ?? 0) + 1;
		const committedPdf = source.kind === 'render' ? Buffer.from(pdf) : pdf;
		const committedInfo = deepFreeze({
			...info,
			boxesMm: info.boxesMm.map((box) => ({ ...box })),
		});
		const committedJob = source.kind === 'render' ? deepFreeze(cloneJob(source.job)) : null;
		const fingerprints = source.kind === 'render'
			? fingerprintService.publication(committedPdf, selectedStyleSource
				? { neutralJob: committedJob!, selectedStyleSource }
				: committedJob!)
			: {
				pdfSha256: createHash('sha256').update(committedPdf).digest('hex'),
				sourceSha256: source.sourceSha256,
			};
		const publication = createDocumentPublicationModel(
			nextPublicationId(publicationSuffix),
			revision,
			identity,
			fingerprints,
		);
		if (execution) {
			if (!committedJob) throw new Error('SDK publication requires a render job');
			assertExecutionIntegrity(execution, committedJob, committedPdf);
		}
		return Object.freeze({
			revision,
			pdf: committedPdf,
			info: committedInfo,
			sourceKind: source.kind,
			job: committedJob,
			publication,
			generation: sessionGeneration(
				committedPdf,
				source,
				committedInfo,
				renderDurationMs,
				publication,
				selectedStyleSource,
				execution && deepFreeze({ ...execution, publicationId: publication.publicationId, revision }),
			),
			imageEvidence,
		});
	}
	function finalPdfResponse(snapshot: FinalSessionSnapshot, download = false, request?: Request): Response {
		return previewPdfResponse({
			generation: snapshot.generation,
			sourceKind: snapshot.sourceKind,
			body: (start, end) => Buffer.isBuffer(snapshot.pdf)
				? new Uint8Array(snapshot.pdf.subarray(start, end))
				: snapshot.pdf.body(start, end),
		}, download, request);
	}

	async function commitMerge(request: Request): Promise<Response> {
		const expectedRevision = expectedMergeRevision(request);
		if (expectedRevision !== (finalSession?.revision ?? 0)) {
			return json({ ok: false, code: 'STALE_RENDER', operation: 'merge', message: 'the preview changed before the merge' }, 409);
		}
		if (mergeUploading || localMergeSessions.active) {
			return json({ ok: false, code: 'STALE_RENDER', operation: 'merge', message: 'another PDF upload is already in progress' }, 409);
		}
		mergeUploading = true;
		try {
			if (request.headers.get('content-type')?.split(';')[0]?.trim() === FILE_MERGE_CONTENT_TYPE) {
				return await commitFileMerge(request, expectedRevision);
			}
			const inputsBase64 = await readMergeRequest(request);
			const afterUpload = mergePublicationGuard(expectedRevision, request.signal);
			if (afterUpload) return afterUpload;
			const started = performance.now();
			const merged = await mergeEncodedWithInspectionAsync(inputsBase64,
				opts.onMergeMetrics ? { includeMergeMetrics: true, signal: request.signal } : { signal: request.signal });
			const afterWorker = mergePublicationGuard(expectedRevision, request.signal);
			if (afterWorker) return afterWorker;
			return publishMerge(inputsBase64, merged, expectedRevision, request.signal, started);
		} catch (error) {
			if (request.signal.aborted) {
				return json({ ok: false, code: 'RUNTIME_CANCELLED', operation: 'merge', message: 'merge was cancelled' }, 409);
			}
			throw error;
		} finally {
			mergeUploading = false;
		}
	}

	async function commitFileMerge(request: Request, expectedRevision: number): Promise<Response> {
		const signal = AbortSignal.any([request.signal, healthLifetime.signal]);
		const startedAt = performance.now();
		return publishLocalFileMerge(signal, async () => ({
			file: await mergeLocalFiles(request, signal, join(ROOT, '.cache/yampdf'), () => {
				signal.throwIfAborted();
				if (expectedRevision !== (finalSession?.revision ?? 0)) throw new PreviewRequestError({
					code: 'STALE_RENDER', operation: 'merge', message: 'the preview changed before the merge was published',
				});
			}), startedAt, expectedRevision,
		}));
	}

	async function publishLocalFileMerge(signal: AbortSignal,
		finish: () => Promise<{ file: LocalFileMergePublication; startedAt: number; expectedRevision: number }>,
	): Promise<Response> {
		let file: LocalFileMergePublication | undefined;
		let published = false;
		try {
			const completed = await finish();
			file = completed.file;
			const guard = mergePublicationGuard(completed.expectedRevision, signal);
			if (guard) return guard;
			opts.onLocalMergeMetrics?.(file.metrics);
			const revision = (finalSession?.revision ?? 0) + 1;
			const identity = createNeutralPublicationIdentity(`merge:${randomUUID()}`);
			const publication = createDocumentPublicationModel(nextPublicationId('merge'), revision, identity, {
				pdfSha256: file.pdfSha256, sourceSha256: file.sourceSha256,
			});
			const source = { kind: 'merge' as const, inputCount: file.inputCount, inputBytes: file.inputBytes, sourceSha256: file.sourceSha256 };
			const info: SessionInfo = { pages: file.pages, boxesMm: [], encrypted: false };
			const generation = Object.freeze({
				...sessionGeneration(file, source, info, Math.max(0, Math.round(performance.now() - completed.startedAt)), publication, null),
				workerSha256: file.workerSha256,
				mergeTimings: Object.freeze({ uploadAndStagingMs: file.metrics.uploadAndStagingMs, workerCallMs: file.metrics.workerCallMs }),
			});
			const snapshot: FinalSessionSnapshot = Object.freeze({
				revision, pdf: file, info, sourceKind: 'merge', job: null, publication, generation, imageEvidence: null,
			});
			supersedePendingFinal();
			stagedSessions.clear();
			latestStagedToken = null;
			replaceFinalSession(snapshot);
			published = true;
			notifyLiveClients('session-merge');
			return json({ ok: true, final: true, revision, sourceKind: 'merge', pdfTransport: 'range', info, generation, pdfUrl: `/api/pdf?publicationId=${encodeURIComponent(generation.publicationId)}` });
		} finally {
			if (file && !published) await file.release().catch(reportOwnedPublicationCleanup);
		}
	}

	function mergePublicationGuard(expectedRevision: number, signal: AbortSignal): Response | null {
		if (signal.aborted) {
			return json({ ok: false, code: 'RUNTIME_CANCELLED', operation: 'merge', message: 'merge was cancelled' }, 409);
		}
		if (expectedRevision !== (finalSession?.revision ?? 0)) {
			return json({ ok: false, code: 'STALE_RENDER', operation: 'merge', message: 'the preview changed before the merge was published' }, 409);
		}
		return null;
	}

	function publishMerge(
		inputsBase64: readonly string[],
		merged: Awaited<ReturnType<typeof mergeEncodedWithInspectionAsync>>,
		expectedRevision: number,
		signal: AbortSignal,
		started: number,
	): Response {
		const { pdf, info, mergeMetrics } = merged;
		if (mergeMetrics) opts.onMergeMetrics?.(mergeMetrics);
		const sourceHash = createHash('sha256');
		let inputBytes = 0;
		for (const encoded of inputsBase64) {
			sourceHash.update(encoded).update('\0');
			const padding = encoded.endsWith('==') ? 2 : Number(encoded.endsWith('='));
			inputBytes += encoded.length / 4 * 3 - padding;
		}
		const identity = createNeutralPublicationIdentity(`merge:${randomUUID()}`);
		const snapshot = createFinalSessionSnapshot(
			pdf,
			{ kind: 'merge', inputCount: inputsBase64.length, inputBytes, sourceSha256: sourceHash.digest('hex') },
			info,
			Math.max(0, Math.round(performance.now() - started)),
			'merge',
			identity,
		);
		const beforePublication = mergePublicationGuard(expectedRevision, signal);
		if (beforePublication) return beforePublication;
		supersedePendingFinal();
		stagedSessions.clear();
		latestStagedToken = null;
		replaceFinalSession(snapshot);
		notifyLiveClients('session-merge');
		return finalPdfResponse(snapshot);
	}

	function supersedePendingFinal(): void {
		const previous = pendingFinal;
		pendingFinal = null;
		previous?.abort();
	}

	async function withFinalIntent<T>(
		requestSignal: AbortSignal,
		operation: 'render' | 'projection',
		work: (signal: AbortSignal) => Promise<T>,
		publish: (result: T) => Response | Promise<Response>,
	): Promise<Response> {
		const ensureConnected = () => {
			if (requestSignal.aborted) {
				throw new PreviewRequestError({ code: 'RUNTIME_CANCELLED', operation, message: 'the final render was cancelled' });
			}
		};
		ensureConnected();
		supersedePendingFinal();
		supersedeStagedSession();
		const owner = new AbortController();
		pendingFinal = owner;
		const ensureCurrent = () => {
			ensureConnected();
			if (owner !== pendingFinal) {
				throw new PreviewRequestError({ code: 'STALE_RENDER', operation, message: 'a newer final PDF superseded this render' });
			}
		};
		const signal = AbortSignal.any([requestSignal, owner.signal]);
		let result: T | undefined;
		try {
			result = await work(signal);
			ensureCurrent();
			return await publish(result);
		} catch (error) {
			if (result && typeof result === 'object' && 'release' in result && typeof (result as { release?: unknown }).release === 'function') {
				await (result as { release: () => Promise<void> }).release().catch(reportOwnedPublicationCleanup);
			}
			ensureCurrent();
			throw error;
		} finally {
			if (owner === pendingFinal) pendingFinal = null;
		}
	}

	function stageSession(
		pdf: Buffer,
		job: Record<string, unknown>,
		renderDurationMs: number,
		info: SessionInfo,
		requestSignal: AbortSignal,
		imageEvidence: NativeProjectionEvidence | null = null,
		selectedStyleSource: SelectedStyleSource | null = null,
		projectionDeadline?: ReturnType<typeof startProjectionDeadline>,
		execution?: SdkExecutionObservation,
	): { token: string; info: SessionInfo; byteLength: number; publicationId: string; imageEvidence: PublishedImageEvidence | null } {
		const token = randomUUID();
		const publicationId = nextPublicationId(token.slice(0, 8));
		const serializedJob = JSON.stringify(job);
		if (execution) assertExecutionIntegrity(execution, job, pdf);
		const next: StagedSession = {
			kind: 'ready', pdf, byteLength: pdf.byteLength, info, job: JSON.parse(serializedJob) as Record<string, unknown>,
			renderDurationMs, jobBytes: Buffer.byteLength(serializedJob),
			imageEvidence: deepFreeze(publishImageEvidence(imageEvidence, publicationId)),
			publicationId,
			selectedStyleSource,
			requestSignal,
			projectionDeadline,
			execution,
		};
		stagedSessions.set(token, next);
		latestStagedToken = token;
		for (const oldest of stagedSessions.keys()) {
			if (stagedSessions.size <= MAX_STAGED_RECORDS) break;
			stagedSessions.delete(oldest);
		}
		return { token, info, byteLength: pdf.byteLength, publicationId, imageEvidence: next.imageEvidence };
	}

	function supersedeStagedSession(): void {
		if (!latestStagedToken) return;
		const token = latestStagedToken;
		latestStagedToken = null;
		const previous = stagedSessions.get(token);
		if (previous?.kind !== 'ready') return;
		// Release the PDF and request ownership while keeping bounded stage metadata.
		stagedSessions.set(token, compactSupersededStage(previous));
		let retainedBytes = 0;
		for (const staged of stagedSessions.values()) {
			if (staged.kind === 'superseded') retainedBytes += staged.metadata?.byteLength ?? 0;
		}
		for (const [stagedToken, staged] of stagedSessions) {
			if (retainedBytes <= MAX_SUPERSEDED_STAGE_METADATA_BYTES) break;
			if (staged.kind !== 'superseded' || !staged.metadata) continue;
			retainedBytes -= staged.metadata.byteLength;
			stagedSessions.set(stagedToken, { kind: 'superseded', metadata: null });
		}
	}
	function commitSession(
		token: unknown,
		publicationIdentity: unknown,
		editorSourceSha256: unknown,
		commitSignal?: AbortSignal,
		commitDeadline?: ReturnType<typeof startProjectionDeadline>,
	): Response {
		if (typeof token !== 'string') return json({ ok: false, code: 'INVALID_INPUT', operation: 'session.commit', message: 'staged token is required' }, 400);
		if (editorSourceSha256 !== undefined && (typeof editorSourceSha256 !== 'string' || !/^[0-9a-f]{64}$/u.test(editorSourceSha256))) {
			return json({ ok: false, code: 'INVALID_INPUT', operation: 'session.commit', message: 'editor source fingerprint is invalid' }, 400);
		}
		const staged = stagedSessions.get(token);
		if (!staged) return json({ ok: false, code: 'INVALID_INPUT', operation: 'session.commit', message: 'staged PDF is no longer available' }, 409);
		if (staged.kind === 'superseded' || token !== latestStagedToken) {
			stagedSessions.delete(token);
			return json({ ok: false, code: 'STALE_RENDER', operation: 'session.commit', message: 'a newer final PDF superseded this staged render' }, 409);
		}
		try {
			ensureStagedRequestActive(staged);
			if (commitSignal && commitDeadline) ensureProjectionRequestActive(commitSignal, commitDeadline, 'commit');
		} catch (error) {
			stagedSessions.delete(token);
			if (latestStagedToken === token) latestStagedToken = null;
			throw error;
		}
		const identity = publicationIdentityFromRequest(publicationIdentity, `staged:${token}`);
		const snapshot = createFinalSessionSnapshot(
			staged.pdf,
			{ kind: 'render', job: staged.job, editorSourceSha256 },
			staged.info,
			staged.renderDurationMs,
			token.slice(0, 8),
			identity,
			staged.imageEvidence,
			staged.selectedStyleSource,
			staged.execution,
		);
		try {
			ensureStagedRequestActive(staged);
			if (commitSignal && commitDeadline) ensureProjectionRequestActive(commitSignal, commitDeadline, 'commit');
		} catch (error) {
			stagedSessions.delete(token);
			if (latestStagedToken === token) latestStagedToken = null;
			throw error;
		}
		stagedSessions.delete(token);
		latestStagedToken = null;
		replaceFinalSession(snapshot);
		return json({ ok: true, revision: snapshot.revision, info: snapshot.info, job: snapshot.job, generation: snapshot.generation, imageEvidence: snapshot.imageEvidence });
	}

	function ensureStagedRequestActive(staged: StagedSession): void {
		if (staged.projectionDeadline) {
			ensureProjectionRequestActive(staged.requestSignal, staged.projectionDeadline, 'commit');
		} else if (staged.requestSignal.aborted) {
			throw new PreviewRequestError({ code: 'RUNTIME_CANCELLED', operation: 'session.commit', message: 'the staged render was cancelled' });
		}
	}

	function ensureProjectionRequestActive(signal: AbortSignal, deadline: ReturnType<typeof startProjectionDeadline>, phase: string): void {
		if (signal.aborted) {
			throw new ProjectionRuntimeError({ code: 'RUNTIME_CANCELLED', operation: 'projection', message: `Projection was cancelled during ${phase}` });
		}
		remainingProjectionTime(deadline, phase);
	}

	const server = Bun.serve({
		hostname: '127.0.0.1', // localhost only — never exposed to the network
		port: opts.port ?? 4780,
		idleTimeout: 0,
		maxRequestBodySize: MERGE_REQUEST_LIMIT,
		async fetch(req) {
			const url = new URL(req.url);
			const hosts = ownHosts(server.port ?? opts.port ?? 4780);
			try {
				// The guard runs BEFORE the route dispatch, so it covers every
				// route — including the ones that only READ (a rebound GET
				// must not take the rendered PDF either) — and every route
				// that CHANGES state is guarded by one decision, not by a
				// call at each route.
				const operation = STATE_CHANGING_ROUTES.get(url.pathname);
				const changesState = operation !== undefined && req.method !== 'GET' && req.method !== 'HEAD';
				assertTrustedRequest(req, hosts, operation ?? 'preview', changesState);
				if (url.pathname === '/api/merge' && req.method === 'POST') {
					return await commitMerge(req);
				}
				if (url.pathname === FILE_MERGE_UPLOAD_PATH) {
					if (req.method === 'POST') {
						if (mergeUploading) return json({ ok: false, code: 'STALE_RENDER', operation: 'merge', message: 'another PDF upload is already in progress' }, 409);
						return json({ ok: true, upload: await localMergeSessions.begin(req) });
					}
					if (req.method === 'PUT') return json({ ok: true, upload: await localMergeSessions.append(req) });
					if (req.method === 'DELETE') {
						await localMergeSessions.cancel(req);
						return json({ ok: true });
					}
				}
				if (url.pathname === FILE_MERGE_UPLOAD_COMMIT_PATH && req.method === 'POST') {
					return await publishLocalFileMerge(AbortSignal.any([req.signal, healthLifetime.signal]), () => localMergeSessions.commit(req));
				}
				if (url.pathname === '/' || url.pathname === '/index.html') {
					const html = await Bun.file(join(HERE, '../../public/index.html')).text();
					const locale = requestedAppLocale(url.searchParams) ?? 'en';
					const theme = requestedAppTheme(url.searchParams) ?? 'brand';
					const chrome = renderHtml(h(PreviewChrome, {
						translateInPlace: true,
						responsiveLogo: logoVariants.length > 0,
						locale,
						theme,
						children: h('main', { id: 'preview-content', class: 'workspace app-shell__workspace', tabIndex: -1 }),
					}));
					const title = renderHtml(h('title', null, PREVIEW_CHROME_TRANSLATIONS.title[locale]));
					const localizedHtml = html.replace('<html lang="en" data-theme="brand">', `<html lang="${locale}" data-theme="${theme}">`)
						.replace('<title></title>', title);
					return new Response(localizedHtml.replace('<div id="preview-chrome"></div>', `<div id="preview-chrome">${chrome}</div>`), { headers: { 'content-type': 'text/html; charset=utf-8' } });
				}
				if (url.pathname === '/app.js') {
					return previewAssetResponse(req, clientAssets.app);
				}
				if (url.pathname === '/style.css') {
					return previewAssetResponse(req, clientAssets.style);
				}
				if (url.pathname.startsWith('/preview-chunks/')) {
					const chunk = clientAssets.chunks.get(url.pathname) ?? previousClientChunks.get(url.pathname);
					return chunk ? previewAssetResponse(req, chunk) : new Response('not found', { status: 404 });
				}
				if (url.pathname === '/__preview/events') {
					let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;
					const stream = new ReadableStream<Uint8Array>({
						start(controller) {
							streamController = controller;
							liveClients.add(controller);
							controller.enqueue(liveEncoder.encode(': connected\n\n'));
						reload.setSubscribed(true);
						},
						cancel() {
							if (streamController) liveClients.delete(streamController);
						reload.setSubscribed(liveClients.size > 0);
						},
					});
					return new Response(stream, { headers: {
						'content-type': 'text/event-stream; charset=utf-8',
						'cache-control': 'no-cache, no-transform',
						'connection': 'keep-alive',
					} });
				}
				const logoVariant = logoVariants.find(({ filename }) => url.pathname === `/${BRAND_ASSET_DIRECTORY}/${filename}`);
				if (logoVariant) {
					return new Response(logoVariant.bytes, { headers: { 'content-type': BRAND_ASSETS.logo.contentType } });
				}
				const brandAsset = url.pathname === '/favicon.svg' ? BRAND_ASSETS.favicon : Object.values(BRAND_ASSETS)
					.find(({ filename }) => url.pathname === `/${BRAND_ASSET_DIRECTORY}/${filename}`);
				if (brandAsset) {
					return new Response(Bun.file(join(ROOT, BRAND_ASSET_DIRECTORY, brandAsset.filename)), { headers: { 'content-type': brandAsset.contentType } });
				}
				if (url.pathname === '/branding/cartago.svg' || url.pathname === '/branding/cartago-current.svg') {
					const asset = url.pathname.slice('/branding/'.length);
					return new Response(Bun.file(join(ROOT, 'assets/branding', asset)), { headers: { 'content-type': 'image/svg+xml' } });
				}
				if (url.pathname.startsWith('/assets/preview/')) {
					const asset = url.pathname.slice('/assets/preview/'.length);
					if (!/^(?:flags|icons)\/[a-z0-9-]+\.svg$/i.test(asset)) return new Response('bad path', { status: 400 });
					const file = Bun.file(join(ROOT, 'assets/preview', asset));
					if (!(await file.exists())) return new Response('not found', { status: 404 });
					return new Response(file, { headers: { 'content-type': 'image/svg+xml; charset=utf-8' } });
				}
				if (url.pathname.startsWith('/template-assets/')) {
					const asset = url.pathname.slice('/template-assets/'.length);
					if (!/^[a-z0-9-]+\.webp$/i.test(asset)) return new Response('bad path', { status: 400 });
					const file = Bun.file(join(APP_ROOT, 'public/template-assets', asset));
					if (!(await file.exists())) return new Response('not found', { status: 404 });
					return new Response(file, { headers: { 'content-type': 'image/webp' } });
				}
				if (url.pathname === '/pdf.worker.js') {
					// pdf.js worker (Apache-2.0), served same-origin from the app workspace.
					return previewAssetResponse(req, pdfWorker);
				}
				// pdf.js v6 binary resources (fonts, CMaps, ICC profiles, wasm
				// decoders) — same-origin, no CDN, no runtime downloads.
				if (url.pathname.startsWith('/pdfjs/')) {
					const rel = url.pathname.slice('/pdfjs/'.length);
					if (rel.includes('..')) return new Response('bad path', { status: 400 });
					const base = join(APP_ROOT, 'node_modules/pdfjs-dist');
					const file = Bun.file(join(base, rel));
					if (!(await file.exists())) return new Response('not found', { status: 404 });
					const type = rel.endsWith('.wasm') ? 'application/wasm'
						: rel.endsWith('.bcmap') ? 'application/octet-stream'
						: rel.endsWith('.icc') ? 'application/vnd.iccprofile'
						: 'application/octet-stream';
					return new Response(file, { headers: { 'content-type': type } });
				}
				if (url.pathname === '/api/capabilities') {
					const catalog = await previewCapabilityCatalog(ROOT);
					return json(catalog);
				}
				if (url.pathname === '/api/health') {
					const status = await engineHealth();
					return json({
						ok: true,
						engine: { available: status.available, version: status.version, state: status.state },
						host: { system: process.platform, architecture: process.arch },
						sdkExecution: {
							selections: sdkExecution.selections(await previewCapabilityCatalog(ROOT)),
							final: finalSession?.generation.execution ?? null,
						},
						version: PREVIEW_VERSION,
					});
				}
				if (url.pathname === '/api/projection/validate' && req.method === 'POST') {
					const deadline = startProjectionDeadline(opts.projectionTimeoutMs);
					const uploadAllowance = Math.min(remainingProjectionTime(deadline, 'validation request upload'), PREVIEW_REQUEST_BODY_TIMEOUT_MS);
					const body = await readBoundedJson(req, 'projection', PREVIEW_JSON_LIMIT, uploadAllowance, 'RUNTIME_TIMEOUT') as { runtime?: unknown; code?: unknown };
					const runtime = body.runtime === 'browser-ts' ? body.runtime : serverProjectionRuntime(body.runtime);
					if (!runtime || typeof body.code !== 'string') {
						throw new ProjectionRuntimeError({ code: 'INVALID_INPUT', operation: 'projection', message: 'A supported validation runtime and projection source are required' });
					}
					remainingProjectionTime(deadline, 'validation source');
					if (runtime === 'browser-ts') {
						const javascript = await compileTypeScriptProjectionSource(body.code);
						req.signal.throwIfAborted();
						remainingProjectionTime(deadline, 'compiled validation source');
						return json({ ok: true, runtime, javascript });
					}
					await validateServerProjectionSource(runtime, body.code, { deadline, signal: req.signal });
					return json({ ok: true, runtime });
				}
				if (url.pathname === '/api/projection' && req.method === 'POST') {
					const deadline = startProjectionDeadline(opts.projectionTimeoutMs);
					const uploadAllowance = Math.min(remainingProjectionTime(deadline, 'request upload'), PREVIEW_REQUEST_BODY_TIMEOUT_MS);
					const body = await readBoundedJson(req, operation ?? 'projection', PREVIEW_JSON_LIMIT, uploadAllowance, 'RUNTIME_TIMEOUT') as Record<string, unknown>;
					const runtime = serverProjectionRuntime(body.runtime);
					if (!runtime || typeof body.code !== 'string' || !Array.isArray(body.data) || !body.baseDocument || typeof body.baseDocument !== 'object') {
						throw new ProjectionRuntimeError({ code: 'INVALID_INPUT', operation: 'projection', message: 'Invalid server projection request' });
					}
					const final = body.final === true;
					const stageFinal = body.stageFinal === true;
					const selection = requestedSdk(body.sdkExecution, 'projection');
					const catalog = selection ? await previewCapabilityCatalog(ROOT) : null;
					if (selection && catalog) {
						const sdk = selectSdkExecution(catalog, selection, 'renderBatch');
						if (!sdk.ok) throw new PreviewRequestError({ code: sdk.code, operation: 'projection', message: 'The selected SDK cannot execute projected render batches' });
					}
					if (selection && !final && !stageFinal) {
						throw new PreviewRequestError({ code: 'INVALID_INPUT', operation: 'projection', message: 'SDK execution requires an explicit final render' });
					}
					if (body.repeatOrder !== undefined && body.repeatOrder !== 'sequential' && body.repeatOrder !== 'interleaved') {
						throw new ProjectionRuntimeError({ code: 'INVALID_INPUT', operation: 'projection', message: 'Invalid repeat order' });
					}
					const selectedStyleSource = selectedStyleSourceMetadata(body.selectedStyleSource, 'projection');
					const projectionRequest = {
						runtime,
						code: body.code,
						data: body.data,
						assets: body.assets && typeof body.assets === 'object' ? body.assets as Record<string, string> : {},
						baseDocument: body.baseDocument as ServerProjectionRequest['baseDocument'],
						repeatOrder: body.repeatOrder as ServerProjectionRequest['repeatOrder'],
					};
					const publish = (result: Awaited<ReturnType<typeof executeServerProjection>>) => {
						const { execution, ...projection } = result;
						const renderDurationMs = Math.max(0, Math.round(performance.now() - deadline.startedAtMs));
						const pdf = Buffer.from(result.pdfBase64, 'base64');
						let revision: number | undefined;
						let stagedToken: string | undefined;
						let info: SessionInfo | null = null;
						let publishedEvidence: PublishedImageEvidence | null = null;
						let publishedExecution: PublicationSdkReceipt | undefined;
						if (stageFinal) {
							ensureProjectionRequestActive(req.signal, deadline, 'staging');
							const staged = stageSession(pdf, result.job as unknown as Record<string, unknown>, renderDurationMs, result.info, req.signal, result.imageEvidence, selectedStyleSource, deadline, execution);
							try {
								ensureProjectionRequestActive(req.signal, deadline, 'staging');
							} catch (error) {
								stagedSessions.delete(staged.token);
								if (latestStagedToken === staged.token) latestStagedToken = null;
								throw error;
							}
							stagedToken = staged.token;
							info = staged.info;
							publishedEvidence = staged.imageEvidence;
						} else if (final) {
							ensureProjectionRequestActive(req.signal, deadline, 'commit');
							publishedEvidence = deepFreeze(publishImageEvidence(result.imageEvidence, nextPublicationId('direct')));
							const snapshot = createFinalSessionSnapshot(
								pdf,
								{ kind: 'render', job: result.job as unknown as Record<string, unknown> },
								result.info,
								renderDurationMs,
								'direct',
								publicationIdentityFromRequest(body.publicationIdentity, `direct:${randomUUID()}`),
								publishedEvidence,
								selectedStyleSource,
								execution,
							);
							ensureProjectionRequestActive(req.signal, deadline, 'commit');
							stagedSessions.clear();
							latestStagedToken = null;
							replaceFinalSession(snapshot);
							revision = snapshot.revision;
							info = snapshot.info;
							publishedEvidence = snapshot.imageEvidence;
							publishedExecution = snapshot.generation.execution;
						} else {
							ensureProjectionRequestActive(req.signal, deadline, 'response');
							info = result.info;
						}
						return json({ ok: true, ...projection, imageEvidence: publishedEvidence, final, revision, stagedToken, info, execution: publishedExecution }, 200);
					};
					if (final || stageFinal) {
						return await withFinalIntent(req.signal, 'projection', async (signal) => {
							return await executeServerProjection(projectionRequest, {
								deadline,
								signal,
								includeImageEvidence: !selection,
								renderWithSdk: selection && catalog
									? async (job, renderDeadline) => await sdkExecution.render(catalog, selection, job as unknown as Record<string, unknown>, signal, renderDeadline)
									: undefined,
							});
						}, publish);
					}
					return publish(await executeServerProjection(projectionRequest, { deadline, signal: req.signal }));
				}
				if (url.pathname === '/api/templates/export' && req.method === 'POST') {
					const form = await req.formData();
					const archive = String(form.get('archive') ?? '');
					if (archive.length === 0 || archive.length > 5_000_000) {
						return json({ ok: false, code: 'INVALID_INPUT', operation: 'templates.export', message: 'invalid template archive' }, 400);
					}
					let parsed: { format?: unknown; templates?: unknown };
					try { parsed = JSON.parse(archive) as typeof parsed; }
					catch { return json({ ok: false, code: 'INVALID_INPUT', operation: 'templates.export', message: 'invalid template archive' }, 400); }
					if (parsed.format !== 'yampdf-templates' || !Array.isArray(parsed.templates)) {
						return json({ ok: false, code: 'INVALID_INPUT', operation: 'templates.export', message: 'invalid template archive' }, 400);
					}
					return new Response(archive, {
						headers: {
							'content-type': 'application/json; charset=utf-8',
							'content-disposition': 'attachment; filename="yampdf-templates.json"',
							'cache-control': 'no-store',
						},
					});
				}
				if (url.pathname === '/api/preview' && req.method === 'POST') {
					const job = await readBoundedJson(req, operation ?? 'preview', PREVIEW_JSON_LIMIT) as Record<string, unknown>;
					const canonicalJob = { ...job, contractVersion: 0, operation: job.operation ?? 'render' };
					assertPreviewRepeatOutput(canonicalJob, 'preview');
					const { pdf, pages } = await drafts.render(canonicalJob, req.signal);
					return new Response(pdf, {
						headers: {
							'content-type': 'application/pdf',
							'cache-control': 'no-store',
							'x-yampdf-draft': '1',
							'x-yampdf-pages': String(pages),
						},
					});
				}
				if (url.pathname === '/api/render' && req.method === 'POST') {
					const parsedRequestBody = await readBoundedJson(req, operation ?? 'preview', PREVIEW_JSON_LIMIT);
					if (!parsedRequestBody || typeof parsedRequestBody !== 'object' || Array.isArray(parsedRequestBody)) {
						throw new PreviewRequestError({ code: 'INVALID_INPUT', operation: 'render', message: 'render request is invalid' });
					}
					const requestBody = parsedRequestBody as Record<string, unknown>;
					const stagedMode = url.searchParams.get('staged') === '1';
					const largeRepeatMode = url.searchParams.get('largeRepeat') === '1';
					const wrapped = (stagedMode || largeRepeatMode || Object.hasOwn(requestBody, 'sdkExecution')) && Object.hasOwn(requestBody, 'job');
					const selection = requestedSdk(requestBody.sdkExecution, 'render');
					const job = (wrapped ? requestBody.job : requestBody) as Record<string, unknown>;
					const selectedStyleSource = wrapped ? selectedStyleSourceMetadata(requestBody.selectedStyleSource) : null;
					const requestedIdentity = wrapped
						? publicationIdentityFromRequest(requestBody.publicationIdentity, `repeat:${randomUUID()}`)
						: createNeutralPublicationIdentity(`repeat:${randomUUID()}`);
					if (!job || typeof job !== 'object' || Array.isArray(job)) {
						throw new PreviewRequestError({ code: 'INVALID_INPUT', operation: 'render', message: 'render job is invalid' });
					}
					const canonicalJob = { ...job, contractVersion: 0, operation: job.operation ?? 'render' };
					if (largeRepeatMode) {
						if (selection) throw new PreviewRequestError({ code: 'UNSUPPORTED_SDK_OPERATION', operation: 'render', message: 'The selected SDK cannot publish a file-backed repeat' });
						if (stagedMode || canonicalJob.operation !== 'repeat') throw new PreviewRequestError({ code: 'INVALID_INPUT', operation: 'render', message: 'largeRepeat requires a direct repeat render' });
						const started = performance.now();
						return await withFinalIntent(req.signal, 'render', (signal) => renderLocalRepeatToFile(canonicalJob, signal, { scratchRoot: join(ROOT, '.cache/yampdf') }), async (file) => {
							const snapshot = fileFinalSnapshot(file, canonicalJob, started, selectedStyleSource, requestedIdentity);
							replaceFinalSession(snapshot);
							stagedSessions.clear();
							latestStagedToken = null;
							if (url.searchParams.get('receipt') === '1') {
								return json({ ok: true, final: true, revision: snapshot.revision, info: snapshot.info, generation: snapshot.generation, pdfUrl: `/api/pdf?publicationId=${encodeURIComponent(snapshot.generation.publicationId)}` });
							}
							return finalPdfResponse(snapshot, false, req);
						});
					}
					assertPreviewRepeatOutput(canonicalJob, 'render');
					const imageEvidenceRequested = url.searchParams.get('imageEvidence') === '1';
					return await withFinalIntent(req.signal, 'render', async (signal) => {
						const catalog = selection ? await previewCapabilityCatalog(ROOT) : null;
						return await renderPreviewPdf(canonicalJob, signal, imageEvidenceRequested,
							selection && catalog ? (renderSignal) => sdkExecution.render(catalog, selection, canonicalJob, renderSignal) : undefined);
					}, ({ pdf, imageEvidence, info, renderDurationMs, execution }) => {
						if (stagedMode) {
							const staged = stageSession(pdf, canonicalJob, renderDurationMs, info, req.signal, imageEvidence, selectedStyleSource, undefined, execution);
							return new Response(new Uint8Array(pdf), { headers: {
								'content-type': 'application/pdf',
								'x-yampdf-pages': String(staged.info.pages),
								'x-yampdf-byte-length': String(staged.byteLength),
								'x-yampdf-publication-id': staged.publicationId,
								'x-yampdf-staged-token': staged.token,
							} });
						}
						const snapshot = createFinalSessionSnapshot(
							pdf,
							{ kind: 'render', job: canonicalJob },
							info,
							renderDurationMs,
							'direct',
							wrapped ? requestedIdentity : createNeutralPublicationIdentity(`direct:${randomUUID()}`),
							deepFreeze(publishImageEvidence(imageEvidence, nextPublicationId('direct'))),
							selectedStyleSource,
							execution,
						);
						stagedSessions.clear();
						latestStagedToken = null;
						replaceFinalSession(snapshot);
						return new Response(new Uint8Array(pdf), { headers: {
							'content-type': 'application/pdf',
							'x-yampdf-pages': String(snapshot.info.pages),
							'x-yampdf-revision': String(snapshot.revision),
						} });
					});
				}
				if (url.pathname === '/api/session/stage' && req.method === 'GET') {
					const token = url.searchParams.get('token');
					if (!token) return json({ ok: false, code: 'INVALID_INPUT', operation: 'session.stage', message: 'staged token is required' }, 400);
					const staged = stagedSessions.get(token);
					if (staged?.kind === 'ready') return json(stagedMetadata(staged));
					if (staged?.metadata) return new Response(new Uint8Array(staged.metadata), { headers: { 'content-type': 'application/json; charset=utf-8' } });
					return json({ ok: false, code: 'INVALID_INPUT', operation: 'session.stage', message: staged ? 'staged metadata is no longer available' : 'staged PDF is no longer available' }, 409);
				}
				if (url.pathname === '/api/session/commit' && req.method === 'POST') {
					const commitDeadline = startProjectionDeadline(opts.projectionTimeoutMs);
					const uploadAllowance = Math.min(remainingProjectionTime(commitDeadline, 'commit request upload'), PREVIEW_REQUEST_BODY_TIMEOUT_MS);
					const body = await readBoundedJson(req, 'session.commit', PREVIEW_JSON_LIMIT, uploadAllowance, 'RUNTIME_TIMEOUT') as {
						token?: unknown;
						publicationIdentity?: unknown;
						editorSourceSha256?: unknown;
					};
					return commitSession(body.token, body.publicationIdentity, body.editorSourceSha256, req.signal, commitDeadline);
				}
				if (url.pathname === '/api/session') {
					return json({
						ok: true,
						revision: finalSession?.revision ?? 0,
						hasPdf: finalSession !== null,
						sourceKind: finalSession?.sourceKind ?? null,
						pdfTransport: finalSession && (Buffer.isBuffer(finalSession.pdf) ? 'bytes' : 'range'),
						info: finalSession?.info ?? null,
						job: finalSession?.job ?? null,
						generation: finalSession?.generation ?? null,
						imageEvidence: finalSession?.imageEvidence ?? null,
					});
				}
				if (url.pathname === '/api/inspect') {
					if (!finalSession) return json({ ok: false, code: 'INVALID_INPUT', operation: 'inspect', message: 'nothing rendered yet' }, 400);
					return json({ ok: true, ...finalSession.info });
				}
				if (url.pathname === '/api/pdf') {
					// The last rendered PDF, served inline so the browser's real PDF
					// viewer can open it in a tab, or download it for any reader.
					const publicationId = url.searchParams.get('publicationId');
					if (publicationId !== null && publicationId !== finalSession?.generation.publicationId) {
						return json({ ok: false, code: 'STALE_RENDER', operation: 'pdf', message: 'the requested PDF publication is no longer available' }, 404);
					}
					if (!finalSession) return json({ ok: false, code: 'INVALID_INPUT', operation: 'pdf', message: 'nothing rendered yet' }, 400);
					return finalPdfResponse(finalSession, url.searchParams.get('download') === '1', req);
				}
				if (url.pathname === '/api/save' && req.method === 'POST') {
					if (!finalSession) return json({ ok: false, code: 'INVALID_INPUT', operation: 'save', message: 'nothing rendered yet' }, 400);
     const { path, overwrite } = await readBoundedJson(req, 'save', PREVIEW_JSON_LIMIT) as { path: string; overwrite?: boolean };
     // The write happens in the CORE (the worker calls the core's save),
     // so the guarantee is the core's: an exclusive create that never
     // replaces an existing file. The preview keeps no second save
     // implementation that could drift from it.
     if (!Buffer.isBuffer(finalSession.pdf)) {
      	throw new PreviewRequestError({ code: 'INVALID_INPUT', operation: 'save', message: 'file-backed publication must be downloaded before saving' });
     }
     const saved = coreSave(finalSession.pdf, path, { overwrite: overwrite === true });
     return json({ ok: true, path: saved, bytes: finalSession.pdf.length });
				}
				return json({ ok: false, code: 'INVALID_INPUT', operation: 'preview', message: 'unknown route' }, 404);
			} catch (e) { return errJson(e); }
		},
	});

	let publicWatcher: FSWatcher | undefined;
	try {
		publicWatcher = watch(join(APP_ROOT, 'public'), { recursive: true }, reload.publicHint);
		watchClientInputs(clientAssets.inputs);
		reload.initialize();
	} catch (error) {
		reload.stop();
		publicWatcher?.close();
		for (const watcher of clientWatchers.values()) watcher.close();
		healthLifetime.abort();
		server.stop(true);
		drafts.close();
		throw error;
	}

	function stop(): void {
		if (stopped) return;
		stopped = true;
		healthLifetime.abort();
		localMergeCleanup = localMergeSessions.stop().catch(reportOwnedPublicationCleanup);
		supersedePendingFinal();
		retireFinalSession();
		drafts.close();
		reload.stop();
		publicWatcher?.close();
		for (const watcher of clientWatchers.values()) watcher.close();
		clientWatchers.clear();
		for (const client of liveClients) {
			try { client.close(); } catch {}
		}
		liveClients.clear();
		server.stop(true);
	}
	return {
		port: server.port ?? opts.port ?? 4780,
		url: `http://127.0.0.1:${server.port ?? opts.port ?? 4780}`,
		stop,
		async stopAndWaitForClientBuild() {
			stop();
			await Promise.all([reload.waitForIdle(), localMergeCleanup]);
		},
	};
}

if (import.meta.main) {
	const s = await createPreviewServer({
		port: Number(process.env.YAMPDF_PREVIEW_PORT ?? 4780),
		sdkManifestPath: process.env.YAMPDF_PREVIEW_SDK_INSTALLATIONS,
	});
	console.log(`YamPdf preview inspector: ${s.url} (localhost only; Ctrl+C to stop)`);
}
