import jobSchema from '../../../../product/yampdf/core/contract/job.schema.json';
import { DEFAULT_IMAGE_OPTIMIZATION, type ImageOptimizationPolicy } from './image-optimization.model.ts';
import type { GenerationMetadata } from './document-metrics.ui.ts';
import { imageEvidenceForPublication, type PublishedImageEvidence } from '../domain/image-evidence.model.ts';
import type { PublicationSdkReceipt } from '../domain/document-publication.model.ts';

export type { GenerationMetadata } from './document-metrics.ui.ts';

export type DocumentStyleType = 'css' | 'scss' | 'sass' | 'less';
export type DocumentProjectionRuntime = 'ts' | 'js' | 'web-ts' | 'web-js' | 'php' | 'python' | 'c' | 'c-job';
export type RepeatOrder = 'sequential' | 'interleaved';
export type PageSizeValue = string | [string, string];

export const MAX_PREVIEW_REPEAT_COUNT = jobSchema.definitions.defaultRepeatCount.maximum;

export function isSupportedRepeatCount(count: number): boolean {
	return Number.isSafeInteger(count) && count >= 1 && count <= MAX_PREVIEW_REPEAT_COUNT;
}

export interface DocumentState {
	html: string;
	css: string;
	styleType: DocumentStyleType;
	size: PageSizeValue;
	pageSizeValid: boolean;
	imageOptimization: ImageOptimizationPolicy;
	dataJson: string;
	dataVariantRowIndex: number | null;
	projection: string;
	projectionRuntime: DocumentProjectionRuntime;
	sdkExecution: string | null;
	templateId: string | null;
	dataPresetId: string | null;
	mediaArchive: string;
	repeatEnabled: boolean;
	repeatCount: number;
	repeatOrder: RepeatOrder;
	allowLargeOutput: boolean;
	livePreview: boolean;
}

export type DocumentStatePatch = Partial<DocumentState>;
export interface DocumentStateToken {
	revision: number;
	fingerprint: string;
}

export interface FinalDocumentPublication {
	readonly execution?: PublicationSdkReceipt;
	readonly neutralJob: unknown;
	readonly selectedStyleSource: { readonly language: DocumentStyleType; readonly content: string } | null;
	readonly imageEvidence?: PublishedImageEvidence | null;
	readonly generation: GenerationMetadata;
}

export interface FinalDocumentSnapshot extends FinalDocumentPublication {
	readonly revision: number | null;
	readonly fingerprint: string | null;
}

function copyFinalSnapshot(snapshot: FinalDocumentSnapshot): FinalDocumentSnapshot {
	return Object.freeze({
		revision: snapshot.revision,
		fingerprint: snapshot.fingerprint,
		neutralJob: structuredClone(snapshot.neutralJob),
		selectedStyleSource: snapshot.selectedStyleSource === null ? null : Object.freeze({ ...snapshot.selectedStyleSource }),
		...(snapshot.execution ? { execution: Object.freeze({
			...snapshot.execution,
			engine: Object.freeze({ ...snapshot.execution.engine }),
			worker: Object.freeze({ ...snapshot.execution.worker }),
		}) } : {}),
		...(snapshot.imageEvidence === undefined ? {} : {
			imageEvidence: imageEvidenceForPublication(snapshot.imageEvidence, snapshot.generation.publicationId),
		}),
		generation: Object.freeze({ ...snapshot.generation }),
	});
}

export const DEFAULT_DOCUMENT_STATE: Readonly<DocumentState> = Object.freeze({
	html: '',
	css: '',
	styleType: 'css',
	size: 'A4',
	pageSizeValid: true,
	imageOptimization: DEFAULT_IMAGE_OPTIMIZATION,
	dataJson: '[]',
	dataVariantRowIndex: null,
	projection: '',
	projectionRuntime: 'web-ts',
	sdkExecution: null,
	templateId: null,
	dataPresetId: null,
	mediaArchive: '',
	repeatEnabled: false,
	repeatCount: 1,
	repeatOrder: 'sequential',
	allowLargeOutput: false,
	livePreview: true,
});

function copyState(state: Readonly<DocumentState>): DocumentState {
	return {
		...state,
		size: Array.isArray(state.size) ? [...state.size] : state.size,
		imageOptimization: { ...state.imageOptimization },
	};
}

function normalizedState(state: Readonly<DocumentState>): DocumentState {
	const copied = copyState(state);
	copied.dataVariantRowIndex = Number.isSafeInteger(copied.dataVariantRowIndex) && (copied.dataVariantRowIndex ?? -1) >= 0
		? copied.dataVariantRowIndex
		: null;
	copied.repeatOrder = copied.repeatOrder === 'interleaved' ? 'interleaved' : 'sequential';
	copied.allowLargeOutput = copied.allowLargeOutput === true;
	return copied;
}

export function fingerprintDocument(state: Readonly<DocumentState>): string {
	return JSON.stringify([
		state.html,
		state.css,
		state.styleType,
		Array.isArray(state.size) ? [...state.size] : state.size,
		state.pageSizeValid,
		state.imageOptimization.mode,
		state.imageOptimization.mode === 'lossy' ? state.imageOptimization.qualityPercent : null,
		state.dataJson,
		state.dataVariantRowIndex,
		state.projection,
		state.projectionRuntime,
		state.mediaArchive,
		state.repeatEnabled,
		Number.isFinite(state.repeatCount) ? state.repeatCount : String(state.repeatCount),
		state.repeatOrder === 'interleaved' ? 'interleaved' : 'sequential',
		...(state.sdkExecution ? [state.sdkExecution] : []),
	]);
}

export async function editorSourceSha256(token: DocumentStateToken): Promise<string> {
	const bytes = new TextEncoder().encode(token.fingerprint);
	const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
	return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function repeatModeForState(state: Readonly<DocumentState>): 'off' | 'count' | 'data' {
	if (!state.repeatEnabled) return 'off';
	return state.dataJson.trim().length > 0 && state.projection.trim().length > 0 ? 'data' : 'count';
}

export function migrateRepeatState(input: {
	operation?: unknown;
	repeatEnabled?: unknown;
	repeatCount?: unknown;
	repeatOrder?: unknown;
	allowLargeOutput?: unknown;
}): Pick<DocumentState, 'repeatEnabled' | 'repeatCount' | 'repeatOrder' | 'allowLargeOutput'> {
	const legacyOperation = input.operation === 'count' || input.operation === 'data'
		? true
		: input.operation === 'off'
			? false
			: undefined;
	const repeatEnabled = typeof input.repeatEnabled === 'boolean' ? input.repeatEnabled : legacyOperation ?? false;
	const repeatCount = Number(input.repeatCount ?? DEFAULT_DOCUMENT_STATE.repeatCount);
	return {
		repeatEnabled,
		repeatCount,
		repeatOrder: input.repeatOrder === 'interleaved' ? 'interleaved' : 'sequential',
		allowLargeOutput: input.allowLargeOutput === true,
	};
}

export class DocumentStateStore {
	private state: DocumentState;
	private revision = 0;
	private finalSnapshot: FinalDocumentSnapshot | null = null;
	private templateBaseline: { id: string; fingerprint: string } | null = null;
	private dataPresetBaseline: { id: string; fingerprint: string } | null = null;

	constructor(initial: Partial<DocumentState> = {}) {
		this.state = normalizedState({ ...copyState(DEFAULT_DOCUMENT_STATE), ...initial });
	}

	read(): Readonly<DocumentState> {
		return Object.freeze(copyState(this.state));
	}

	readFinal(): Readonly<FinalDocumentSnapshot> | null {
		return this.finalSnapshot === null ? null : copyFinalSnapshot(this.finalSnapshot);
	}

	hasFinalFor(token: DocumentStateToken): boolean {
		return this.finalSnapshot?.revision === token.revision && this.finalSnapshot.fingerprint === token.fingerprint;
	}

	publishFinal(token: DocumentStateToken, publication: FinalDocumentPublication): Readonly<FinalDocumentSnapshot> | null {
		if (!this.isCurrent(token) || publication.generation.revision !== token.revision) return null;
		if (this.hasFinalFor(token)) {
			const nextSessionRevision = publication.generation.sessionRevision;
			const currentSessionRevision = this.finalSnapshot?.generation.sessionRevision ?? 0;
			if (nextSessionRevision === undefined || !Number.isSafeInteger(nextSessionRevision) || nextSessionRevision <= currentSessionRevision) {
				return this.readFinal();
			}
		}
		return this.storeFinal(token, publication);
	}

	restoreFinal(
		matchingToken: DocumentStateToken | null,
		publication: Omit<FinalDocumentPublication, 'generation'> & { generation: Omit<GenerationMetadata, 'revision'> },
	): Readonly<FinalDocumentSnapshot> {
		const token = matchingToken && this.isCurrent(matchingToken) ? matchingToken : null;
		return this.storeFinal(token, {
			...publication,
			generation: { ...publication.generation, revision: token?.revision ?? null },
		});
	}

	capture(): DocumentStateToken {
		return { revision: this.revision, fingerprint: fingerprintDocument(this.state) };
	}

	isCurrent(token: DocumentStateToken): boolean {
		return token.revision === this.revision && token.fingerprint === fingerprintDocument(this.state);
	}

	update(patch: DocumentStatePatch): Readonly<DocumentState> {
		const next = normalizedState({ ...this.state, ...patch });
		if (!Object.is(next.repeatCount, this.state.repeatCount) || JSON.stringify(next) !== JSON.stringify(this.state)) {
			this.state = next;
			this.revision++;
		}
		return this.read();
	}

	applyTemplate(id: string, patch: DocumentStatePatch): Readonly<DocumentState> {
		this.update({ ...patch, templateId: id });
		this.templateBaseline = { id, fingerprint: fingerprintDocument(this.state) };
		return this.read();
	}

	applyDataPreset(id: string, patch: DocumentStatePatch): Readonly<DocumentState> {
		this.update({ ...patch, dataPresetId: id });
		this.dataPresetBaseline = { id, fingerprint: this.dataFingerprint() };
		return this.read();
	}

	clearTemplate(): Readonly<DocumentState> {
		this.templateBaseline = null;
		return this.update({ templateId: null });
	}

	clearDataPreset(): Readonly<DocumentState> {
		this.dataPresetBaseline = null;
		return this.update({ dataPresetId: null });
	}

	get templateDirty(): boolean {
		return this.templateBaseline !== null
			&& (this.state.templateId !== this.templateBaseline.id
				|| fingerprintDocument(this.state) !== this.templateBaseline.fingerprint);
	}

	get dataPresetDirty(): boolean {
		return this.dataPresetBaseline !== null
			&& (this.state.dataPresetId !== this.dataPresetBaseline.id
				|| this.dataFingerprint() !== this.dataPresetBaseline.fingerprint);
	}

	get version(): number {
		return this.revision;
	}

	private storeFinal(
		token: DocumentStateToken | null,
		publication: FinalDocumentPublication,
	): Readonly<FinalDocumentSnapshot> {
		this.finalSnapshot = copyFinalSnapshot({
			...publication,
			revision: token?.revision ?? null,
			fingerprint: token?.fingerprint ?? null,
		});
		return copyFinalSnapshot(this.finalSnapshot);
	}

	private dataFingerprint(): string {
		return JSON.stringify([this.state.dataJson, this.state.projection, this.state.projectionRuntime]);
	}
}
