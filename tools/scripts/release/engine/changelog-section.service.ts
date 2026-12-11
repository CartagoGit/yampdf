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

export function formatReleaseSection(heading: string, body: string, lineBreak = '\n'): string {
	const content = body.trim().replace(/\r?\n/gu, lineBreak);
	const section = `${heading}${lineBreak}${lineBreak}`;
	return content ? `${section}${content}${lineBreak}${lineBreak}` : section;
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
	return `${source.slice(0, section.index)}${replacement}${source.slice(next ? end : source.length)}`;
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
