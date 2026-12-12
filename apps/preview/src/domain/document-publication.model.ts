import type { PublicationIdentity } from '../client/publication-identity.model.ts';
import type { PublicationFingerprints } from './document-fingerprint.service.ts';
import type { SelectedStyleSource } from './selected-style.model.ts';

export interface SourcePageBoxRun {
	readonly w: number;
	readonly h: number;
	readonly rotation?: number;
	readonly pages: number;
}

/** Compact geometry for a sequential file-backed repeat. */
export interface RepeatedPageGeometry {
	readonly copyCount: number;
	readonly sourcePageCount: number;
	readonly totalPageCount: number;
	readonly order: 'sequential';
	readonly sourceBoxesMm?: readonly SourcePageBoxRun[];
	readonly sourceBoxesComplete?: boolean;
}

export interface DocumentPublicationModel extends PublicationFingerprints {
	readonly publicationId: string;
	readonly revision: number;
	readonly identity: PublicationIdentity;
}

export interface SessionGeneration extends PublicationFingerprints, PublicationIdentity {
	readonly byteLength: number;
	readonly sourceByteLength: number;
	readonly renderDurationMs: number;
	readonly sourceRenderCount: number;
	readonly mergeInputCount?: number;
	readonly finalPageCount: number;
	readonly publicationId: string;
	readonly generationRevision: number;
	readonly editorSourceSha256?: string;
	readonly selectedStyleSource: SelectedStyleSource | null;
	readonly repeat: {
		readonly copyCount: number;
		readonly sourcePageCount: number;
		readonly totalPageCount: number;
		readonly order: 'sequential';
	} | null;
}

function digest(value: string, label: string): string {
	if (!/^[0-9a-f]{64}$/u.test(value)) throw new Error(`${label} must be a SHA-256 digest`);
	return value;
}

export function createDocumentPublicationModel(
	publicationId: string,
	revision: number,
	identity: PublicationIdentity,
	fingerprints: PublicationFingerprints,
): DocumentPublicationModel {
	if (!publicationId.trim()) throw new Error('Publication id is required');
	if (!Number.isInteger(revision) || revision < 1) throw new Error('Publication revision must be a positive integer');
	return Object.freeze({
		publicationId,
		revision,
		identity,
		pdfSha256: digest(fingerprints.pdfSha256, 'PDF fingerprint'),
		sourceSha256: digest(fingerprints.sourceSha256, 'Source fingerprint'),
	});
}
