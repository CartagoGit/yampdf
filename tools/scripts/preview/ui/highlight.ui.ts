// YamPdf preview — pure syntax highlighter for HTML and CSS (no deps).
// Renders ESCAPED spans; the app layers this behind a transparent textarea.
// Token classes: tg (tag), at (attr), st (string), cm (comment), kw (keyword/
// at-rule), sl (selector), pr (property), vl (value), nm (number), pn (punct).

function esc(s: string): string {
	return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function span(cls: string, text: string): string {
	return `<span class="tk-${cls}">${esc(text)}</span>`;
}

/** Highlight HTML: comments, tags with attributes/strings, text between. */
export function highlightHtml(src: string): string {
	let out = '';
	let i = 0;
	while (i < src.length) {
		if (src.startsWith('<!--', i)) {
			const end = src.indexOf('-->', i + 4);
			const stop = end === -1 ? src.length : end + 3;
			out += span('cm', src.slice(i, stop));
			i = stop;
			continue;
		}
		if (src[i] === '<' && /[a-zA-Z!\/]/.test(src[i + 1] ?? '')) {
			// Find the tag end, respecting quoted attribute values.
			let j = i + 1;
			let quote = '';
			while (j < src.length) {
				const c = src[j]!;
				if (quote) { if (c === quote) quote = ''; }
				else if (c === '"' || c === "'") quote = c;
				else if (c === '>') { j++; break; }
				j++;
			}
			out += highlightTag(src.slice(i, j));
			i = j;
			continue;
		}
		// Plain text until next '<'.
		const next = src.indexOf('<', i);
		const stop = next === -1 ? src.length : next;
		out += esc(src.slice(i, stop));
		i = stop === i ? i + 1 : stop;
		if (stop === i - 1 && src[i - 1] === '<') out += '';
	}
	return out;
}

function highlightTag(tag: string): string {
	// <name attr="value" ...> or </name> or <!doctype ...>
	const m = /^<(\/?)([a-zA-Z][\w-]*|![\w-]*)/.exec(tag);
	if (!m) return esc(tag);
	let out = span('pn', '<' + m[1]!) + span('tg', m[2]!);
	let rest = tag.slice(m[0].length);
	// Tokenize the remainder: strings, attr names, punctuation.
	const re = /("[^"]*"?|'[^']*'?|[a-zA-Z_:@][\w:.-]*|=|\/?>|\s+|.)/g;
	let t: RegExpExecArray | null;
	while ((t = re.exec(rest)) !== null) {
		const tok = t[0];
		if (/^\s+$/.test(tok)) out += esc(tok);
		else if (tok.startsWith('"') || tok.startsWith("'")) out += span('st', tok);
		else if (tok === '=' || tok === '>' || tok === '/>' || tok === '/') out += span('pn', tok);
		else if (/^[a-zA-Z_:@]/.test(tok)) out += span('at', tok);
		else out += esc(tok);
	}
	return out;
}

/** Highlight CSS: comments, at-rules, selectors, declarations, values. */
export function highlightCss(src: string): string {
	let out = '';
	let i = 0;
	let inBlock = false; // inside { } -> declarations
	let inValue = false; // after ':' until ';' or '}'
	let inString = '';
	while (i < src.length) {
		const c = src[i]!;
		if (inString) {
			const end = src.indexOf(inString, i + 1);
			const stop = end === -1 ? src.length : end + 1;
			out += span('st', src.slice(i, stop));
			i = stop;
			inString = '';
			continue;
		}
		if (src.startsWith('/*', i)) {
			const end = src.indexOf('*/', i + 2);
			const stop = end === -1 ? src.length : end + 2;
			out += span('cm', src.slice(i, stop));
			i = stop;
			continue;
		}
		if (c === '"' || c === "'") { inString = c; continue; }
		if (c === '{') { inBlock = true; inValue = false; out += span('pn', c); i++; continue; }
		if (c === '}') { inBlock = false; inValue = false; out += span('pn', c); i++; continue; }
		if (c === ';') { inValue = false; out += span('pn', c); i++; continue; }
		if (c === ':' && inBlock) { inValue = true; out += span('pn', c); i++; continue; }
		if (/\s/.test(c)) { out += c; i++; continue; }
		// Read a word-ish run.
		const wm = /^[@#.]?[\w-]+(?:\([^)]*\))?[%\w.-]*/.exec(src.slice(i));
		const word = wm ? wm[0] : c;
		if (word.startsWith('@')) out += span('kw', word);
		else if (!inBlock) out += span('sl', word);
		else if (!inValue) out += span('pr', word);
		else if (/^-?[\d.]+/.test(word)) out += span('nm', word);
		else out += span('vl', word);
		i += word.length;
	}
	return out;
}