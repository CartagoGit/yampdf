import type { StyleLanguage } from './examples.ui.ts';
import { formatHtml, formatStyle } from './format.ui.ts';
import { projectionCallbackContract } from '../domain/projection-callback.contract.ts';

export interface SourceDiagnostic {
	message: string;
	line?: number;
	column?: number;
}

export interface StyleSourceDiagnostic extends SourceDiagnostic {
	language: StyleLanguage;
	phase: 'parse' | 'compile';
}

interface LocatedError extends Error {
	line?: number;
	column?: number;
	originalLine?: number;
	originalColumn?: number;
	loc?: { start?: { line?: number; column?: number }; line?: number; column?: number };
	location?: { start?: { line?: number; column?: number }; line?: number; column?: number };
}

function lineAndColumnAt(source: string, position: number): { line: number; column: number } {
	const bounded = Math.max(0, Math.min(source.length, position));
	const before = source.slice(0, bounded);
	const lines = before.split('\n');
	return { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 };
}

function safeDiagnosticMessage(message: string): string {
	return message
		.replace(/data:[^\s,]+;base64,[A-Za-z0-9+/=]+/giu, '[embedded data omitted]')
		.replace(/\b(?:https?|file):\/\/[^\s)]+/giu, '[location omitted]')
		.replace(/(?:[A-Za-z]:\\|\\\\)[^\s)]+/gu, '[path omitted]')
		.replace(/\/(?:[^/\s]+\/)+[^/\s)]+/gu, '[path omitted]')
		.replace(/\s+/gu, ' ')
		.trim()
		.slice(0, 180);
}

export function sourceDiagnosticFromError(source: string, error: unknown): SourceDiagnostic {
	const cause = error as LocatedError;
	const raw = String(cause?.message ?? error ?? 'Syntax error').slice(0, 4096).trim();
	const firstLine = raw.split('\n').find((line) => line.trim().length > 0) ?? 'Syntax error';
	const location = cause?.loc?.start ?? cause?.loc ?? cause?.location?.start ?? cause?.location;
	let line = location?.line ?? cause?.originalLine ?? cause?.line;
	let column = location?.column ?? cause?.originalColumn ?? cause?.column;
	if (line && line > source.split('\n').length) {
		line = undefined;
		column = undefined;
	}
	if (!line) {
		const tuple = /(?:at\s+|\()([1-9]\d*):([1-9]\d*)/.exec(raw)
			?? /line\s+([1-9]\d*).*?column\s+([1-9]\d*)/iu.exec(raw)
			?? /on line\s+([1-9]\d*)/iu.exec(raw)
			?? /\bline\s+([1-9]\d*)/iu.exec(raw);
		if (tuple) {
			line = Number(tuple[1]);
			column = tuple[2] === undefined ? undefined : Number(tuple[2]);
		}
	}
	if (!line) {
		const position = /position\s+([0-9]+)/iu.exec(raw)?.[1];
		if (position !== undefined) {
			const resolved = lineAndColumnAt(source, Number(position));
			line = resolved.line;
			column = resolved.column;
		}
	}
	if (!line) {
		const unexpected = /unexpected token ["']([^"']+)["']/iu.exec(raw)?.[1];
		const tokenAt = unexpected === undefined ? -1 : source.indexOf(unexpected);
		if (tokenAt >= 0) {
			const resolved = lineAndColumnAt(source, tokenAt);
			line = resolved.line;
			column = resolved.column;
		}
	}
	return {
		message: safeDiagnosticMessage(firstLine.replace(/^SyntaxError:\s*/u, '')) || 'Stylesheet could not be parsed',
		...(line ? { line } : {}),
		...(column ? { column } : {}),
	};
}

export function styleSourceDiagnosticFromError(
	source: string,
	language: StyleLanguage,
	phase: StyleSourceDiagnostic['phase'],
	error: unknown,
): StyleSourceDiagnostic {
	return { ...sourceDiagnosticFromError(source, error), language, phase };
}

export async function validateHtmlSource(source: string): Promise<SourceDiagnostic | null> {
	try {
		await formatHtml(source);
		return null;
	} catch (error) {
		return sourceDiagnosticFromError(source, error);
	}
}

export async function validateStyleSource(source: string, language: StyleLanguage): Promise<SourceDiagnostic | null> {
	try {
		await formatStyle(source, language);
		return null;
	} catch (error) {
		return sourceDiagnosticFromError(source, error);
	}
}

export function validateJsonArraySource(source: string): SourceDiagnostic | null {
	try {
		const parsed = JSON.parse(source) as unknown;
		return Array.isArray(parsed) ? null : { message: 'Projection data must be a JSON array' };
	} catch (error) {
		return sourceDiagnosticFromError(source, error);
	}
}

export function validateBrowserProjectionSource(source: string): SourceDiagnostic | null {
	try {
		const callback = projectionCallbackContract('browser-js');
		if (!callback) return { message: 'This runtime has no projection callback' };
		new Function(...callback.argumentNames, source);
		return null;
	} catch (error) {
		return sourceDiagnosticFromError(source, error);
	}
}
