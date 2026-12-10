import { createHash } from 'node:crypto';

export interface PublicationFingerprints {
	readonly pdfSha256: string;
	readonly sourceSha256: string;
}

export type FingerprintHasher = (bytes: Uint8Array) => string;

function stableJson(value: unknown): string {
	if (value === null || typeof value !== 'object') return JSON.stringify(value);
	if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
	return `{${Object.entries(value as Record<string, unknown>)
		.sort(([left], [right]) => left.localeCompare(right))
		.map(([key, child]) => `${JSON.stringify(key)}:${stableJson(child)}`)
		.join(',')}}`;
}

function defaultHasher(bytes: Uint8Array): string {
	return createHash('sha256').update(bytes).digest('hex');
}

export class DocumentFingerprintService {
	private readonly pdfFingerprints = new WeakMap<object, string>();
	private readonly sourceFingerprints = new WeakMap<object, string>();

	constructor(private readonly hash: FingerprintHasher = defaultHasher) {}

	fingerprintPdf(pdf: Uint8Array): string {
		const existing = this.pdfFingerprints.get(pdf);
		if (existing) return existing;
		const fingerprint = this.hash(pdf);
		this.pdfFingerprints.set(pdf, fingerprint);
		return fingerprint;
	}

	fingerprintSource(source: Record<string, unknown>): string {
		const existing = this.sourceFingerprints.get(source);
		if (existing) return existing;
		const bytes = new TextEncoder().encode(stableJson(source));
		const fingerprint = this.hash(bytes);
		this.sourceFingerprints.set(source, fingerprint);
		return fingerprint;
	}

	publication(pdf: Uint8Array, source: Record<string, unknown>): PublicationFingerprints {
		return Object.freeze({
			pdfSha256: this.fingerprintPdf(pdf),
			sourceSha256: this.fingerprintSource(source),
		});
	}
}
