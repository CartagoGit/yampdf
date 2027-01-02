// Editor tooling tests (S1): highlighter escaping/tokens, Prettier format
// (bundled standalone), examples module roundtrip through a storage adapter.
import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { highlightHtml, highlightCss, highlightJson, highlightProjection, highlightSdk } from '../src/client/highlight.ui.ts';
import { sourceDiagnosticFromError, styleSourceDiagnosticFromError, validateBrowserProjectionSource, validateHtmlSource, validateJsonArraySource, validateStyleSource } from '../src/client/code-diagnostics.ui.ts';
import { BUILTIN_EXAMPLES, loadUserExamples, saveUserExample, updateUserExample, deleteUserExample, allExamples, examplePublicationIdentity, exportUserExamples, importUserExamples, parseTemplateArchive, TEMPLATE_ARCHIVE_FORMAT, TEMPLATE_ARCHIVE_VERSION, type StorageAdapter } from '../src/client/examples.ui.ts';
import { BUILTIN_DATA_PRESETS } from '../src/client/data-presets.ui.ts';
import { projectTrustedDataVariantRow, supportsTrustedDataVariantProjection, TRUSTED_DATA_VARIANT_PROJECTION } from '../src/client/data-variant-preview.ui.ts';
import dataVariantsRegistry from '../templates/data-variants.registry.json';
import { ACTUAL_TEMPLATE_ID, DuplicateRecordNameError, selectTemplateRecordIdentity, templateManagerEntries } from '../src/client/template-manager.ui.ts';
import { createPublicationIdentity } from '../src/client/publication-identity.model.ts';
import { buildSdkSourceSet } from '../src/client/sdk-source.registry.ts';
import { compileString, Logger } from 'sass';
import { formatHtml, formatCss, formatStyle, templateSass } from '../src/client/format.ui.ts';
import { pageSizeControlState, resolvePageSize } from '../src/client/page-size.ui.ts';
import { compilePreviewStyle } from '../src/client/style-compiler.ui.ts';
import { bindCopyCodeControl } from '../src/client/copy-code.ui.ts';
import { STRINGS, t } from '../src/client/i18n.ui.ts';
import { mediaArchivePreviewUrl, parseMediaArchive, resolveMediaSourceReferences, type MediaAsset } from '../src/client/media.ui.ts';
import { readPreviewStyleEntry } from './view-source.helper.ts';

function memoryStorage(): StorageAdapter & { dump(): Map<string, string> } {
	const m = new Map<string, string>();
	return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); }, dump: () => m };
}

const appBootstrap = readFileSync(join(import.meta.dir, '../src/client/app.ui.tsx'), 'utf8');
const studioController = readFileSync(join(import.meta.dir, '../src/application/studio-controller.service.ts'), 'utf8');
const previewCommand = readFileSync(join(import.meta.dir, '../src/application/preview-command.service.ts'), 'utf8');

test('switching any bundled CSS template to indented Sass preserves every compiled rule', async () => {
	const templates = BUILTIN_EXAMPLES.filter(item => (item.styleType ?? 'css') === 'css');
	expect(templates.length).toBeGreaterThan(20);
	for (const item of templates) {
		const css = await formatCss(item.css);
		const indented = compileString(templateSass(css), { syntax: 'indented', logger: Logger.silent });
		expect(indented.css, item.id).toBe(compileString(css, { syntax: 'scss', logger: Logger.silent }).css);
	}
}, 30_000);

describe('authoring workflow labels', () => {
	test('distinguishes a starting template, template library, capability fields, and final render in both languages', () => {
		expect(STRINGS.templateSelectorLabel).toMatchObject({ en: 'Starting template', es: 'Plantilla inicial' });
		expect(STRINGS.editorTabTemplates).toMatchObject({ en: 'Library', es: 'Biblioteca' });
		expect(STRINGS.templateLibraryTabLabel).toMatchObject({ en: 'Template library', es: 'Biblioteca de plantillas' });
		expect(STRINGS.operationInputReference).toMatchObject({ en: 'Fields', es: 'Campos' });
		expect(STRINGS.operationInputReferenceTitle).toMatchObject({
			en: 'Operation capability fields and defaults. Edit document data in the Data tab.',
			es: 'Campos y valores predeterminados de la operación. Edita los datos del documento en la pestaña Datos.',
		});
		expect(STRINGS.renderBtn).toMatchObject({ en: 'Render final PDF', es: 'Generar PDF final' });
		const editor = readFileSync(join(import.meta.dir, '../src/client/components/editor.component.tsx'), 'utf8');
		const operation = readFileSync(join(import.meta.dir, '../src/client/operation-workspace.ui.ts'), 'utf8');
		expect(editor).toContain('data-i18n="editorTabTemplates" data-i18n-title="templateLibraryTabLabel" data-i18n-aria-label="templateLibraryTabLabel"');
		expect(editor).toContain('data-i18n-title="renderBtn" data-i18n-aria-label="renderBtn"');
		expect(operation).toContain("'data-i18n-title': 'operationInputReferenceTitle'");
	});
});

describe('trusted registry row projection', () => {
	test('projects edited invoice values through the bundled safe implementation and rejects custom runtimes', () => {
		const invoice = BUILTIN_EXAMPLES.find(({ id }) => id === 'invoice');
		const preset = BUILTIN_DATA_PRESETS.find(({ id }) => id === 'invoice-research');
		expect(invoice?.html).toContain('data-print-field="invoiceNumber"');
		expect(preset?.data[0]).toBeDefined();
		const row = { ...(preset?.data[0] as Record<string, unknown>), copy: '<script>changed</script>', invoiceNumber: 'INV<&"' };
		const projected = projectTrustedDataVariantRow(row, { html: invoice!.html });
		// Execute only the checked-in trusted registry in this Bun test; browser flows never compile callbacks.
		const bundledRegistryProject = new Function('item', 'base', dataVariantsRegistry.projection) as (item: unknown, base: { html: string }) => { html: string };
		expect(projected).toEqual(bundledRegistryProject(row, { html: invoice!.html }));
		expect(projected.html).toContain('&lt;script&gt;changed&lt;/script&gt;');
		expect(projected.html).toContain('INV&lt;&amp;&quot;');
		expect(projected.html).not.toContain('<script>changed</script>');
		expect(supportsTrustedDataVariantProjection('web-js', TRUSTED_DATA_VARIANT_PROJECTION)).toBe(true);
		expect(supportsTrustedDataVariantProjection('php', TRUSTED_DATA_VARIANT_PROJECTION)).toBe(false);
		expect(supportsTrustedDataVariantProjection('web-js', 'return item;')).toBe(false);
	});

	test('selected row jobs use the static projection and never validate or compile edited callback source', () => {
		const buildRepeatJob = previewCommand.slice(previewCommand.indexOf('async buildRepeatJob('), previewCommand.indexOf('private setDataVariantRowSelection('));
		expect(buildRepeatJob).toContain('projectTrustedDataVariantRow(row, base)');
		expect(buildRepeatJob).toContain('this.supportsSelectedRowProjection(state)');
		const selectedProjectionGate = previewCommand.slice(previewCommand.indexOf('private supportsSelectedRowProjection('), previewCommand.indexOf('private setDataVariantRowSelection('));
		expect(selectedProjectionGate).toContain('supportsTrustedDataVariantProjection(state.projectionRuntime, state.projection)');
		expect(buildRepeatJob).toContain('state.dataVariantRowIndex !== null');
		expect(buildRepeatJob.indexOf('state.dataVariantRowIndex !== null')).toBeLessThan(buildRepeatJob.indexOf('validateProjectionDraft(runtime, state.dataJson, state.projection)'));
		expect(buildRepeatJob).toContain('operation: \'renderBatch\'');
	});
});

describe('Preact application ownership', () => {
	test('app entrypoint is a thin bootstrap and feature owners are checked in separately', () => {
		expect(appBootstrap.trim()).toBe([
			"import '../application/studio-controller.service.ts';",
			"import './local-pdf-open.ui.ts';",
		].join('\n'));
		expect(appBootstrap).not.toMatch(/fetch\(|<section|addEventListener/);
		for (const relativePath of [
			'../src/features/data/data-feature.service.ts',
			'../src/features/templates/template-feature.service.ts',
			'../src/features/summary/summary-feature.service.ts',
			'../src/client/components/app-shell.component.tsx',
			'../src/client/components/editor.component.tsx',
			'../src/client/components/pdf-viewer.component.tsx',
		]) {
			expect(existsSync(join(import.meta.dir, relativePath))).toBe(true);
		}
		expect(studioController).toContain('new DataFeatureService');
		expect(studioController).toContain('new TemplateFeatureService');
		expect(studioController).toContain('new SummaryFeatureService');
	});

	test('repeat/projection commands reuse publication identity without a second PDF byte digest', () => {
		expect(previewCommand).not.toContain('crypto.subtle.digest');
		expect(previewCommand).not.toMatch(/pdfSha256\s*\(/);
		const bootstrap = previewCommand.slice(
			previewCommand.indexOf('async bootstrapFinalSession('),
			previewCommand.indexOf('async serverProjectionPayload('),
		);
		expect(bootstrap).toContain('await pdfBytesSha256(pdf) !== generation.pdfSha256');
		expect(previewCommand.match(/pdfBytesSha256\(/g)).toHaveLength(1);
		expect(previewCommand).toContain('this.samePdfBytes(committedPdf, pdf)');
		expect(previewCommand).toContain('generation.generationRevision !== committed.revision');
		expect(previewCommand).toContain('session.generation?.publicationId !== generation.publicationId');
	});

	test('Sass entrypoint composes isolated BEM partials and stays under 150 lines', () => {
		const styleEntry = readPreviewStyleEntry();
		const entryLines = styleEntry.trim().split('\n');
		expect(entryLines.length).toBeLessThan(150);
		expect(entryLines.every((line) => /^@use '[^']+';$/.test(line))).toBe(true);
		expect(styleEntry).toContain("@use '../../../../../libs/app-shell/chrome';");
		const previewPartials = ['editor', 'templates', 'data', 'summary', 'viewer'];
		const bemModules = [
			'../../../libs/app-shell/_chrome.scss',
			...previewPartials.map((partial) => `../src/client/styles/components/_${partial}.scss`),
		];
		for (const partial of bemModules) {
			const source = readFileSync(join(import.meta.dir, partial), 'utf8');
			expect(source, partial).toContain('&__');
			expect(source, partial).toContain('&--');
		}
	});

	test('copy uses current source verbatim and detaches its click listener', async () => {
		const button = new EventTarget() as HTMLButtonElement;
		const status = { textContent: '' } as HTMLElement;
		const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
		const copies: string[] = [];
		let source = 'initial';
		const dispose = bindCopyCodeControl({ button, status, source: () => source, language: () => 'es' });
		try {
			Object.defineProperty(navigator, 'clipboard', {
				configurable: true,
				value: { writeText: async (text: string) => { copies.push(text); } },
			});
			source = '  <p>á & β</p>\n\t\n';
			button.dispatchEvent(new Event('click'));
			await Bun.sleep(0);
			expect(status.textContent).toBe(t('codeCopied', 'es'));
			dispose();
			button.dispatchEvent(new Event('click'));
			expect(copies).toEqual([source]);
		} finally {
			dispose();
			if (original) Object.defineProperty(navigator, 'clipboard', original);
			else Reflect.deleteProperty(navigator, 'clipboard');
		}
	});

	test('every Preview source surface shares the exact-source copy control', () => {
		const copyComponent = readFileSync(join(import.meta.dir, '../src/client/components/copy-code-control.component.tsx'), 'utf8');
		const templateService = readFileSync(join(import.meta.dir, '../src/features/templates/template-feature.service.ts'), 'utf8');
		const dataService = readFileSync(join(import.meta.dir, '../src/features/data/data-feature.service.ts'), 'utf8');
		const summaryService = readFileSync(join(import.meta.dir, '../src/features/summary/summary-feature.service.ts'), 'utf8');
		expect(copyComponent).toContain('role="status" aria-live="polite"');
		expect(templateService).toContain("() => this.html.value");
		expect(templateService).toContain("() => this.htmlPreview.dataset.copySource ?? ''");
		expect(dataService).toContain("() => this.repeatData.value");
		expect(dataService).toContain("() => this.presetPreview.textContent ?? ''");
		expect(summaryService).toContain("this.currentSet?.files.find((file) => file.path === this.selectedPath)?.content");
	});
});

describe('syntax highlighter (pure, escaped)', () => {
	test('JSON and runtime projection are highlighted while source stays escaped', () => {
		const json = highlightJson('{"item":"<script>","enabled":true}');
		const python = highlightProjection('def project(row): return row', 'python');
		const php = highlightProjection('return $row;', 'php');
		expect(json).toContain('tk-st');
		expect(json).toContain('tk-kw');
		expect(json).toContain('&lt;script&gt;');
		expect(json).not.toContain('<script>');
		expect(python).toContain('tk-kw');
		expect(php).toContain('tk-at');
	});

	test('HTML: tags, attrs, strings, comments tokenized; output escaped', () => {
		const out = highlightHtml('<div class="a"><!-- note --><b>x</b></div>');
		expect(out).toContain('tk-tg');
		expect(out).toContain('tk-at');
		expect(out).toContain('tk-st');
		expect(out).toContain('tk-cm');
		expect(out).not.toContain('<div');
		expect(out).toContain('&lt;');
	});
	test('HTML: raw text with < > & is escaped (no injection)', () => {
		const out = highlightHtml('<p>a < b && c > d</p><script>alert(1)</script>');
		expect(out).toContain('&lt;');
		expect(out).not.toMatch(/<script/);
	});
	test('HTML: literal and incomplete angle brackets stay visible', () => {
		for (const [source, escaped] of [
			['2 < 3', '2 &lt; 3'],
			['a << b', 'a &lt;&lt; b'],
			['a<', 'a&lt;'],
			['<', '&lt;'],
			['&lt; < 3', '&amp;lt; &lt; 3'],
		] as const) {
			expect(highlightHtml(source)).toBe(escaped);
		}
		const markup = highlightHtml('<p>2 < 3</p>');
		expect(markup).toContain('<span class="tk-tg">p</span>');
		expect(markup.replace(/<\/?span(?: class="tk-[a-z]+")?>/gu, '')).toBe('&lt;p&gt;2 &lt; 3&lt;/p&gt;');
	});
	test('CSS: at-rules, selectors, properties, values, numbers, comments', () => {
		const out = highlightCss('@page { size: A4; margin: 10mm } /* c */ .x { color: #E63946 }');
		expect(out).toContain('tk-kw');
		expect(out).toContain('tk-sl');
		expect(out).toContain('tk-pr');
		expect(out).toContain('tk-vl');
		expect(out).toContain('tk-nm');
		expect(out).toContain('tk-cm');
	});

	test('HTML, stylesheet, JSON and JS diagnostics locate real parser errors without mutating source', async () => {
		const html = '<div></span>';
		const htmlDiagnostic = await validateHtmlSource(html);
		expect(htmlDiagnostic?.line).toBe(1);
		expect(htmlDiagnostic?.column).toBe(6);
		expect(htmlDiagnostic?.message).toMatch(/closing tag/i);
		expect(html).toBe('<div></span>');
		const css = 'main { color: "unterminated';
		const cssDiagnostic = await validateStyleSource(css, 'css');
		expect(cssDiagnostic?.line).toBe(1);
		expect(cssDiagnostic?.message).toMatch(/unclosed string/i);
		const json = '[\n  {"name": }\n]';
		const jsonDiagnostic = validateJsonArraySource(json);
		expect(jsonDiagnostic?.line).toBe(2);
		expect(jsonDiagnostic?.message.length).toBeGreaterThan(0);
		const projection = 'return { html: ;';
		const projectionDiagnostic = validateBrowserProjectionSource(projection);
		expect(projectionDiagnostic?.message).toMatch(/unexpected/i);
		expect(projection).toBe('return { html: ;');
	});

	test('server runtime diagnostic text retains safe line information', () => {
		const php = sourceDiagnosticFromError('$base = [;', new Error('PHP Parse error: syntax error, unexpected token ";" in projection.php on line 2'));
		const python = sourceDiagnosticFromError('def project():\n  return', new Error('SyntaxError: invalid syntax (<projection>, line 2)'));
		expect(php.line).toBe(2);
		expect(python.line).toBe(2);
		expect(php.message).not.toContain('\n');
	});
	test('SDK examples: TS, PHP, Python and C receive escaped language tokens', () => {
		const samples = {
			ts: `import { render } from 'yampdf';\nconst pdf = render({ html: "<main>x</main>" });`,
			php: `<?php\nuse function YamPdf\\render;\n$pdf = render(['html' => '<main>x</main>']);`,
			python: `from yampdf import render\npdf = render({'html': '<main>x</main>'})`,
			c: `#include <stdio.h>\n#include "yampdf.h"\nint32_t result = yampdf_render_json(job, NULL, &pdf, &len, &err);`,
		};
		for (const [language, sample] of Object.entries(samples)) {
			const out = highlightSdk(sample, language as keyof typeof samples);
			expect(out).toContain('tk-kw');
			expect(out).toContain('tk-st');
			expect(out).toContain('tk-pn');
			expect(out).toContain('tk-pr');
			expect(out).not.toContain('<main>x</main>');
		}
	});
	test('empty input -> empty output', () => {
		expect(highlightHtml('')).toBe('');
		expect(highlightCss('')).toBe('');
		expect(highlightSdk('', 'ts')).toBe('');
	});
});

describe('formatter (real Prettier, bundled)', () => {
	test('the authored empty workspace already matches the formatter output', async () => {
		expect(await formatHtml('<main></main>\n')).toBe('<main></main>\n');
		expect(await formatCss('')).toBe('');
	});
	test('formatHtml indents nested markup', async () => {
		const out = await formatHtml('<div><ul><li>a</li><li>b</li></ul></div>');
		expect(out).toContain('\n');
		expect(out).toMatch(/^\s+<li>/m);
	}, 30000);
	test('formatCss expands one declaration per line and indents', async () => {
		const out = await formatCss('.a{color:red;margin:0}.b{padding:1mm}');
		expect(out).toMatch(/\.a \{\n {2}color: red;\n {2}margin: 0;\n\}/);
		expect(out).toContain('.b {');
		const less = await formatStyle('@ink:#0A1E5E;.a{color:@ink}', 'less');
		expect(less).toContain('color: @ink');
		const scss = await formatStyle('$ink:#0A1E5E;.a{color:$ink}', 'scss');
		expect(scss).toContain('color: $ink');
		expect(await formatStyle('a\n  color: red', 'sass')).toBe('a\n  color: red');
	}, 30000);
	test('formatter preserves content (roundtrip token check)', async () => {
		const html = '<main class="x"><h1>Título</h1><p>ñ &amp; ü</p></main>';
		const out = await formatHtml(html);
		expect(out).toContain('Título');
		expect(out).toContain('ñ');
	}, 30000);
});

describe('stylesheet compiler', () => {
	test('Less compiles to CSS locally; native core types pass through unchanged', async () => {
		const compiled = await compilePreviewStyle('less', '@ink: #0A1E5E; main { color: @ink; }');
		expect(compiled.type).toBe('css');
		expect(compiled.content).toContain('color: #0A1E5E');
		expect(await compilePreviewStyle('scss', '$ink: red; .a { color: $ink; }')).toEqual({ type: 'scss', content: '$ink: red; .a { color: $ink; }' });
		expect(await compilePreviewStyle('sass', 'a\n  color: red')).toEqual({ type: 'sass', content: 'a\n  color: red' });
	});
	test('Less compile failures become bounded language/phase diagnostics without mutating source', async () => {
		const source = 'main { color: @missing';
		let failure: unknown;
		try { await compilePreviewStyle('less', source); } catch (error) { failure = error; }
		expect(failure).toBeInstanceOf(Error);
		const diagnostic = styleSourceDiagnosticFromError(source, 'less', 'compile', failure);
		expect(diagnostic).toMatchObject({ language: 'less', phase: 'compile' });
		expect(diagnostic.message.length).toBeGreaterThan(0);
		expect(diagnostic.message.length).toBeLessThanOrEqual(180);
		expect(diagnostic.message).not.toContain('preview.less');
		expect(diagnostic.message).not.toContain('/tmp/');
		expect(source).toBe('main { color: @missing');
		const unsafe = styleSourceDiagnosticFromError(source, 'less', 'compile', new Error(
			'Less failed at /tmp/private/session.less and https://user:secret@example.test/a with data:image/png;base64,QUJD',
		));
		expect(unsafe.message).toContain('Less failed');
		expect(unsafe.message).not.toMatch(/\/tmp\/|secret|data:image|QUJD|example\.test/u);
	});
	test('Less has no file, plugin or inline JavaScript access', async () => {
		for (const source of ['@import "missing.less";', '@plugin "missing";', 'h1 {width: `1 + 1`;}']) {
			await expect(compilePreviewStyle('less', source)).rejects.toThrow();
		}
	});

	test('remote Less imports are rejected before the compiler can request them', async () => {
		await expect(compilePreviewStyle('less', '@import "https://example.com/x.less";')).rejects.toThrow('Remote Less imports');
	});
});

describe('custom page sizes', () => {
	test('accepts positive mm/cm/in/pt pairs and rejects empty or non-positive values', () => {
		expect(resolvePageSize('custom', '74', '52', 'mm')).toEqual(['74mm', '52mm']);
		expect(resolvePageSize('custom', '8.5', '11', 'in')).toEqual(['8.5in', '11in']);
		expect(resolvePageSize('custom', '12', '18', 'pt')).toEqual(['12pt', '18pt']);
		expect(resolvePageSize('custom', '', '20', 'cm')).toBeNull();
		expect(resolvePageSize('custom', '0', '20', 'cm')).toBeNull();
	});
	test('restores a saved custom pair, converting mixed units to millimeters', () => {
		expect(pageSizeControlState(['74mm', '52mm'])).toEqual({ selection: 'custom', width: '74', height: '52', unit: 'mm' });
		expect(pageSizeControlState(['4in', '10cm'])).toEqual({ selection: 'custom', width: '101.6', height: '100', unit: 'mm' });
	});
});

describe('document studio workspaces', () => {
	test('tabs own Templates, Options and Summary while Data owns media and item dimensions', () => {
		const components = join(import.meta.dir, '../src/client/components');
		const editor = readFileSync(join(components, 'editor.component.tsx'), 'utf8');
		const data = readFileSync(join(components, 'data-workspace.component.tsx'), 'utf8');
		const workspaceEnd = data.indexOf('export function DataPresetDialog');
		const dataWorkspace = data.slice(0, workspaceEnd);
		const dataDialog = data.slice(workspaceEnd);
		const templates = readFileSync(join(components, 'template-workspace.component.tsx'), 'utf8');
		const summaryPath = join(components, 'summary-workspace.component.tsx');
		const ids = ['editorTabHtml', 'editorTabStyles', 'editorTabData', 'editorTabTemplates', 'editorTabOptions', 'editorTabSummary'];
		const positions = ids.map((id) => editor.indexOf(`id="${id}"`));
		expect(positions.every((position) => position >= 0)).toBe(true);
		expect(positions).toEqual([...positions].sort((left, right) => left - right));
		expect(editor.indexOf('editor-tabs-spacer')).toBeGreaterThan(editor.indexOf('id="editorTabData"'));
		expect(editor.indexOf('editor-tabs-spacer')).toBeLessThan(editor.indexOf('id="editorTabTemplates"'));
		expect(editor).toContain('editorTemplatesPanel');
		expect(editor).toContain('editorSummaryPanel');
		expect(dataWorkspace).toContain('id="mediaFile"');
		expect(dataWorkspace).toContain('id="dataItemControls"');
		expect(dataDialog).not.toContain('id="mediaFile"');
		expect(dataDialog).not.toContain('id="dataItemControls"');
		expect(templates).toContain('TemplateLibraryWorkspace');
		expect(templates).toContain('Manage templates');
		expect(summaryPath.endsWith('summary-workspace.component.tsx')).toBe(true);
		expect(existsSync(summaryPath)).toBe(true);
		expect(readFileSync(summaryPath, 'utf8')).toContain('id="summaryFileHint"');
	});

	test('files Summary exports the runtime, resolved HTML and stylesheet', () => {
		const job = {
			contractVersion: 0 as const,
			operation: 'renderBatch' as const,
			documents: [{
				contractVersion: 0,
				operation: 'render',
				html: '<main>Exact</main>',
				styles: [{ type: 'css', content: 'main{color:#0A1E5E}' }],
				size: ['100mm', '50mm'],
			}],
			repeatOrder: 'sequential' as const,
		};
		const sourceSet = buildSdkSourceSet('ts', 'files', job);
		expect(sourceSet.files.map(({ path }) => path).sort()).toEqual([
			'document.html',
			'index.ts',
			'styles-00.css',
		]);
		expect(sourceSet.job).toEqual(job);
		expect(sourceSet.files.find(({ path }) => path === 'document.html')!.content).toBe('<main>Exact</main>');
		expect(sourceSet.files.find(({ path }) => path === 'styles-00.css')!.content).toBe('main{color:#0A1E5E}');
		expect(sourceSet.files[0]?.content).toContain('document.html');
	});

	test('files Summary omits tabs for empty optional HTML, CSS and data sources', () => {
		const sourceSet = buildSdkSourceSet('ts', 'files', {
			contractVersion: 0,
			operation: 'render',
			html: '',
			styles: [],
			size: 'A4',
		});
		expect(sourceSet.files.map(({ path }) => path).sort()).toEqual(['index.ts']);
	});
});

describe('examples gallery', () => {
	test('portable template source resolves bundled media aliases in HTML and CSS', () => {
		const asset: MediaAsset = {
			id: 'media-product',
			name: 'product.webp',
			alias: 'product',
			mimeType: 'image/webp',
			size: 8,
			dataUrl: 'data:image/webp;base64,AA==',
		};
		const source = '<img src="asset:product"><style>main{background:url(asset:product)}body{background:url(asset:missing)}</style>';
		const resolved = resolveMediaSourceReferences(source, [asset]);
		expect(resolved.match(/data:image\/webp;base64,AA==/g)).toHaveLength(2);
		expect(resolved).not.toContain('asset:missing');
		expect(resolved).toContain('data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==');
		const archive = JSON.stringify({ format: 'yampdf-media', version: 1, assets: [asset] });
		expect(mediaArchivePreviewUrl(archive, 'asset:product')).toBe(asset.dataUrl);
		expect(mediaArchivePreviewUrl('{"format":"yampdf-media","version":1,"assets":[{"mimeType":"text/html","dataUrl":"data:text/html;base64,AA=="}]}')).toBeNull();
	});

	test('>=23 built-in examples, bilingual names, advanced source and local visual assets', () => {
		expect(BUILTIN_EXAMPLES.length).toBeGreaterThanOrEqual(23);
		expect(new Set(BUILTIN_EXAMPLES.map((example) => example.id)).size).toBe(BUILTIN_EXAMPLES.length);
		const withImages = BUILTIN_EXAMPLES.filter((example) => /asset:[a-zA-Z0-9_-]+/.test(`${example.html}\n${example.css}`));
		expect(withImages.length).toBeGreaterThanOrEqual(12);
		for (const e of BUILTIN_EXAMPLES) {
			expect(e.name.en.length).toBeGreaterThan(0);
			expect(e.name.es.length).toBeGreaterThan(0);
			expect(e.html.length).toBeGreaterThan(0);
			expect(e.css.length).toBeGreaterThan(0);
			// The size is a NAME or a physical [width, height] pair: the
			// assertion reads the shape it really has.
			if (typeof e.size === 'string') {
				expect(['css', 'A4', 'A5', 'Letter', '100x50']).toContain(e.size);
			} else {
				expect(e.size.length).toBe(2);
				expect(e.size[0]!.length).toBeGreaterThan(0);
				expect(e.size[1]!.length).toBeGreaterThan(0);
			}
			expect(e.builtin).toBe(true);
		}
	});
	test('canonical archive files are complete, portable and parse through Import/Export', async () => {
		const templateDirectory = join(import.meta.dir, '../templates');
		const assetDirectory = join(import.meta.dir, '../public/template-assets');
		const files = readdirSync(templateDirectory).filter((file) => file.endsWith('.template.json')).sort();
		const ids = new Set<string>();
		const referencedAliases = new Set<string>();
		expect(files).toHaveLength(BUILTIN_EXAMPLES.length);
		for (const file of files) {
			const source = readFileSync(join(templateDirectory, file), 'utf8');
			const archive = JSON.parse(source) as { format?: unknown; version?: unknown; templates?: unknown[] };
			expect(archive.format).toBe(TEMPLATE_ARCHIVE_FORMAT);
			expect(archive.version).toBe(TEMPLATE_ARCHIVE_VERSION);
			expect(archive.templates).toHaveLength(1);
			const parsed = parseTemplateArchive(source);
			expect(parsed).toHaveLength(1);
			const template = parsed[0]!;
			const filenameId = basename(file, '.template.json');
			expect(template.id).toBe(filenameId);
			expect(ids.has(template.id)).toBe(false);
			ids.add(template.id);
			expect(template.html.length).toBeGreaterThan(120);
			expect(template.css.length).toBeGreaterThan(120);
			expect(`${template.html}\n${template.css}`).not.toMatch(/https?:\/\//i);
			expect(template.styleType).toBe('css');
			expect(typeof template.dataJson).toBe('string');
			expect(Array.isArray(JSON.parse(template.dataJson!))).toBe(true);
			expect(typeof template.projection).toBe('string');
			expect(template.projectionRuntime).toBe('web-ts');
			expect(template.repeatEnabled).toBe(false);
			expect(template.repeatOrder).toBe('sequential');
			expect(template.repeatCount).toBe(1);
			expect(typeof template.mediaArchive).toBe('string');
			const assets = await parseMediaArchive(template.mediaArchive!);
			const rawMedia = JSON.parse(template.mediaArchive!) as { assets?: unknown[] };
			expect(rawMedia.assets?.length ?? 0).toBe(assets.length);
			expect(new Set(assets.map((asset) => asset.id)).size).toBe(assets.length);
			const aliases = new Set(assets.map((asset) => asset.alias));
			for (const match of `${template.html}\n${template.css}`.matchAll(/asset:([a-zA-Z0-9_-]+)/g)) {
				expect(aliases.has(match[1]!)).toBe(true);
				referencedAliases.add(match[1]!);
			}
		}
		expect([...ids].sort()).toEqual(BUILTIN_EXAMPLES.map((template) => template.id).sort());
		const assetFiles = readdirSync(assetDirectory).filter((file) => file.endsWith('.webp'));
		expect(assetFiles.length).toBeGreaterThan(0);
		for (const assetFile of assetFiles) {
			const assetPath = join(assetDirectory, assetFile);
			const bytes = readFileSync(assetPath);
			expect(bytes.byteLength).toBeLessThanOrEqual(100 * 1024);
			expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
			expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
			expect(statSync(assetPath).isFile()).toBe(true);
		}
	});
	test('user example roundtrip: save -> load -> delete', () => {
		const s = memoryStorage();
		expect(loadUserExamples(s)).toEqual([]);
		const created = saveUserExample(s, { name: { en: 'Mine', es: 'Mío' }, html: '<p>x</p>', css: 'p{color:red}', size: ['74mm', '52mm'] });
		expect(created.id.startsWith('user-')).toBe(true);
		const loaded = loadUserExamples(s);
		expect(loaded.length).toBe(1);
		expect(loaded[0]!.name.es).toBe('Mío');
		expect(loaded[0]!.size).toEqual(['74mm', '52mm']);
		expect(loaded[0]!.styleType).toBe('css');
		expect(allExamples(s).length).toBe(BUILTIN_EXAMPLES.length + 1);
		const updated = updateUserExample(s, created.id, { name: { en: 'Renamed', es: 'Renombrado' }, html: '<p>updated</p>', css: 'p{color:blue}', size: 'A4' });
		expect(updated?.id).toBe(created.id);
		expect(loadUserExamples(s)).toHaveLength(1);
		expect(loadUserExamples(s)[0]!.name.es).toBe('Renombrado');
		deleteUserExample(s, created.id);
		expect(loadUserExamples(s)).toEqual([]);
		expect(allExamples(s).length).toBe(BUILTIN_EXAMPLES.length);
	});
	test('complete workspace template round-trips document, data, projection, options and media while legacy archives normalize', () => {
		const storage = memoryStorage();
		const complete = {
			name: { en: 'Complete workspace', es: 'Workspace completo' },
			html: '<main>${item.name}</main>',
			css: '@page{size:100mm 50mm}main{color:#0A1E5E}',
			styleType: 'css' as const,
			size: ['100mm', '50mm'] as [string, string],
			imageOptimization: { mode: 'lossy', qualityPercent: 50 } as const,
			dataJson: '[{"name":"Ada"}]',
			projection: 'return { html: `<main>${item.name}</main>` };',
			projectionRuntime: 'web-ts' as const,
			operation: 'data' as const,
			repeatEnabled: true,
			repeatOrder: 'interleaved' as const,
			repeatCount: 3,
			mediaArchive: '{"format":"yampdf-media","version":1,"assets":[]}',
		};
		const saved = saveUserExample(storage, complete);
		const restored = loadUserExamples(storage)[0] as typeof saved & typeof complete;
		expect(restored.dataJson).toBe(complete.dataJson);
		expect(restored.projection).toBe(complete.projection);
		expect(restored.projectionRuntime).toBe('web-ts');
		expect(restored.operation).toBe('data');
		expect(restored.repeatEnabled).toBe(true);
		expect(restored.repeatOrder).toBe('interleaved');
		expect(restored.repeatCount).toBe(3);
		expect(restored.mediaArchive).toBe(complete.mediaArchive);
		const copied = memoryStorage();
		expect(importUserExamples(copied, exportUserExamples(storage))).toEqual({ imported: 1, skipped: 0 });
		expect(loadUserExamples(copied)[0]).toMatchObject(complete);

		const legacy = parseTemplateArchive(JSON.stringify({ templates: [{
			name: { en: 'Legacy', es: 'Legado' }, html: '<p>old</p>', css: 'p{color:red}', size: 'A4',
		}] }))[0]!;
		expect(legacy.dataJson).toBeUndefined();
		expect(legacy.projection).toBeUndefined();
		expect(legacy.projectionRuntime).toBeUndefined();
		expect(legacy.operation).toBeUndefined();
		expect(legacy.repeatEnabled).toBeUndefined();
		expect(legacy.repeatOrder).toBeUndefined();
		expect(legacy.repeatCount).toBeUndefined();
		expect(legacy.mediaArchive).toBeUndefined();
		expect(legacy.imageOptimization).toBeUndefined();
	});
	test('template names are Unicode- and case-insensitively unique unless overwrite is explicit', () => {
		const storage = memoryStorage();
		const original = saveUserExample(storage, {
			name: { en: '  ＣＡＦÉ  ', es: '  ＣＡＦÉ  ' },
			html: '<p>original</p>',
			css: 'p{color:red}',
			size: 'A4',
		});
		expect(original.name.en).toBe('CAFÉ');
		expect(() => saveUserExample(storage, {
			name: { en: BUILTIN_EXAMPLES[0]!.name.en.toUpperCase(), es: BUILTIN_EXAMPLES[0]!.name.en.toUpperCase() },
			html: '<p>built-in collision</p>',
			css: 'p{color:red}',
			size: 'A4',
		})).toThrow(DuplicateRecordNameError);
		expect(() => saveUserExample(storage, {
			name: { en: 'café', es: 'CAFÉ' },
			html: '<p>duplicate</p>',
			css: 'p{color:blue}',
			size: 'A4',
		})).toThrow(DuplicateRecordNameError);
		expect(loadUserExamples(storage)).toHaveLength(1);
		const overwritten = saveUserExample(storage, {
			name: { en: 'CAFÉ', es: 'Cafe' },
			html: '<p>overwritten</p>',
			css: 'p{color:green}',
			size: 'A5',
		}, { overwrite: true });
		expect(overwritten.id).toBe(original.id);
		expect(loadUserExamples(storage)).toHaveLength(1);
		expect(loadUserExamples(storage)[0]!.html).toBe('<p>overwritten</p>');
	});
	test('legacy archive aliases preserve semantic selection identity and neutral state', () => {
		const recipeArchive = JSON.parse(readFileSync(join(import.meta.dir, '../templates/recipe.template.json'), 'utf8')) as {
			version: number;
			templates: Array<Record<string, unknown>>;
		};
		recipeArchive.templates[0] = {
			...recipeArchive.templates[0],
			name: { en: 'Imported recipe', es: 'Receta importada' },
		};
		const archiveSource = JSON.stringify(recipeArchive);
		const archiveSnapshot = JSON.stringify(recipeArchive);
		const parsed = parseTemplateArchive(archiveSource)[0]!;
		expect(parsed.id).toBe('recipe');
		expect(parsed.templateId).toBe('recipe');
		expect(JSON.stringify(recipeArchive)).toBe(archiveSnapshot);

		const storage = memoryStorage();
		expect(importUserExamples(storage, archiveSource)).toEqual({ imported: 1, skipped: 0 });
		const imported = loadUserExamples(storage)[0]!;
		expect(imported.templateId).toBe('recipe');
		const entries = templateManagerEntries({
			html: '<p>actual</p>',
			css: 'p{color:blue}',
			styleType: 'css',
			size: 'A5',
		}, [imported]);
		const publicationToken = 'editor-state-7';
		const selected = selectTemplateRecordIdentity(entries, imported.id, publicationToken);
		expect(selected).not.toBeNull();
		if (!selected) throw new Error('Imported template selection did not resolve');
		expect(selected).toEqual(createPublicationIdentity('recipe', `template-application:${publicationToken}:recipe`, publicationToken));
		expect(examplePublicationIdentity(imported, publicationToken)).toEqual(selected);
		const neutral = selectTemplateRecordIdentity(entries, ACTUAL_TEMPLATE_ID, publicationToken);
		expect(neutral).toEqual(createPublicationIdentity(null, null, publicationToken));

		const catalogArchive = JSON.parse(readFileSync(join(import.meta.dir, '../templates/catalog.template.json'), 'utf8')) as {
			version: number;
			templates: Array<Record<string, unknown>>;
		};
		catalogArchive.templates[0] = { ...catalogArchive.templates[0], id: 'grid' };
		const legacyCatalog = parseTemplateArchive(JSON.stringify(catalogArchive))[0]!;
		expect(legacyCatalog.id).toBe('catalog');
		expect(legacyCatalog.templateId).toBe('catalog');

		catalogArchive.templates[0] = { ...catalogArchive.templates[0], id: 'architecture' };
		expect(() => parseTemplateArchive(JSON.stringify(catalogArchive))).toThrow('No valid YamPdf templates found');
	});

	test('template manager keeps Actual first and archive parsing remains side-effect free', () => {
		const storage = memoryStorage();
		const saved = saveUserExample(storage, {
			name: { en: 'Saved', es: 'Guardada' },
			html: '<p>saved</p>',
			css: 'p{color:red}',
			size: 'A4',
		});
		const entries = templateManagerEntries({
			html: '<p>actual</p>',
			css: 'p{color:blue}',
			styleType: 'css',
			size: 'A5',
		}, [saved]);
		expect(entries.map((entry) => entry.kind)).toEqual(['actual', 'saved']);
		expect(entries[0]!.id).toBe(ACTUAL_TEMPLATE_ID);
		expect(entries[0]!.record.name.en).toBe('Actual');
		expect(entries[0]!.record.html).toBe('<p>actual</p>');
		const target = memoryStorage();
		const archive = exportUserExamples(storage);
		expect(parseTemplateArchive(archive)).toHaveLength(1);
		expect(loadUserExamples(target)).toEqual([]);
		expect(importUserExamples(target, archive)).toEqual({ imported: 1, skipped: 0 });
	});
	test('template archive exports portable source and imports without duplicating equivalent code', () => {
		const source = memoryStorage();
		saveUserExample(source, {
			name: { en: 'Less card', es: 'Tarjeta Less' },
			html: '<main>Less</main>',
			css: '@ink: #0A1E5E; main { color: @ink; }',
			styleType: 'less',
			size: ['74mm', '52mm'],
		});
		const archiveText = exportUserExamples(source);
		const archive = JSON.parse(archiveText) as { format: string; version: number; templates: unknown[] };
		expect(archive.format).toBe(TEMPLATE_ARCHIVE_FORMAT);
		expect(archive.version).toBe(TEMPLATE_ARCHIVE_VERSION);
		expect(archive.templates.length).toBe(1);
		const target = memoryStorage();
		expect(importUserExamples(target, archiveText)).toEqual({ imported: 1, skipped: 0 });
		expect(importUserExamples(target, archiveText)).toEqual({ imported: 0, skipped: 1 });
		expect(loadUserExamples(target)[0]!.styleType).toBe('less');
		const replacement = memoryStorage();
		saveUserExample(replacement, {
			name: { en: 'replacement', es: 'replacement' },
			html: '<main>old</main>',
			css: 'main{color:red}',
			size: 'A4',
		});
		const replacementArchive = JSON.stringify({ templates: [{
			name: { en: 'REPLACEMENT', es: 'REPLACEMENT' },
			html: '<main>new</main>',
			css: 'main{color:blue}',
			size: 'A5',
		}] });
		expect(importUserExamples(replacement, replacementArchive)).toEqual({ imported: 0, skipped: 1 });
		expect(importUserExamples(replacement, replacementArchive, { overwrite: true })).toEqual({ imported: 1, skipped: 0 });
		expect(loadUserExamples(replacement)[0]!.html).toBe('<main>new</main>');
	});
	test('archive overwrite preserves record IDs for a changed template identity and skips unchanged imports', () => {
		const source = memoryStorage();
		const original = saveUserExample(source, {
			name: { en: 'Stock tag', es: 'Etiqueta de stock' },
			html: '<p>first version</p>',
			css: '',
			size: 'A4',
		});
		const target = memoryStorage();
		expect(importUserExamples(target, exportUserExamples(source))).toEqual({ imported: 1, skipped: 0 });
		const imported = loadUserExamples(target)[0]!;
		const unchanged = target.get('yampdf-examples');
		expect(importUserExamples(target, exportUserExamples(source), { overwrite: true })).toEqual({ imported: 0, skipped: 1 });
		expect(target.get('yampdf-examples')).toBe(unchanged);
		updateUserExample(source, original.id, {
			name: { en: 'Inventory tag', es: 'Etiqueta de inventario' },
			html: '<p>second version</p>',
			css: '',
			size: 'A5',
		});
		const changed = exportUserExamples(source);
		expect(importUserExamples(target, changed)).toEqual({ imported: 0, skipped: 1 });
		expect(target.get('yampdf-examples')).toBe(unchanged);
		const blocker = saveUserExample(target, {
			name: { en: 'Another layout', es: 'Etiqueta de inventario' },
			html: '<p>other layout</p>',
			css: '',
			size: 'A3',
		});
		const conflicted = target.get('yampdf-examples');
		expect(importUserExamples(target, changed, { overwrite: true })).toEqual({ imported: 0, skipped: 1 });
		expect(target.get('yampdf-examples')).toBe(conflicted);
		deleteUserExample(target, blocker.id);
		expect(importUserExamples(target, changed, { overwrite: true })).toEqual({ imported: 1, skipped: 0 });
		expect(loadUserExamples(target)).toEqual([expect.objectContaining({
			id: imported.id, templateId: imported.templateId, html: '<p>second version</p>', size: 'A5',
		})]);
	});
	test('archive formats and versions are explicit while legacy records still import', () => {
		const templates = [{ name: { en: 'Archive', es: 'Archivo' }, html: '<p>test</p>', css: '', size: 'A4' }];
		const read = (header: object) => parseTemplateArchive(JSON.stringify({ templates, ...header }));
		expect(read({ format: TEMPLATE_ARCHIVE_FORMAT, version: 1 })).toEqual([expect.objectContaining(templates[0]!)]);
		expect(read({ version: 2 })).toHaveLength(1);
		expect(read({})).toHaveLength(1);
		expect(() => read({ format: 'other-archive', version: TEMPLATE_ARCHIVE_VERSION })).toThrow('Unsupported YamPdf template archive format');
		expect(() => read({ format: TEMPLATE_ARCHIVE_FORMAT, version: 0 })).toThrow('Unsupported YamPdf template archive version');
		expect(() => read({ format: TEMPLATE_ARCHIVE_FORMAT, version: 4 })).toThrow('Unsupported YamPdf template archive version');
		expect(() => read({ format: TEMPLATE_ARCHIVE_FORMAT, version: '3' })).toThrow('Unsupported YamPdf template archive version');
	});
	test('invalid archive shape throws; corrupt storage stays empty', () => {
		const s = memoryStorage();
		s.set('yampdf-examples', '{oops');
		expect(loadUserExamples(s)).toEqual([]);
		expect(() => importUserExamples(s, '{"format":"wrong","templates":{}}')).toThrow();
	});
	test('every built-in example formats cleanly (valid HTML/CSS)', async () => {
		for (const e of BUILTIN_EXAMPLES) {
			const h = await formatHtml(e.html);
			const c = await formatCss(e.css);
			expect(h.length).toBeGreaterThan(0);
			expect(c.length).toBeGreaterThan(0);
		}
	}, 60000);
});
