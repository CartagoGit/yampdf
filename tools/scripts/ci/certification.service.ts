import { createHash } from 'node:crypto';
import { matchesProductionInput } from '../release/engine/fingerprint.service.ts';

export interface ICertificationAudit {
	readonly [key: string]: unknown;
	readonly candidateSha: string;
	readonly sourceRun?: string;
	readonly advancedRecords: readonly unknown[];
	readonly surfaces?: readonly unknown[];
}

const AUDIT_V2_VERSION = 2;
const AUDIT_V3_VERSION = 3;
const MAX_COMPACT_AUDIT_JSON_BYTES = 2 * 1024 * 1024;
const MAX_AUDIT_V2_UNIQUE_BYTES = 1024 * 1024;
const MAX_AUDIT_V1_JSON_BYTES = 16 * 1024 * 1024;
const MAX_AUDIT_V2_RECONSTRUCTED_BYTES = 64 * 1024 * 1024;
const MAX_AUDIT_V2_DICTIONARY_ENTRIES = 128;
const MAX_AUDIT_V2_REFERENCES = 100_000;
const MIN_INTERNED_ARRAY_BYTES = 512;
const MAX_AUDIT_V3_STRINGS = 100_000;
const ARRAY_REFERENCE_MARKER = '$yampdf-array-v2';

interface IAuditArrayEntry {
	readonly sha256: string;
	readonly byteLength: number;
	readonly values: readonly string[];
}

interface IAuditV2Envelope {
	readonly version: 2;
	readonly arrays: readonly IAuditArrayEntry[];
	readonly payload: unknown;
}

function auditJsonBytes(value: unknown): number {
	const json = JSON.stringify(value);
	if (json === undefined) throw new Error('Certification audit contains a non-JSON value');
	return new TextEncoder().encode(json).byteLength;
}

function arrayDigest(values: readonly string[]): { readonly json: string; readonly bytes: number; readonly sha256: string } {
	const json = JSON.stringify(values);
	const bytes = new TextEncoder().encode(json);
	return { json, bytes: bytes.byteLength, sha256: createHash('sha256').update(bytes).digest('hex') };
}

/** Encode unchanged semantic evidence with interned arrays and a shared string dictionary. */
export function encodeCertificationAudit(audit: ICertificationAudit): string {
	if (auditJsonBytes(audit) > MAX_AUDIT_V2_RECONSTRUCTED_BYTES) {
		throw new Error('Certification audit reconstructed output exceeds its size limit');
	}
	const entries = new Map<string, IAuditArrayEntry>();
	const intern = (value: unknown): unknown => {
		if (Array.isArray(value)) {
			if (value.every((item) => typeof item === 'string')) {
				const values = value as string[];
				const digest = arrayDigest(values);
				if (digest.bytes < MIN_INTERNED_ARRAY_BYTES && values[0] !== ARRAY_REFERENCE_MARKER) return value;
				const previous = entries.get(digest.sha256);
				if (previous && (previous.byteLength !== digest.bytes || JSON.stringify(previous.values) !== digest.json)) {
					throw new Error('Certification audit array hash collision');
				}
				if (!previous) entries.set(digest.sha256, { sha256: digest.sha256, byteLength: digest.bytes, values: [...values] });
				return [ARRAY_REFERENCE_MARKER, digest.sha256];
			}
			return value.map(intern);
		}
		if (typeof value === 'object' && value !== null) {
			return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, intern(child)]));
		}
		return value;
	};
	const payload = intern(audit);
	const arrays = [...entries.values()].sort((left, right) => left.sha256.localeCompare(right.sha256));
	if (arrays.length > MAX_AUDIT_V2_DICTIONARY_ENTRIES) {
		throw new Error('Certification audit compact dictionary exceeds its entry limit');
	}
	const strings = [...new Set(arrays.flatMap((entry) => entry.values))].sort();
	if (strings.length > MAX_AUDIT_V3_STRINGS || auditJsonBytes(strings) > MAX_COMPACT_AUDIT_JSON_BYTES) {
		throw new Error('Certification audit compact dictionary exceeds its size limit');
	}
	const indexes = new Map(strings.map((value, index) => [value, index]));
	const indexedArrays = arrays.map(({ sha256, byteLength, values }) => ({
		sha256, byteLength, indices: values.map((value) => indexes.get(value)!),
	}));
	const envelope = { version: AUDIT_V3_VERSION, strings, arrays: indexedArrays, payload };
	const encoded = JSON.stringify(envelope);
	if (new TextEncoder().encode(encoded).byteLength > MAX_COMPACT_AUDIT_JSON_BYTES) {
		throw new Error('Certification audit compact output exceeds its size limit');
	}
	return encoded;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAuditStringArray(value: unknown): value is string[] {
	return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function validAudit(value: unknown): value is ICertificationAudit {
	return isObject(value) && typeof value.candidateSha === 'string'
		&& (value.sourceRun === undefined || typeof value.sourceRun === 'string')
		&& Array.isArray(value.advancedRecords)
		&& (value.surfaces === undefined || Array.isArray(value.surfaces));
}

/** Decode v1 expanded history or strict bounded v2 and v3 wire data into the v1 semantic audit shape. */
export function decodeCertificationAudit(value: unknown): ICertificationAudit {
	if (isObject(value) && value.version === AUDIT_V3_VERSION) return decodeIndexedAudit(value);
	return decodeArrayAudit(value, MAX_AUDIT_V2_UNIQUE_BYTES);
}

function decodeIndexedAudit(value: Record<string, unknown>): ICertificationAudit {
	if (Object.keys(value).sort().join(',') !== 'arrays,payload,strings,version'
		|| !isAuditStringArray(value.strings) || !Array.isArray(value.arrays)
		|| value.strings.length > MAX_AUDIT_V3_STRINGS || value.arrays.length > MAX_AUDIT_V2_DICTIONARY_ENTRIES
		|| auditJsonBytes(value.strings) > MAX_COMPACT_AUDIT_JSON_BYTES || new Set(value.strings).size !== value.strings.length) {
		throw new Error('Malformed certification audit compact string dictionary');
	}
	const strings = value.strings;
	const lengths = strings.map((entry) => auditJsonBytes(entry));
	const used = new Set<number>();
	let totalBytes = 0;
	const arrays = value.arrays.map((entry: unknown) => {
		if (!isObject(entry) || Object.keys(entry).sort().join(',') !== 'byteLength,indices,sha256'
			|| !Array.isArray(entry.indices) || !Number.isSafeInteger(entry.byteLength)) {
			throw new Error('Malformed certification audit compact indexed array');
		}
		let size = 2;
		for (const index of entry.indices) {
			if (!Number.isSafeInteger(index) || index < 0 || index >= strings.length) {
				throw new Error('Malformed certification audit compact string reference');
			}
			used.add(index);
			size += lengths[index]!;
		}
		size += Math.max(0, entry.indices.length - 1);
		totalBytes += size;
		if (size !== entry.byteLength || totalBytes > MAX_AUDIT_V2_RECONSTRUCTED_BYTES) {
			throw new Error('Certification audit compact dictionary hash or length mismatch');
		}
		return { sha256: entry.sha256, byteLength: entry.byteLength, values: entry.indices.map((index: number) => strings[index]!) };
	});
	if (used.size !== strings.length) throw new Error('Certification audit compact string dictionary contains unused strings');
	return decodeArrayAudit({ version: AUDIT_V2_VERSION, arrays, payload: value.payload }, MAX_AUDIT_V2_RECONSTRUCTED_BYTES);
}

function decodeArrayAudit(value: unknown, uniqueLimit: number): ICertificationAudit {
	if (isObject(value) && value.version === undefined) {
		if (!validAudit(value)) throw new Error('Malformed certification audit artifact');
		return value;
	}
	if (!isObject(value) || value.version !== AUDIT_V2_VERSION
		|| Object.keys(value).sort().join(',') !== 'arrays,payload,version'
		|| !Array.isArray(value.arrays)) throw new Error('Unsupported or malformed certification audit artifact');
	const envelope = value as unknown as IAuditV2Envelope;
	if (envelope.arrays.length > MAX_AUDIT_V2_DICTIONARY_ENTRIES) {
		throw new Error('Certification audit compact dictionary exceeds its entry limit');
	}
	const dictionary = new Map<string, { readonly values: readonly string[]; readonly jsonBytes: number; readonly tokenBytes: number }>();
	let uniqueBytes = 0;
	for (const raw of envelope.arrays) {
		if (!isObject(raw) || Object.keys(raw).sort().join(',') !== 'byteLength,sha256,values'
			|| typeof raw.sha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(raw.sha256)
			|| !Number.isSafeInteger(raw.byteLength) || !isAuditStringArray(raw.values) || dictionary.has(raw.sha256)) {
			throw new Error('Malformed certification audit compact dictionary entry');
		}
		const digest = arrayDigest(raw.values);
		if (digest.sha256 !== raw.sha256 || digest.bytes !== raw.byteLength) {
			throw new Error('Certification audit compact dictionary hash or length mismatch');
		}
		uniqueBytes += digest.bytes;
		if (uniqueBytes > uniqueLimit) throw new Error('Certification audit compact dictionary exceeds its size limit');
		dictionary.set(raw.sha256, {
			values: raw.values,
			jsonBytes: digest.bytes,
			tokenBytes: auditJsonBytes([ARRAY_REFERENCE_MARKER, raw.sha256]),
		});
	}
	const references = new Map<string, number>();
	let expandedBytes = auditJsonBytes(envelope.payload);
	const countReferences = (current: unknown): void => {
		if (Array.isArray(current)) {
			if (current[0] === ARRAY_REFERENCE_MARKER) {
				if (current.length !== 2 || typeof current[1] !== 'string') throw new Error('Malformed certification audit compact reference');
				const entry = dictionary.get(current[1]);
				if (!entry) throw new Error('Certification audit compact reference is missing');
				const count = (references.get(current[1]) ?? 0) + 1;
				if (count > MAX_AUDIT_V2_REFERENCES) throw new Error('Certification audit compact reference count exceeds its limit');
				references.set(current[1], count);
				expandedBytes += entry.jsonBytes - auditJsonBytes(current);
				if (expandedBytes > MAX_AUDIT_V2_RECONSTRUCTED_BYTES) {
					throw new Error('Certification audit reconstructed output exceeds its size limit');
				}
				return;
			}
			if (isAuditStringArray(current)) {
				if (auditJsonBytes(current) >= MIN_INTERNED_ARRAY_BYTES) {
					throw new Error('Uninterned string array in compact certification audit');
				}
				return;
			}
			for (const child of current) countReferences(child);
		} else if (isObject(current)) {
			for (const child of Object.values(current)) countReferences(child);
		}
	};
	countReferences(envelope.payload);
	if (references.size !== dictionary.size) throw new Error('Certification audit compact dictionary contains unused arrays');
	const expand = (current: unknown): unknown => {
		if (Array.isArray(current)) {
			if (current[0] === ARRAY_REFERENCE_MARKER) return [...dictionary.get(current[1] as string)!.values];
			return current.map(expand);
		}
		if (isObject(current)) return Object.fromEntries(Object.entries(current).map(([key, child]) => [key, expand(child)]));
		return current;
	};
	const decoded = expand(envelope.payload);
	if (!validAudit(decoded) || auditJsonBytes(decoded) !== expandedBytes) throw new Error('Malformed reconstructed certification audit');
	return decoded;
}

export function decodeCertificationAuditJson(json: string): ICertificationAudit {
	const inputBytes = new TextEncoder().encode(json).byteLength;
	const startsWithCompactVersion = /^\s*\{\s*"version"\s*:\s*[23](?:\s*[,}])/u.test(json);
	if (startsWithCompactVersion && inputBytes > MAX_COMPACT_AUDIT_JSON_BYTES) {
		throw new Error('Certification audit compact input exceeds its size limit');
	}
	if (!startsWithCompactVersion && inputBytes > MAX_AUDIT_V1_JSON_BYTES) {
		throw new Error('Certification audit artifact exceeds its decoded size limit');
	}
	let value: unknown;
	try { value = JSON.parse(json) as unknown; }
	catch { throw new Error('Malformed certification audit artifact'); }
	if (isObject(value) && (value.version === AUDIT_V2_VERSION || value.version === AUDIT_V3_VERSION) && inputBytes > MAX_COMPACT_AUDIT_JSON_BYTES) {
		throw new Error('Certification audit compact input exceeds its size limit');
	}
	return decodeCertificationAudit(value);
}

export type CertificationJobResult = 'success' | 'failure' | 'cancelled' | 'skipped';

export interface ICertificationCommit {
	readonly sha: string;
	readonly parents: readonly string[];
	readonly changedPaths: readonly string[];
}

export interface ICertificationSurface {
	readonly name: string;
	readonly pathPatterns: readonly string[];
	/** Exceptions to broad path patterns. Explicit production inputs still select the surface. */
	readonly excludedPathPatterns?: readonly string[];
	/** Component source paths that share the release engine's production filter. */
	readonly productionInputs?: readonly string[];
	readonly requiredJobNames: readonly string[];
	/** Use another surface's last certified SHA as a migration baseline. */
	readonly inheritFromSurface?: string;
	/** Expanded GitHub Actions job display names when a logical result is a matrix. */
	readonly workflowJobNames?: readonly string[];
}

export interface ICertificationJobResult {
	readonly name: string;
	readonly sha: string;
	readonly result: CertificationJobResult;
	readonly sourceRun: string;
}

export interface ICertificationRecord {
	readonly surface: string;
	readonly sha: string;
	readonly sourceRun: string;
	readonly coveredCommits: readonly string[];
	readonly requiredJobNames: readonly string[];
	readonly jobResults: readonly ICertificationJobResult[];
}

export interface ICumulativeCertificationInput {
	readonly candidateSha: string;
	readonly sourceRun: string;
	readonly commits: readonly ICertificationCommit[];
	readonly surfaces: readonly ICertificationSurface[];
	readonly jobResults: readonly ICertificationJobResult[];
	readonly retainedRecords?: readonly unknown[];
	/** Exact retained-to-candidate tree delta, checked in production alongside history. */
	readonly changedPathsSince?: (base: string) => readonly string[];
	/** Application version fields proven irrelevant to this surface across the exact range. */
	readonly releaseMetadataPaths?: (
		surface: string, base: string, paths: readonly string[], commits: readonly ICertificationCommit[],
	) => readonly string[];
}

export interface ICoveredCertificationEvidence {
	readonly kind: 'candidate' | 'inherited';
	readonly candidateSha: string;
	readonly certifiedSha: string;
	readonly sourceRun: string;
	readonly coveredCommits: readonly string[];
	readonly requiredJobNames: readonly string[];
	readonly record: ICertificationRecord;
}

export interface ISurfaceCertificationDecision {
	readonly name: string;
	readonly selected: boolean;
	readonly covered: boolean;
	readonly retainedSha: string | null;
	readonly changedCommits: readonly string[];
	readonly changedPaths: readonly string[];
	readonly requiredJobNames: readonly string[];
	readonly evidence: ICoveredCertificationEvidence | null;
	readonly reasons: readonly string[];
}

export interface ICumulativeCertificationResult {
	readonly candidateSha: string;
	readonly covered: boolean;
	readonly surfaces: readonly ISurfaceCertificationDecision[];
	readonly advancedRecords: readonly ICertificationRecord[];
	readonly diagnostics: readonly string[];
}

interface ICommitNode {
	readonly sha: string;
	readonly parents: readonly string[];
	readonly changedPaths: readonly string[];
}

interface IGraph {
	readonly commits: ReadonlyMap<string, ICommitNode>;
	readonly distances: ReadonlyMap<string, number>;
}

interface IParsedRecord {
	readonly index: number;
	readonly record: ICertificationRecord;
}

type UnknownObject = Record<string, unknown>;

function asObject(value: unknown): UnknownObject | null {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
		? value as UnknownObject
		: null;
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === 'string' && value.length > 0;
}

function isStringArray(value: unknown): value is string[] {
	return Array.isArray(value) && value.every(isNonEmptyString);
}

function unique(values: readonly string[]): string[] {
	return [...new Set(values)];
}

function sameStringSet(actual: readonly string[], expected: readonly string[]): boolean {
	const actualSorted = [...actual].sort();
	const expectedSorted = [...expected].sort();
	return actualSorted.length === expectedSorted.length
		&& actualSorted.every((value, index) => value === expectedSorted[index]);
}

function sortedRange(commits: ReadonlyMap<string, ICommitNode>, included: ReadonlySet<string>): string[] {
	const children = new Map<string, string[]>();
	const indegree = new Map<string, number>();
	for (const sha of included) {
		indegree.set(sha, 0);
		children.set(sha, []);
	}
	for (const sha of included) {
		const commit = commits.get(sha);
		if (!commit) continue;
		for (const parent of commit.parents) {
			if (!included.has(parent)) continue;
			indegree.set(sha, (indegree.get(sha) ?? 0) + 1);
			children.get(parent)?.push(sha);
		}
	}
	const ready = [...included].filter((sha) => (indegree.get(sha) ?? 0) === 0).sort();
	const ordered: string[] = [];
	while (ready.length > 0) {
		const sha = ready.shift();
		if (sha === undefined) break;
		ordered.push(sha);
		for (const child of (children.get(sha) ?? []).sort()) {
			const next = (indegree.get(child) ?? 0) - 1;
			indegree.set(child, next);
			if (next === 0) {
				ready.push(child);
				ready.sort();
			}
		}
	}
	return ordered.length === included.size ? ordered : [];
}

function parseGraph(
	input: readonly ICertificationCommit[],
	candidateSha: string,
): { readonly graph: IGraph | null; readonly diagnostics: readonly string[] } {
	const diagnostics: string[] = [];
	const commits = new Map<string, ICommitNode>();
	for (let index = 0; index < input.length; index++) {
		const raw = asObject(input[index]);
		if (!raw || !isNonEmptyString(raw.sha) || !isStringArray(raw.parents) || !isStringArray(raw.changedPaths)) {
			diagnostics.push(`commit:${index}:malformed`);
			continue;
		}
		if (commits.has(raw.sha)) {
			diagnostics.push(`commit:${raw.sha}:duplicate`);
			continue;
		}
		if (new Set(raw.parents).size !== raw.parents.length) {
			diagnostics.push(`commit:${raw.sha}:duplicate-parent`);
			continue;
		}
		commits.set(raw.sha, {
			sha: raw.sha,
			parents: [...raw.parents],
			changedPaths: [...raw.changedPaths],
		});
	}
	for (const commit of commits.values()) {
		for (const parent of commit.parents) {
			if (!commits.has(parent)) diagnostics.push(`commit:${commit.sha}:missing-parent:${parent}`);
			if (parent === commit.sha) diagnostics.push(`commit:${commit.sha}:self-parent`);
		}
	}
	if (!commits.has(candidateSha)) diagnostics.push(`candidate:${candidateSha}:missing-commit`);
	if (diagnostics.length > 0) return { graph: null, diagnostics };

	const order = sortedRange(commits, new Set(commits.keys()));
	if (order.length !== commits.size) {
		return { graph: null, diagnostics: ['commit-graph:cycle'] };
	}

	const distances = new Map<string, number>();
	const queue: Array<readonly [string, number]> = [[candidateSha, 0]];
	while (queue.length > 0) {
		const item = queue.shift();
		if (!item) break;
		const [sha, distance] = item;
		if (distances.has(sha)) continue;
		distances.set(sha, distance);
		const commit = commits.get(sha);
		if (!commit) continue;
		for (const parent of [...commit.parents].sort()) queue.push([parent, distance + 1]);
	}
	return { graph: { commits, distances }, diagnostics };
}

function parseSurfaces(input: readonly ICertificationSurface[]): {
	readonly surfaces: readonly ICertificationSurface[];
	readonly diagnostics: readonly string[];
} {
	const diagnostics: string[] = [];
	const surfaces: ICertificationSurface[] = [];
	const names = new Set<string>();
	for (let index = 0; index < input.length; index++) {
		const raw = asObject(input[index]);
		if (!raw || !isNonEmptyString(raw.name) || !isStringArray(raw.pathPatterns)
			|| !isStringArray(raw.requiredJobNames)) {
			diagnostics.push(`surface:${index}:malformed`);
			continue;
		}
		if (raw.excludedPathPatterns !== undefined && !isStringArray(raw.excludedPathPatterns)) {
			diagnostics.push(`surface:${raw.name}:invalid-excluded-path-patterns`);
			continue;
		}
		if (raw.productionInputs !== undefined && !isStringArray(raw.productionInputs)) {
			diagnostics.push(`surface:${raw.name}:invalid-production-inputs`);
			continue;
		}
		if (raw.pathPatterns.length + (raw.productionInputs?.length ?? 0) === 0 || raw.requiredJobNames.length === 0) {
			diagnostics.push(`surface:${raw.name}:empty-contract`);
			continue;
		}
		if (raw.inheritFromSurface !== undefined && !isNonEmptyString(raw.inheritFromSurface)) {
			diagnostics.push(`surface:${raw.name}:invalid-inheritance`);
			continue;
		}
		if (raw.workflowJobNames !== undefined && !isStringArray(raw.workflowJobNames)) {
			diagnostics.push(`surface:${raw.name}:invalid-workflow-job-names`);
			continue;
		}
		if (names.has(raw.name)) {
			diagnostics.push(`surface:${raw.name}:duplicate`);
			continue;
		}
		if (new Set(raw.pathPatterns).size !== raw.pathPatterns.length
			|| new Set(raw.excludedPathPatterns).size !== (raw.excludedPathPatterns?.length ?? 0)
			|| new Set(raw.requiredJobNames).size !== raw.requiredJobNames.length) {
			diagnostics.push(`surface:${raw.name}:duplicate-entry`);
			continue;
		}
		names.add(raw.name);
		surfaces.push({
			name: raw.name,
			pathPatterns: [...raw.pathPatterns],
			...(raw.excludedPathPatterns === undefined ? {} : { excludedPathPatterns: [...raw.excludedPathPatterns] }),
			...(raw.productionInputs === undefined ? {} : { productionInputs: [...raw.productionInputs] }),
			requiredJobNames: [...raw.requiredJobNames],
			...(raw.inheritFromSurface === undefined ? {} : { inheritFromSurface: raw.inheritFromSurface }),
			...(raw.workflowJobNames === undefined ? {} : { workflowJobNames: [...raw.workflowJobNames] }),
		});
	}
	for (const surface of surfaces) {
		if (surface.workflowJobNames !== undefined
			&& (surface.workflowJobNames.length === 0 || new Set(surface.workflowJobNames).size !== surface.workflowJobNames.length)) {
			diagnostics.push(`surface:${surface.name}:invalid-workflow-job-names`);
		}
		if (surface.inheritFromSurface !== undefined
			&& (!isNonEmptyString(surface.inheritFromSurface) || surface.inheritFromSurface === surface.name
				|| !names.has(surface.inheritFromSurface))) {
			diagnostics.push(`surface:${surface.name}:invalid-inheritance`);
		}
	}
	if (surfaces.length === 0) diagnostics.push('surfaces:empty');
	return { surfaces, diagnostics };
}

function globPattern(pattern: string): RegExp {
	let source = '^';
	for (let index = 0; index < pattern.length; index++) {
		const character = pattern[index] ?? '';
		if (character === '*' && pattern[index + 1] === '*') {
			index++;
			if (pattern[index + 1] === '/') {
				index++;
				source += '(?:.*/)?';
			} else {
				source += '.*';
			}
			continue;
		}
		if (character === '*') {
			source += '[^/]*';
			continue;
		}
		if (character === '?') {
			source += '[^/]';
			continue;
		}
		source += '\\^$+?.()|[]{}'.includes(character) ? `\\${character}` : character;
	}
	return new RegExp(`${source}$`);
}

function pathMatchesSurface(path: string, surface: ICertificationSurface): boolean {
	if (surface.productionInputs?.some((input) => matchesProductionInput(input, path))) return true;
	return !surface.excludedPathPatterns?.some((pattern) => globPattern(pattern).test(path))
		&& surface.pathPatterns.some((pattern) => globPattern(pattern).test(path));
}

function ancestorSet(commits: ReadonlyMap<string, ICommitNode>, sha: string): Set<string> {
	const ancestors = new Set<string>();
	const pending = [sha];
	while (pending.length > 0) {
		const current = pending.pop();
		if (!current || ancestors.has(current)) continue;
		ancestors.add(current);
		const commit = commits.get(current);
		if (commit) pending.push(...commit.parents);
	}
	return ancestors;
}

function firstParentContains(graph: IGraph, sha: string, ancestor: string): boolean {
	for (let current: string | undefined = sha; current !== undefined; current = graph.commits.get(current)?.parents[0]) {
		if (current === ancestor) return true;
	}
	return false;
}

function isProposalOnlyMerge(commit: ICommitNode, graph: IGraph, retainedSha: string): boolean {
	const [firstParent] = commit.parents;
	return commit.parents.length === 2 && firstParent !== undefined && commit.changedPaths.length > 0
		&& commit.changedPaths.every((path) => path.startsWith('docs/delendai/proposals/') && path.endsWith('.md'))
		&& firstParentContains(graph, firstParent, retainedSha);
}

function classifyRange(graph: IGraph, candidateSha: string, retainedSha: string | null): {
	readonly commits: readonly string[];
	readonly paths: readonly string[];
} {
	const candidateAncestors = new Set(graph.distances.keys());
	const retainedAncestors = retainedSha === null
		? new Set<string>()
		: ancestorSet(graph.commits, retainedSha);
	const changed = new Set([...candidateAncestors].filter((sha) => !retainedAncestors.has(sha)));
	const commits = sortedRange(graph.commits, changed);
	const paths = new Set<string>();
	const visited = new Set<string>();
	const pending = [candidateSha];
	while (pending.length > 0) {
		const sha = pending.pop()!;
		if (!changed.has(sha) || visited.has(sha)) continue;
		visited.add(sha);
		const commit = graph.commits.get(sha)!;
		for (const path of commit.changedPaths) paths.add(path);
		// The merge's first-parent delta is the only content a proposal-only publication
		// brought into integration. Keep its full ancestry in the audit.
		const parents = retainedSha !== null && isProposalOnlyMerge(commit, graph, retainedSha)
			? commit.parents.slice(0, 1)
			: commit.parents;
		pending.push(...parents);
	}
	return { commits, paths: [...paths].sort() };
}

function parseJob(value: unknown): ICertificationJobResult | null {
	const raw = asObject(value);
	if (!raw || !isNonEmptyString(raw.name) || !isNonEmptyString(raw.sha)
		|| !isNonEmptyString(raw.sourceRun) || typeof raw.result !== 'string') return null;
	if (!['success', 'failure', 'cancelled', 'skipped'].includes(raw.result)) return null;
	return {
		name: raw.name,
		sha: raw.sha,
		result: raw.result as CertificationJobResult,
		sourceRun: raw.sourceRun,
	};
}

function parseCompleteRecord(
	value: unknown,
	surface: ICertificationSurface,
	graph: IGraph,
): { readonly record: ICertificationRecord | null; readonly reason: string | null } {
	const raw = asObject(value);
	if (!raw) return { record: null, reason: 'malformed-record' };
	if (raw.surface !== surface.name || !isNonEmptyString(raw.sha) || !isNonEmptyString(raw.sourceRun)
		|| !isStringArray(raw.coveredCommits) || !isStringArray(raw.requiredJobNames)
		|| !Array.isArray(raw.jobResults)) {
		return { record: null, reason: 'malformed-record' };
	}
	if (!graph.commits.has(raw.sha)) return { record: null, reason: 'record-sha-unrelated' };
	if (raw.coveredCommits.length === 0 || new Set(raw.coveredCommits).size !== raw.coveredCommits.length
		|| !raw.coveredCommits.includes(raw.sha)) {
		return { record: null, reason: 'malformed-record-coverage' };
	}
	const recordAncestors = ancestorSet(graph.commits, raw.sha);
	if (raw.coveredCommits.length !== recordAncestors.size
		|| raw.coveredCommits.some((sha) => !recordAncestors.has(sha))) {
		return { record: null, reason: 'record-coverage-incomplete' };
	}
	if (!sameStringSet(raw.requiredJobNames, surface.requiredJobNames)
		|| raw.requiredJobNames.length !== new Set(raw.requiredJobNames).size) {
		return { record: null, reason: 'record-required-jobs-mismatch' };
	}
	const jobs = raw.jobResults.map(parseJob);
	if (jobs.some((job) => job === null)
		|| jobs.length !== surface.requiredJobNames.length
		|| new Set(jobs.map((job) => job?.name)).size !== jobs.length) {
		return { record: null, reason: 'malformed-record-jobs' };
	}
	const parsedJobs = jobs.filter((job): job is ICertificationJobResult => job !== null);
	if (!sameStringSet(parsedJobs.map((job) => job.name), surface.requiredJobNames)) {
		return { record: null, reason: 'record-job-names-mismatch' };
	}
	for (const job of parsedJobs) {
		if (job.sha !== raw.sha || job.sourceRun !== raw.sourceRun) {
			return { record: null, reason: `record-job-context-mismatch:${job.name}` };
		}
		if (job.result !== 'success') {
			return { record: null, reason: `record-job-not-success:${job.name}:${job.result}` };
		}
	}
	return {
		record: {
			surface: surface.name,
			sha: raw.sha,
			sourceRun: raw.sourceRun,
			coveredCommits: [...raw.coveredCommits],
			requiredJobNames: [...surface.requiredJobNames],
			jobResults: surface.requiredJobNames.map((name) => parsedJobs.find((job) => job.name === name)!),
		},
		reason: null,
	};
}

function nearestCompleteRecord(
	surface: ICertificationSurface,
	graph: IGraph,
	retainedRecords: readonly unknown[],
): { readonly parsed: IParsedRecord | null; readonly reasons: readonly string[] } {
	const parsed: IParsedRecord[] = [];
	const reasons: string[] = [];
	for (let index = 0; index < retainedRecords.length; index++) {
		const raw = asObject(retainedRecords[index]);
		if (!raw || raw.surface !== surface.name) continue;
		const outcome = parseCompleteRecord(raw, surface, graph);
		if (outcome.record) parsed.push({ index, record: outcome.record });
		else if (outcome.reason) reasons.push(`retained-record:${index}:${outcome.reason}`);
	}
	const bySha = new Map<string, IParsedRecord[]>();
	for (const entry of parsed) {
		const entries = bySha.get(entry.record.sha) ?? [];
		entries.push(entry);
		bySha.set(entry.record.sha, entries);
	}
	for (const entries of bySha.values()) {
		if (entries.length <= 1) continue;
		for (const entry of entries) reasons.push(`retained-record:${entry.index}:duplicate-key`);
	}
	const candidates = parsed.filter((entry) => {
		if ((bySha.get(entry.record.sha)?.length ?? 0) > 1) return false;
		return graph.distances.has(entry.record.sha);
	});
	for (const entry of parsed) {
		if (!graph.distances.has(entry.record.sha)) {
			reasons.push(`retained-record:${entry.index}:not-an-ancestor`);
		}
	}
	candidates.sort((left, right) => {
		const distance = (graph.distances.get(left.record.sha) ?? Number.MAX_SAFE_INTEGER)
			- (graph.distances.get(right.record.sha) ?? Number.MAX_SAFE_INTEGER);
		if (distance !== 0) return distance;
		const sha = left.record.sha.localeCompare(right.record.sha);
		return sha !== 0 ? sha : left.record.sourceRun.localeCompare(right.record.sourceRun);
	});
	return { parsed: candidates[0] ?? null, reasons };
}

function candidateJobs(
	input: ICumulativeCertificationInput,
	surface: ICertificationSurface,
): { readonly jobs: readonly ICertificationJobResult[]; readonly reasons: readonly string[] } {
	const jobs: ICertificationJobResult[] = [];
	const reasons: string[] = [];
	for (const requiredName of surface.requiredJobNames) {
		const matches = input.jobResults.filter((value) => asObject(value)?.name === requiredName);
		if (matches.length === 0) {
			reasons.push(`candidate-job-missing:${requiredName}`);
			continue;
		}
		if (matches.length > 1) {
			reasons.push(`candidate-job-ambiguous:${requiredName}`);
			continue;
		}
		const job = parseJob(matches[0]);
		if (!job) {
			reasons.push(`candidate-job-malformed:${requiredName}`);
			continue;
		}
		if (job.sha !== input.candidateSha) {
			reasons.push(`candidate-job-wrong-sha:${requiredName}`);
			continue;
		}
		if (job.sourceRun !== input.sourceRun) {
			reasons.push(`candidate-job-wrong-run:${requiredName}`);
			continue;
		}
		if (job.result !== 'success') {
			reasons.push(`candidate-job-not-success:${requiredName}:${job.result}`);
			continue;
		}
		jobs.push(job);
	}
	return { jobs, reasons };
}

function cumulativeEvidence(
	kind: ICoveredCertificationEvidence['kind'],
	candidateSha: string,
	record: ICertificationRecord,
	changedCommits: readonly string[],
): ICoveredCertificationEvidence {
	return {
		kind,
		candidateSha,
		certifiedSha: record.sha,
		sourceRun: record.sourceRun,
		coveredCommits: unique([...record.coveredCommits, ...changedCommits]),
		requiredJobNames: [...record.requiredJobNames],
		record,
	};
}

export function evaluateCumulativeCertification(
	input: ICumulativeCertificationInput,
): ICumulativeCertificationResult {
	const diagnostics: string[] = [];
	if (!isNonEmptyString(input.sourceRun)) diagnostics.push('source-run:empty');
	if (!isNonEmptyString(input.candidateSha)) diagnostics.push('candidate:empty');
	const parsedSurfaces = parseSurfaces(input.surfaces);
	diagnostics.push(...parsedSurfaces.diagnostics);
	const parsedGraph = parseGraph(input.commits, input.candidateSha);
	diagnostics.push(...parsedGraph.diagnostics);
	if (!parsedGraph.graph || !isNonEmptyString(input.sourceRun)) {
		return {
			candidateSha: input.candidateSha,
			covered: false,
			surfaces: parsedSurfaces.surfaces.map((surface) => ({
				name: surface.name,
				selected: false,
				covered: false,
				retainedSha: null,
				changedCommits: [],
				changedPaths: [],
				requiredJobNames: [...surface.requiredJobNames],
				evidence: null,
				reasons: ['certification-input-invalid'],
			})),
			advancedRecords: [],
			diagnostics,
		};
	}

	const graph = parsedGraph.graph;
	const retainedRecords = input.retainedRecords ?? [];
	const decisions: ISurfaceCertificationDecision[] = [];
	const advancedRecords: ICertificationRecord[] = [];
	for (const surface of [...parsedSurfaces.surfaces].sort((left, right) => left.name.localeCompare(right.name))) {
		const nearest = nearestCompleteRecord(surface, graph, retainedRecords);
		const inheritedBaseline = !nearest.parsed && surface.inheritFromSurface
			? nearestCompleteRecord(
				parsedSurfaces.surfaces.find(({ name }) => name === surface.inheritFromSurface)!,
				graph,
				retainedRecords,
			)
			: null;
		const retained = nearest.parsed?.record ?? inheritedBaseline?.parsed?.record ?? null;
		const history = classifyRange(graph, input.candidateSha, retained?.sha ?? null);
		const endpointPaths = retained && input.changedPathsSince ? input.changedPathsSince(retained.sha) : [];
		const range = { commits: history.commits, paths: unique([...history.paths, ...endpointPaths]).sort() };
		const metadataPaths = retained && input.releaseMetadataPaths
			? new Set(input.releaseMetadataPaths(surface.name, retained.sha, range.paths, range.commits.map(sha => graph.commits.get(sha)!)))
			: new Set<string>();
		const selected = !retained || range.paths.some(path => !metadataPaths.has(path) && pathMatchesSurface(path, surface));
		const reasons = [...nearest.reasons];
		if (range.paths.some(path => metadataPaths.has(path) && pathMatchesSurface(path, surface))) {
			reasons.push('release-metadata-proven');
		}
		if (!nearest.parsed && inheritedBaseline?.parsed) reasons.push(`inherited-baseline:${surface.inheritFromSurface}`);
		if (!retained) reasons.push('complete-ancestor-record-missing');
		if (retained && !selected) {
			reasons.push('complete-ancestor-record-inherited');
			decisions.push({
				name: surface.name,
				selected,
				covered: true,
				retainedSha: retained.sha,
				changedCommits: range.commits,
				changedPaths: range.paths,
				requiredJobNames: [...surface.requiredJobNames],
				evidence: cumulativeEvidence('inherited', input.candidateSha, retained, range.commits),
				reasons,
			});
			continue;
		}

		const evidenceJobs = candidateJobs(input, surface);
		reasons.push('changed-surface-selected', ...evidenceJobs.reasons);
		if (evidenceJobs.reasons.length > 0) {
			decisions.push({
				name: surface.name,
				selected,
				covered: false,
				retainedSha: retained?.sha ?? null,
				changedCommits: range.commits,
				changedPaths: range.paths,
				requiredJobNames: [...surface.requiredJobNames],
				evidence: null,
				reasons,
			});
			continue;
		}
		const record: ICertificationRecord = {
			surface: surface.name,
			sha: input.candidateSha,
			sourceRun: input.sourceRun,
			coveredCommits: unique([...(retained?.coveredCommits ?? []), ...range.commits]),
			requiredJobNames: [...surface.requiredJobNames],
			jobResults: [...evidenceJobs.jobs],
		};
		advancedRecords.push(record);
		reasons.push('exact-candidate-jobs-succeeded');
		decisions.push({
			name: surface.name,
			selected,
			covered: true,
			retainedSha: retained?.sha ?? null,
			changedCommits: range.commits,
			changedPaths: range.paths,
			requiredJobNames: [...surface.requiredJobNames],
			evidence: cumulativeEvidence('candidate', input.candidateSha, record, []),
			reasons,
		});
	}

	return {
		candidateSha: input.candidateSha,
		covered: parsedSurfaces.diagnostics.length === 0
			&& decisions.length > 0
			&& decisions.every((decision) => decision.covered),
		surfaces: decisions,
		advancedRecords: advancedRecords.sort((left, right) => left.surface.localeCompare(right.surface)),
		diagnostics,
	};
}
