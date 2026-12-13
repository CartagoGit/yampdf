import { createHash } from 'node:crypto';

export interface PublicationFingerprints {
	readonly pdfSha256: string;
	readonly sourceSha256: string;
}

export type FingerprintHasher = (bytes: Uint8Array) => string;

function stableJson(value: unknown): string {
	if (value === null || typeof value !== 'object') {
		const serialized = JSON.stringify(value);
		if (serialized === undefined) throw new Error('Fingerprint source contains an unsupported value');
		return serialized;
	}
	if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
	return `{${Object.entries(value as Record<string, unknown>)
		.sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
		.map(([key, child]) => `${JSON.stringify(key)}:${stableJson(child)}`)
		.join(',')}}`;
}

function defaultHasher(bytes: Uint8Array): string {
	return createHash('sha256').update(bytes).digest('hex');
}

export class DocumentFingerprintService {
	private readonly pdfFingerprints = new WeakMap<object, { readonly snapshot: Uint8Array; readonly fingerprint: string }>();
	private readonly sourceFingerprints = new WeakMap<object, { readonly snapshot: string; readonly fingerprint: string }>();

	constructor(private readonly hash: FingerprintHasher = defaultHasher) {}

	fingerprintPdf(pdf: Uint8Array): string {
		const existing = this.pdfFingerprints.get(pdf);
		if (existing && existing.snapshot.length === pdf.length
			&& existing.snapshot.every((byte, index) => byte === pdf[index])) return existing.fingerprint;
		const snapshot = new Uint8Array(pdf);
		const fingerprint = this.hash(pdf);
		this.pdfFingerprints.set(pdf, { snapshot, fingerprint });
		return fingerprint;
	}

	fingerprintSource(source: Record<string, unknown>): string {
		const snapshot = stableJson(source);
		const existing = this.sourceFingerprints.get(source);
		if (existing?.snapshot === snapshot) return existing.fingerprint;
		const bytes = new TextEncoder().encode(snapshot);
		const fingerprint = this.hash(bytes);
		this.sourceFingerprints.set(source, { snapshot, fingerprint });
		return fingerprint;
	}

	publication(pdf: Uint8Array, source: Record<string, unknown>): PublicationFingerprints {
		return Object.freeze({
			pdfSha256: this.fingerprintPdf(pdf),
			sourceSha256: this.fingerprintSource(source),
		});
	}
}
