interface Heading {
	readonly text: string;
	readonly index: number;
}

function headings(source: string): Heading[] {
	return [...source.matchAll(/^## [^\r\n]*/gmu)].map((match) => ({
		text: match[0]!,
		index: match.index!,
	}));
}

function sectionBody(source: string, section: Heading, next: Heading | undefined): string {
	return source.slice(section.index + section.text.length, next?.index ?? source.length).trim();
}

export function readReleaseSections(source: string): readonly { heading: string; body: string }[] {
	const sections = headings(source);
	return sections.map((section, index) => ({
		heading: section.text,
		body: sectionBody(source, section, sections[index + 1]),
	}));
}

/** Read the body of one exact changelog section using the shared heading parser. */
export function readReleaseSectionBody(source: string, matchHeading: (heading: string) => boolean): string | null {
	const sections = headings(source);
	const index = sections.findIndex(({ text }) => matchHeading(text));
	return index < 0 ? null : sectionBody(source, sections[index]!, sections[index + 1]);
}

export function formatReleaseSection(heading: string, body: string, lineBreak = '\n'): string {
	const content = body.trim().replace(/\r?\n/gu, lineBreak);
	return content ? `${heading}${lineBreak}${lineBreak}${content}${lineBreak}` : `${heading}${lineBreak}`;
}

/** Replace one section's body, keeping its heading and all following history intact. */
export function replaceReleaseSection(
	source: string,
	matchHeading: (heading: string) => boolean,
	body: string,
): string | null {
	const sections = headings(source);
	const index = sections.findIndex(({ text }) => matchHeading(text));
	if (index < 0) return null;
	const section = sections[index]!;
	const next = sections[index + 1];
	const end = next?.index ?? source.length;
	const lineBreak = source.includes('\r\n') ? '\r\n' : '\n';
	const replacement = formatReleaseSection(section.text, body, lineBreak);
	return `${source.slice(0, section.index)}${replacement}${next ? lineBreak + source.slice(end) : ''}`;
}

/** Drop one superseded release section and preserve the surrounding history. */
export function removeReleaseSection(source: string, matchHeading: (heading: string) => boolean): string {
	const sections = headings(source);
	const index = sections.findIndex(({ text }) => matchHeading(text));
	if (index < 0) return source;
	const section = sections[index]!;
	const end = sections[index + 1]?.index ?? source.length;
	return `${source.slice(0, section.index)}${source.slice(end)}`;
}

/** Insert a release section after the anchor section, preserving anchor content and later sections. */
export function insertReleaseAfterSection(
	source: string,
	matchHeading: (heading: string) => boolean,
	section: string,
): string | null {
	const sections = headings(source);
	const index = sections.findIndex(({ text }) => matchHeading(text));
	if (index < 0) return null;
	const next = sections[index + 1];
	const lineBreak = source.includes('\r\n') ? '\r\n' : '\n';
	const inserted = `${section.trim().replace(/\r?\n/gu, lineBreak)}${lineBreak}${lineBreak}`;
	if (next) return `${source.slice(0, next.index)}${inserted}${source.slice(next.index)}`;
	const trailingBreaks = /(?:\r?\n)*$/u.exec(source)?.[0] ?? '';
	const prefix = source.slice(0, source.length - trailingBreaks.length);
	return `${prefix}${lineBreak}${lineBreak}${inserted}${trailingBreaks || lineBreak}`;
}
