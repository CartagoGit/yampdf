import { parseImageOptimization } from '../client/image-optimization.model.ts';
import type { RenderBatchJob } from '../client/projection-adapter.ui.ts';

export class ProjectionRenderProfileError extends Error {}

function rejectProfile(message: string): never {
	throw new ProjectionRenderProfileError(message);
}

export const PROJECTION_RENDER_PROFILE = Object.freeze({
	batchFields: Object.freeze(['contractVersion', 'operation', 'documents', 'repeatOrder']),
	documentFields: Object.freeze([
		'contractVersion', 'operation', 'html', 'styles', 'size', 'margin', 'imageOptimization',
	]),
	styleFields: Object.freeze(['type', 'content']),
	forbiddenFields: Object.freeze(['htmlFile', 'baseDir', 'js', 'network', 'waitForNetwork']),
});
const BATCH_FIELDS = new Set(PROJECTION_RENDER_PROFILE.batchFields);
const DOCUMENT_FIELDS = new Set(PROJECTION_RENDER_PROFILE.documentFields);
const STYLE_FIELDS = new Set(PROJECTION_RENDER_PROFILE.styleFields);
const STYLE_TYPES = new Set(['css', 'scss', 'sass']);

function hasOnlyFields(value: Record<string, unknown>, fields: ReadonlySet<string>): boolean {
	return Object.keys(value).every((field) => fields.has(field));
}

/** Authorize the narrow render profile accepted from callback output, before any render worker starts. */
export function authorizeProjectionRenderBatch(value: unknown, documentCount: number): RenderBatchJob {
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		rejectProfile('Projection runtime returned an invalid neutral job');
	}
	const batch = value as Record<string, unknown>;
	if (!hasOnlyFields(batch, BATCH_FIELDS)
		|| batch.contractVersion !== 0 || batch.operation !== 'renderBatch' || !Array.isArray(batch.documents)) {
		rejectProfile('Projection runtime returned a job outside the authorized render profile');
	}
	if (batch.repeatOrder !== undefined && batch.repeatOrder !== 'sequential' && batch.repeatOrder !== 'interleaved') {
		rejectProfile('Projection runtime returned an invalid repeat order');
	}
	if (batch.documents.length !== documentCount) {
		rejectProfile('Projection runtime returned a mismatched document count');
	}
	for (const value of batch.documents) {
		if (!value || typeof value !== 'object' || Array.isArray(value)) {
			rejectProfile('Projection runtime returned an invalid document');
		}
		const document = value as Record<string, unknown>;
		if (!hasOnlyFields(document, DOCUMENT_FIELDS)
			|| document.contractVersion !== 0 || document.operation !== 'render'
			|| typeof document.html !== 'string') {
			rejectProfile('Projection document is outside the authorized inline render profile');
		}
		if (document.styles !== undefined && (!Array.isArray(document.styles) || document.styles.some((style) => {
			if (!style || typeof style !== 'object' || Array.isArray(style)) return true;
			const entry = style as Record<string, unknown>;
			return !hasOnlyFields(entry, STYLE_FIELDS)
				|| !STYLE_TYPES.has(String(entry.type))
				|| typeof entry.content !== 'string';
		}))) {
			rejectProfile('Projection styles must use inline CSS, SCSS or Sass content');
		}
		if (document.size !== undefined && typeof document.size !== 'string'
			&& (!Array.isArray(document.size) || document.size.length !== 2 || document.size.some((part) => typeof part !== 'string'))) {
			rejectProfile('Projection page size is outside the authorized render profile');
		}
		if (document.margin !== undefined && typeof document.margin !== 'string') {
			rejectProfile('Projection margin is outside the authorized render profile');
		}
		if (document.imageOptimization !== undefined && (!document.imageOptimization || typeof document.imageOptimization !== 'object'
			|| Array.isArray(document.imageOptimization)
			|| !Object.keys(document.imageOptimization).every((field) => ['mode', 'qualityPercent'].includes(field))
			|| parseImageOptimization(document.imageOptimization) === null)) {
			rejectProfile('Projection image optimization is outside the authorized render profile');
		}
	}
	return value as RenderBatchJob;
}
