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
		// A '<' at this position already failed the tag check, so keep it as text.
		const next = src.indexOf('<', i + 1);
		const stop = next === -1 ? src.length : next;
		out += esc(src.slice(i, stop));
		i = stop;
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

export type SdkHighlightLanguage = 'ts' | 'js' | 'php' | 'python' | 'c' | 'java' | 'go' | 'dotnet' | 'core' | 'ruby' | 'shell';

const SCRIPT_KEYWORDS = new Set(['as', 'async', 'await', 'break', 'catch', 'class', 'const', 'continue', 'default', 'else', 'export', 'extends', 'false', 'finally', 'for', 'from', 'function', 'if', 'import', 'in', 'instanceof', 'interface', 'let', 'new', 'null', 'of', 'return', 'static', 'super', 'switch', 'throw', 'true', 'try', 'typeof', 'undefined', 'var', 'void', 'while', 'yield']);
const SDK_KEYWORDS: Record<SdkHighlightLanguage, Set<string>> = {
	java: new Set(['import', 'public', 'private', 'class', 'static', 'void', 'throws', 'try', 'new', 'return', 'var', 'final']),
	go: new Set(['package', 'import', 'func', 'if', 'err', 'nil', 'return', 'defer', 'var', 'const']),
	dotnet: new Set(['using', 'var', 'new', 'await', 'async', 'return', 'public', 'class', 'static']),
	core: new Set(['use', 'fn', 'let', 'mut', 'pub', 'impl', 'return', 'async', 'await', 'match']),
	ruby: new Set(['require', 'do', 'end', 'def', 'if', 'unless', 'return', 'true', 'false', 'nil']),
	shell: new Set(['install', 'add', 'require', 'get', 'dependency']),
	ts: SCRIPT_KEYWORDS,
	js: SCRIPT_KEYWORDS,
	php: new Set(['array', 'catch', 'class', 'echo', 'else', 'false', 'finally', 'fn', 'function', 'if', 'isset', 'new', 'null', 'require', 'return', 'static', 'throw', 'true', 'try', 'use']),
	python: new Set(['and', 'as', 'async', 'await', 'break', 'class', 'continue', 'def', 'elif', 'else', 'False', 'finally', 'for', 'from', 'if', 'import', 'in', 'is', 'lambda', 'None', 'not', 'or', 'pass', 'raise', 'return', 'True', 'try', 'while', 'with', 'yield']),
	c: new Set(['break', 'char', 'const', 'continue', 'double', 'else', 'float', 'for', 'if', 'include', 'int', 'int32_t', 'long', 'NULL', 'return', 'size_t', 'sizeof', 'struct', 'uint8_t', 'void', 'while']),
};

function quotedEnd(src: string, start: number, quote: string): number {
	let i = start + 1;
	while (i < src.length) {
		if (src[i] === '\\') { i += 2; continue; }
		if (src[i] === quote) return i + 1;
		i++;
	}
	return src.length;
}

export function isSdkHighlightLanguage(language: string): language is SdkHighlightLanguage {
	return Object.hasOwn(SDK_KEYWORDS, language);
}

/** Highlight generated SDK samples without injecting any of their HTML/JSON. */
export function highlightSdk(src: string, language: SdkHighlightLanguage): string {
	const keywords = SDK_KEYWORDS[language];
	let out = '';
	let i = 0;
	while (i < src.length) {
		const tail = src.slice(i);
		if (/\s/.test(src[i]!)) { out += src[i]!; i++; continue; }
		if (src.startsWith('/*', i)) {
			const end = src.indexOf('*/', i + 2);
			const stop = end === -1 ? src.length : end + 2;
			out += span('cm', src.slice(i, stop)); i = stop; continue;
		}
		if ((src.startsWith('//', i)) || (src[i] === '#' && ['python', 'php', 'ruby', 'shell'].includes(language))) {
			const end = src.indexOf('\n', i);
			const stop = end === -1 ? src.length : end;
			out += span('cm', src.slice(i, stop)); i = stop; continue;
		}
		if (language === 'c' && /^#\s*\w+/.test(tail)) {
			const directive = /^#\s*\w+/.exec(tail)![0];
			out += span('kw', directive); i += directive.length; continue;
		}
		if (language === 'php' && /^<\?php\b/.test(tail)) {
			out += span('kw', '<?php'); i += 5; continue;
		}
		const quote = src[i];
		if (quote === '"' || quote === "'" || quote === '`') {
			const stop = quotedEnd(src, i, quote);
			out += span('st', src.slice(i, stop)); i = stop; continue;
		}
		const number = /^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(tail)?.[0];
		if (number) { out += span('nm', number); i += number.length; continue; }
		const word = /^\$?[A-Za-z_][\w$]*/.exec(tail)?.[0];
		if (word) {
			if (word.startsWith('$')) out += span('at', word);
			else if (keywords.has(word)) out += span('kw', word);
			else if (/^\s*\(/.test(src.slice(i + word.length))) out += span('pr', word);
			else out += esc(word);
			i += word.length; continue;
		}
		const punctuation = /^[{}()[\];,.<>:=+\-*\/!?&|\\]+/.exec(tail)?.[0] ?? src[i]!;
		out += span('pn', punctuation);
		i += punctuation.length;
	}
	return out;
}

export function highlightJson(src: string): string {
	let out = '';
	let index = 0;
	while (index < src.length) {
		const character = src[index]!;
		if (/\s/.test(character)) { out += character; index++; continue; }
		if (character === '"') {
			const stop = quotedEnd(src, index, character);
			out += span('st', src.slice(index, stop));
			index = stop;
			continue;
		}
		const tail = src.slice(index);
		const number = /^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(tail)?.[0];
		if (number) { out += span('nm', number); index += number.length; continue; }
		const keyword = /^(?:true|false|null)\b/.exec(tail)?.[0];
		if (keyword) { out += span('kw', keyword); index += keyword.length; continue; }
		if (/^[{}\[\]:,]/.test(character)) out += span('pn', character);
		else out += esc(character);
		index++;
	}
	return out;
}

export function highlightCallback(src: string): string {
	return highlightSdk(src, 'js');
}

/** Highlight projection source in the language selected by the Preview runtime. */
export function highlightProjection(src: string, language: string): string {
	const normalized: SdkHighlightLanguage = language === 'php' || language === 'python' || language === 'c'
		? language
		: language === 'ts' || language === 'web-ts' ? 'ts' : 'js';
	return highlightSdk(src, normalized);
}
