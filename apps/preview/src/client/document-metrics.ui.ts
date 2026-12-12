export interface PageBoxMillimeters {
	readonly w: number;
	readonly h: number;
	readonly rotation?: number;
}

export interface SourcePageBoxRun extends PageBoxMillimeters {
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

export type PageMeasurementLabel =
	| { readonly kind: 'page'; readonly firstPage: number; readonly lastPage: number }
	| { readonly kind: 'range'; readonly firstPage: number; readonly lastPage: number };

export interface PageMeasurementRange {
	readonly firstPage: number;
	readonly lastPage: number;
	readonly pageCount: number;
	readonly widthMm: number;
	readonly heightMm: number;
	readonly rotationDegrees: number;
	readonly label: PageMeasurementLabel;
	readonly copies?: number;
	readonly totalOccurrences?: number;
}

export interface GroupedPageMeasurements {
	readonly totalPages: number;
	readonly ranges: readonly PageMeasurementRange[];
	readonly repeat?: {
		readonly copyCount: number;
		readonly sourcePageCount: number;
		readonly measuredSourcePageCount: number;
		readonly complete: boolean;
	};
}

export type DocumentProtectionStatus = 'protected' | 'unprotected' | 'unknown';

export interface DocumentProtectionMetadata {
	readonly status: DocumentProtectionStatus;
	readonly labelKey: 'documentProtection';
	readonly explanationKey:
		| 'documentProtectionProtected'
		| 'documentProtectionUnprotected'
		| 'documentProtectionUnknown';
	readonly hasExplanation: true;
}

export interface GenerationMetadata {
	readonly byteLength: number;
	readonly humanByteLength: string;
	readonly renderDurationMs: number;
	readonly revision: number | null;
	readonly sessionRevision?: number;
	readonly publicationId: string;
	readonly pdfSha256?: string;
	readonly sourceSha256?: string;
}

function displayedMillimeters(value: number): number {
	if (!Number.isFinite(value) || value <= 0) throw new TypeError('Page dimensions must be positive finite numbers');
	return Number(value.toFixed(2));
}

function displayedRotation(value: number | undefined): number {
	if (value === undefined) return 0;
	if (!Number.isFinite(value)) throw new TypeError('Page rotation must be finite');
	return ((value % 360) + 360) % 360;
}

function measurementLabel(firstPage: number, lastPage: number): PageMeasurementLabel {
	return firstPage === lastPage
		? { kind: 'page', firstPage, lastPage }
		: { kind: 'range', firstPage, lastPage };
}

export function groupPageMeasurements(boxesMm: readonly PageBoxMillimeters[]): GroupedPageMeasurements {
	const ranges: PageMeasurementRange[] = [];

	for (const [index, box] of boxesMm.entries()) {
		const widthMm = displayedMillimeters(box.w);
		const heightMm = displayedMillimeters(box.h);
		const rotationDegrees = displayedRotation(box.rotation);
		const page = index + 1;
		const previous = ranges.at(-1);

		if (previous
			&& previous.widthMm === widthMm
			&& previous.heightMm === heightMm
			&& previous.rotationDegrees === rotationDegrees) {
			ranges[ranges.length - 1] = Object.freeze({
				...previous,
				lastPage: page,
				pageCount: previous.pageCount + 1,
				label: measurementLabel(previous.firstPage, page),
			});
			continue;
		}

		ranges.push(Object.freeze({
			firstPage: page,
			lastPage: page,
			pageCount: 1,
			widthMm,
			heightMm,
			rotationDegrees,
			label: measurementLabel(page, page),
		}));
	}

	return Object.freeze({
		totalPages: boxesMm.length,
		ranges: Object.freeze(ranges),
	});
}

/** Group bounded source runs without expanding them by the repeat count. */
export function groupRepeatedPageMeasurements(geometry: RepeatedPageGeometry): GroupedPageMeasurements {
	const validCount = (value: number) => Number.isSafeInteger(value) && value > 0;
	const validCopies = validCount(geometry.copyCount);
	const validSourcePages = validCount(geometry.sourcePageCount);
	const expectedPages = validCopies && validSourcePages ? geometry.copyCount * geometry.sourcePageCount : 0;
	const countsMatch = Number.isSafeInteger(expectedPages) && geometry.totalPageCount === expectedPages;
	const ranges: PageMeasurementRange[] = [];
	let measuredSourcePageCount = 0;
	const sourceRuns = geometry.sourceBoxesMm === undefined
		? []
		: Array.isArray(geometry.sourceBoxesMm) ? geometry.sourceBoxesMm : null;
	let geometryValid = geometry.order === 'sequential' && validCopies && validSourcePages && countsMatch && sourceRuns !== null;

	for (const run of sourceRuns ?? []) {
		if (!geometryValid || !run || typeof run !== 'object' || !validCount(run.pages)
			|| !Number.isFinite(run.w) || run.w <= 0
			|| !Number.isFinite(run.h) || run.h <= 0
			|| measuredSourcePageCount + run.pages > geometry.sourcePageCount) {
			geometryValid = false;
			break;
		}
		const firstPage = measuredSourcePageCount + 1;
		measuredSourcePageCount += run.pages;
		const lastPage = measuredSourcePageCount;
		const widthMm = displayedMillimeters(run.w);
		const heightMm = displayedMillimeters(run.h);
		ranges.push(Object.freeze({
			firstPage,
			lastPage,
			pageCount: run.pages,
			widthMm,
			heightMm,
			rotationDegrees: 0,
			label: measurementLabel(firstPage, lastPage),
			copies: geometry.copyCount,
			totalOccurrences: run.pages * geometry.copyCount,
		}));
	}

	const complete = geometryValid
		&& geometry.sourceBoxesComplete === true
		&& measuredSourcePageCount === geometry.sourcePageCount;
	return Object.freeze({
		totalPages: validCount(geometry.totalPageCount) ? geometry.totalPageCount : 0,
		ranges: Object.freeze(ranges),
		repeat: Object.freeze({
			copyCount: validCopies ? geometry.copyCount : 0,
			sourcePageCount: validSourcePages ? geometry.sourcePageCount : 0,
			measuredSourcePageCount,
			complete,
		}),
	});
}

export function documentProtectionMetadata(encrypted: unknown): DocumentProtectionMetadata {
	if (encrypted === true) {
		return Object.freeze({
			status: 'protected',
			labelKey: 'documentProtection',
			explanationKey: 'documentProtectionProtected',
			hasExplanation: true,
		});
	}
	if (encrypted === false) {
		return Object.freeze({
			status: 'unprotected',
			labelKey: 'documentProtection',
			explanationKey: 'documentProtectionUnprotected',
			hasExplanation: true,
		});
	}
	return Object.freeze({
		status: 'unknown',
		labelKey: 'documentProtection',
		explanationKey: 'documentProtectionUnknown',
		hasExplanation: true,
	});
}

function decimalSeconds(milliseconds: number): string {
	return (milliseconds / 1000).toFixed(2).replace(/\.0+$|(?<=\.[0-9])0+$/u, '');
}

export function formatRenderDuration(elapsedMs: number): string {
	const milliseconds = Number.isFinite(elapsedMs) ? Math.max(0, Math.round(elapsedMs)) : 0;
	if (milliseconds < 1000) return `${milliseconds} ms`;
	if (milliseconds < 60_000) return `${decimalSeconds(milliseconds)} s`;

	const minutes = Math.floor(milliseconds / 60_000);
	const remainingMilliseconds = milliseconds % 60_000;
	if (remainingMilliseconds === 0) return `${minutes} min`;
	const seconds = decimalSeconds(remainingMilliseconds);
	return seconds === '0' ? `${minutes} min` : `${minutes} min ${seconds} s`;
}

const MEASUREMENT_RAIL_TRANSITION_MS = 300;
const measurementRailCollapseTimers = new WeakMap<HTMLElement, number>();

export function toggleMeasurementRail(command: HTMLButtonElement): void {
	const railId = command.getAttribute('aria-controls');
	const rail = railId ? document.getElementById(railId) : null;
	const resultBody = command.closest<HTMLElement>('.result-body')
		?? rail?.closest<HTMLElement>('.result-body');
	if (!resultBody || !rail) return;

	const expanded = command.getAttribute('aria-expanded') !== 'true';
	const retainedFocus = document.activeElement === command;
	const pendingCollapse = measurementRailCollapseTimers.get(resultBody);
	if (pendingCollapse !== undefined) {
		window.clearTimeout(pendingCollapse);
		measurementRailCollapseTimers.delete(resultBody);
	}
	const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	resultBody.dataset.measurementRail = expanded
		? 'expanded'
		: reduceMotion ? 'collapsed' : 'collapsing';
	command.setAttribute('aria-expanded', String(expanded));
	rail.setAttribute('aria-hidden', String(!expanded));
	rail.tabIndex = expanded ? 0 : -1;
	if (!expanded && !reduceMotion) {
		const timer = window.setTimeout(() => {
			measurementRailCollapseTimers.delete(resultBody);
			if (resultBody.dataset.measurementRail === 'collapsing') {
				resultBody.dataset.measurementRail = 'collapsed';
			}
		}, MEASUREMENT_RAIL_TRANSITION_MS);
		measurementRailCollapseTimers.set(resultBody, timer);
	}
	if (retainedFocus) command.focus({ preventScroll: true });
}
