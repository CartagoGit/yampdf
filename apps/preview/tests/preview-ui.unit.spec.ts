import { describe, expect, test } from 'bun:test';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STRINGS, LANGS, t } from '../src/client/i18n.ui.ts';
import { footerHtml, PROFILE_LINKS } from '../src/client/footer.ui.ts';
import { profileIcon, uiIcon } from '../src/client/icons.ui.ts';
import { SDK_LANGUAGES, sdkExample } from '../src/client/sdk-examples.ui.ts';
import { buildSdkSourceSet, type NeutralJob } from '../src/client/sdk-source.registry.ts';
import { buildSdkSourceSet as sharedSdkSourceSet } from '../../../libs/capabilities/sdk-source.registry.ts';
import { PREVIEW_LINK_THEMES } from '../../../libs/capabilities/preview-link.model.ts';
import { calculatePdfPageScales } from '../src/client/pdfview.ui.ts';
import { formatByteSize } from '../src/client/file-size.ui.ts';
import { readPreviewStyleSource, readPreviewViewSource } from './view-source.helper.ts';
import { PreviewChrome } from '../../../libs/app-shell/preview-chrome.component.tsx';

const root = join(import.meta.dir, '../../..');

describe('byte size formatting', () => {
	test('production client static closure keeps PDF.js and formatter demand-driven', async () => {
		const bundle = await Bun.build({
			entrypoints: [join(root, 'apps/preview/src/client/app.ui.tsx')],
			target: 'browser',
			format: 'esm',
			splitting: true,
			metafile: true,
			jsx: { factory: 'h', fragment: 'Fragment', runtime: 'automatic', importSource: 'preact' },
		});
		expect(bundle.success).toBe(true);
		const outputMap = new Map(Object.entries(bundle.metafile?.outputs ?? {}).map(([path, output]) => [path.replace(/^\.\//u, ''), output]));
		const outputs = [...outputMap.values()];
		const entry = outputs.find((output) => output.entryPoint?.endsWith('/app.ui.tsx'));
		expect(entry).toBeDefined();
		const staticClosure = new Set<string>();
		const eagerInputs: string[] = [];
		const visit = (outputPath: string): void => {
			const output = outputMap.get(outputPath);
			if (!output) throw new Error(`Missing transitive static output: ${outputPath}`);
			if (staticClosure.has(outputPath)) return;
			staticClosure.add(outputPath);
			for (const [input, detail] of Object.entries(output.inputs ?? {})) {
				if (detail.bytesInOutput > 0 && /pdfjs-dist|prettier|\/less\//u.test(input)) eagerInputs.push(input);
			}
			for (const imported of output.imports ?? []) {
				if (imported.kind === 'import-statement' && !('external' in imported && imported.external === true)) visit(imported.path.replace(/^\.\//u, ''));
			}
		};
		const entryPath = [...outputMap.entries()].find(([, output]) => output === entry)?.[0];
		expect(entryPath).toBeDefined();
		visit(entryPath!);
		expect(eagerInputs).toEqual([]);
	});

	test('scales B through TB with trimmed precision', () => {
		const cases = [
			[0, '0 B'],
			[1023, '1023 B'],
			[1024, '1 KB'],
			[1536, '1.5 KB'],
			[109640, '107.1 KB'],
			[1024 ** 2, '1 MB'],
			[1024 ** 3, '1 GB'],
			[1024 ** 4, '1 TB'],
		] as const;
		for (const [bytes, expected] of cases) expect(formatByteSize(bytes)).toBe(expected);
	});

	test('normalizes negative and non-finite values', () => {
		for (const bytes of [-1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
			expect(formatByteSize(bytes)).toBe('0 B');
		}
	});

	test('formats both generated PDF status paths without replacing localized status copy', () => {
		const commandSource = readFileSync(join(root, 'apps/preview/src/application/preview-command.service.ts'), 'utf8');
		expect(commandSource).toContain('humanByteLength: formatByteSize(committed.generation.byteLength)');
		expect(commandSource).toContain('publication.generation.humanByteLength');
		expect(commandSource).toContain("` (${formatByteSize(byteLength)}${duration === undefined ? '' : ` · ${formatRenderDuration(duration)}`})`");
	});
});

describe('shared app-shell primitives', () => {
	test('Preview chrome exposes a localized skip link and focusable workspace landmark', () => {
		const english = render(h(PreviewChrome, { locale: 'en' }));
		const spanish = render(h(PreviewChrome, { locale: 'es' }));
		expect(english).toContain('class="app-shell__skip" href="#preview-content">Skip to preview workspace</a>');
		expect(spanish).toContain('class="app-shell__skip" href="#preview-content">Saltar al espacio de vista previa</a>');
		const serverSource = readFileSync(join(root, 'apps/preview/src/server/preview.script.ts'), 'utf8');
		expect(serverSource).toContain("id: 'preview-content', class: 'workspace app-shell__workspace', tabIndex: -1");
	});

	test('keeps AppPanel and action wrappers semantic and forwards their original attributes', () => {
		const source = readPreviewViewSource();
		const appShell = source.slice(source.indexOf('export function AppPanel'), source.indexOf('export function AppActionButton'));
		const actions = source.slice(source.indexOf('export function AppActionButton'));
		expect(source).toContain("as?: 'section'");
		expect(source).toContain("as: 'article'");
		expect(source).toContain("as: 'div'");
		expect(source).toContain("as: 'a'");
		expect(source).toContain("as: 'figure'");
		expect(source).toContain("as: 'details'");
		expect(source).toContain("return className ? `app-panel ${className}` : 'app-panel'");
		expect(appShell).toContain('<section {...attributes} className={panelClassName(className)} />');
		expect(source).toContain("Extract<JSX.IntrinsicElements['a'], { href: unknown }>");
		expect(appShell).toContain("return h('a', anchorAttributes)");
		expect(actions).toContain('<button {...props} className={actionClassName(className)} />');
		expect(actions).toContain("return h('a', { ...props, className: actionClassName(className) } as AppActionLinkWithoutHref)");
		expect(source).toContain('return className ? `app-action ${className}` : \'app-action\'');
		expect(source).toContain('id="editorPanel" className="panel editor-panel" aria-labelledby="editorTitle"');
		expect(source).toContain('id="pdfPanel" className="panel result-panel" aria-labelledby="resultTitle"');
		expect(source).toContain('id="render" className="icon-btn primary"');
		expect(source).toContain('id="downloadPdf" className="icon-btn disabled"');
	});

	test('shared panel and action Sass contains mixins without adding global selectors', () => {
		const source = readFileSync(join(root, 'libs/app-shell/_primitives.scss'), 'utf8');
		expect(source).toContain('@mixin panel-surface');
		expect(source).toContain('@mixin action-control');
		expect(source).not.toMatch(/(?:^|\n)\s*(?:html|body|section|button|a|\.[\w-]+|#[\w-]+)\s*[{,]/m);
		const style = readFileSync(join(root, 'apps/preview/src/client/styles/components/_workspace.scss'), 'utf8');
		expect(style).toContain('@include primitives.panel-surface(transparent, 0, 0, none)');
		expect(style).toContain('.panel {');
		const shell = readFileSync(join(root, 'libs/app-shell/_chrome.scss'), 'utf8');
		expect(shell).toMatch(/\.app-panel\s*\{[^}]*@include primitives\.panel-surface/s);
		expect(shell).toMatch(/\.app-panel\s*\{[^}]*margin:\s*0;/s);
		expect(shell).not.toMatch(/\.app-panel\s*\{[^}]*\n\s*(?:background|border|border-radius|box-shadow):/s);
		expect(shell).toContain('.app-action {');
		expect(shell).toContain('@include primitives.action-control;');
	});

	test('preference swatches use only theme token keys sourced once from shared Sass', () => {
		const preferences = readFileSync(join(root, 'libs/app-shell/preferences.component.tsx'), 'utf8');
		const dropdown = readFileSync(join(root, 'libs/app-shell/dropdown.ui.ts'), 'utf8');
		const theme = readFileSync(join(root, 'libs/app-shell/_theme.scss'), 'utf8');
		expect(preferences).toContain('data-swatch={theme}');
		expect(preferences).not.toMatch(/#[0-9a-f]{6}/i);
		expect(dropdown).toContain('isAppTheme(value)');
		for (const token of PREVIEW_LINK_THEMES) {
			expect(theme.match(new RegExp(`--theme-swatch-${token}:\\s*#[0-9a-f]{6}`, 'gi'))).toHaveLength(1);
		}
	});
});

describe('UI policy §4: en/es parity + brand-only multi-theme', () => {
	test('every key has BOTH en and es non-empty', () => {
		for (const key of Object.keys(STRINGS) as (keyof typeof STRINGS)[]) {
			for (const lang of LANGS) {
				expect(typeof STRINGS[key][lang], `${key}.${lang}`).toBe('string');
				expect(STRINGS[key][lang].length, `${key}.${lang}`).toBeGreaterThan(0);
			}
		}
		expect(t('title', 'es')).not.toBe(t('title', 'en'));
	});
	test('every data-i18n key in index.html exists in dictionaries', () => {
		const htmlText = readPreviewViewSource();
		const keys = [...htmlText.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]!);
		expect(keys.length).toBeGreaterThan(15);
		for (const k of keys) expect(k in STRINGS, `missing key ${k}`).toBe(true);
	});
	test('CSS: brand PRIMARY theme preserves all 5 canonical tokens + uses softened derivatives (policy §4)', () => {
		const cssText = readPreviewStyleSource();
		expect(cssText).toContain("[data-theme='brand']");
		expect(cssText).toContain("[data-theme='light']");
		expect(cssText).toContain("[data-theme='dark']");
		const brandStart = cssText.indexOf("[data-theme='brand']");
		const rootBlock = cssText.slice(0, brandStart);
		const brandBlock = cssText.slice(brandStart, cssText.indexOf("[data-theme='light']"));
		for (const hex of ['#0A1E5E', '#3FE0D0', '#F7F0E3', '#2E6FD8', '#E63946']) {
			expect(rootBlock.toUpperCase(), `canonical brand token missing ${hex}`).toContain(hex);
		}
		expect(rootBlock.toUpperCase()).toContain('--THEME-SWATCH-BRAND: #7FD6CC');
		expect(rootBlock.toUpperCase()).toContain('--THEME-SWATCH-LIGHT: #2E6FD8');
		expect(rootBlock.toUpperCase()).toContain('--THEME-SWATCH-DARK: #3FE0D0');
		expect(brandBlock.toUpperCase()).toContain('--ACCENT: VAR(--THEME-SWATCH-BRAND)');
		expect(brandBlock.toUpperCase()).toContain('--ACCENT-2: #7898C8');
		expect(brandBlock.toUpperCase()).not.toContain('--ACCENT: #3FE0D0');
		expect(brandBlock.toUpperCase()).not.toContain('--DANGER: #E63946');
		// Token-based: themes define custom properties consumed elsewhere.
		expect(brandBlock).toContain('--surface:');
		expect(brandBlock).toContain('--accent:');
		expect(cssText).toContain('var(--accent)');
	});
        test('CSS: every theme text token clears WCAG AA (4.5:1) on its surfaces', () => {
                // The muted ink used to sit at 4.41:1 on the light surface and
                // 3.78:1 on the PDF viewer background — below AA. This gate
                // keeps every theme's ink and muted legible on every surface
                // they can land on, so a future palette tweak cannot
                // silently regress legibility.
                const cssText = readPreviewStyleSource();
                const lum = (hex: string): number => {
                        const v = hex.replace('#', '');
                        const ch = [0, 2, 4]
                                .map((i) => parseInt(v.slice(i, i + 2), 16) / 255)
                                .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
                        return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
                };
                const ratio = (a: string, b: string): number => {
                        const l1 = lum(a);
                        const l2 = lum(b);
                        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
                };
                const blockOf = (theme: string): string => {
                        const start = cssText.indexOf(`[data-theme='${theme}']`);
                        expect(start, `theme ${theme}`).toBeGreaterThan(-1);
                        const rest = cssText.slice(start + 1);
                        const end = rest.indexOf('\n}');
                        return cssText.slice(start, start + 1 + end);
                };
                const token = (block: string, name: string): string => {
                        const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block);
                        expect(m, `${name} not declared`).not.toBeNull();
                        return m![1]!;
                };
                for (const theme of PREVIEW_LINK_THEMES) {
                        const block = blockOf(theme);
                        const muted = token(block, 'muted');
                        const ink = token(block, 'ink');
                        for (const surfaceName of ['surface', 'panel', 'panel-soft', 'surface-deep']) {
                                const surface = token(block, surfaceName);
                                expect(ratio(muted, surface), `${theme} muted ${muted} on ${surfaceName} ${surface}`)
                                        .toBeGreaterThanOrEqual(4.5);
                                expect(ratio(ink, surface), `${theme} ink ${ink} on ${surfaceName} ${surface}`)
                                        .toBeGreaterThanOrEqual(4.5);
                        }
                }
        });
		test('CSS: the primary button clears WCAG AA on BOTH gradient stops', () => {
				// A gradient between two unrelated mid-tones can NEVER carry a
				// 4.5:1 ink: the light end rejects dark ink and the dark end
				// rejects white. The button gradient must therefore stay inside
				// the accent family (accent -> a darker accent), and the ink
				// must be the theme's own --accent-ink token. This gate proves
				// both, per theme, at both stops.
				const cssText = readPreviewStyleSource();
				const lum = (hex: string): number => {
						const v = hex.replace('#', '');
						const ch = [0, 2, 4]
								.map((i) => parseInt(v.slice(i, i + 2), 16) / 255)
								.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
						return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
				};
				const ratio = (a: string, b: string): number => {
						const l1 = lum(a);
						const l2 = lum(b);
						return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
				};
				const blockOf = (theme: string): string => {
						const start = cssText.indexOf(`[data-theme='${theme}']`);
						expect(start, `theme ${theme}`).toBeGreaterThan(-1);
						const rest = cssText.slice(start + 1);
						return cssText.slice(start, start + 1 + rest.indexOf('\n}'));
				};
				const token = (block: string, name: string): string => {
						const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6}|var\\(--[\\w-]+\\))`).exec(block);
						expect(m, `${name} not declared`).not.toBeNull();
						const value = m![1]!;
						if (!value.startsWith('var(')) return value;
						const referenced = value.slice(4, -1);
						const rootToken = new RegExp(`${referenced}:\\s*(#[0-9a-fA-F]{6})`).exec(cssText);
						expect(rootToken, `${referenced} is not declared`).not.toBeNull();
						return rootToken![1]!;
				};
				const btn = /@mixin action-control\s*\{([^}]*)\}/.exec(cssText);
				expect(btn, 'shared action mixin missing').not.toBeNull();
				const btnCss = btn![1]!;
				expect(btnCss, 'the button must use the --accent-ink token').toContain('color: var(--accent-ink)');
				expect(btnCss, 'the button gradient must stay in the accent family')
						.toMatch(/linear-gradient\(\s*135deg,\s*var\(--accent\)/);
				// Parse the accent-family mix: color-mix(in srgb, var(--accent) N%, #000).
				const mix = /color-mix\(in srgb,\s*var\(--accent\)\s*(\d+)%,\s*#000\)/.exec(btnCss);
				expect(mix, 'the accent mix percentage must be explicit').not.toBeNull();
				const pct = Number(mix![1]) / 100;
				const darken = (hex: string): string => {
						const v = hex.replace('#', '');
						const ch = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
						const out = ch.map((c) => Math.round(c * pct));
						return `#${out.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
				};
				for (const theme of PREVIEW_LINK_THEMES) {
						const block = blockOf(theme);
						const accent = token(block, 'accent');
						const ink = token(block, 'accent-ink');
						const stops = [accent, darken(accent)];
						for (const stop of stops) {
								expect(ratio(ink, stop), `${theme} ink ${ink} on stop ${stop}`)
										.toBeGreaterThanOrEqual(4.5);
						}
				}
		});
	test('CSS: transitions on interactive elements + reduced-motion respected', () => {
		const cssText = readPreviewStyleSource();
		expect(cssText).toContain('@include primitives.action-control');
		expect(cssText).toMatch(/@mixin action-control\s*\{[^}]*transition:/s);
		expect(cssText).toContain('button:hover');
		expect(cssText).toContain('button:active');
		expect(cssText).toContain(':focus-visible');
		expect(cssText).toContain('prefers-reduced-motion');
		expect(cssText).toContain('--speed');
	});
	test('index.html wires lang/theme (3 themes), examples, format buttons, highlight overlays', () => {
		const htmlText = readPreviewViewSource();
		expect(htmlText).toContain('id="lang"');
		expect(htmlText).toContain('id="theme"');
		expect(htmlText).toContain('PREVIEW_LINK_LOCALES.map');
		expect(htmlText).toContain('PREVIEW_LINK_THEMES.map');
		expect(htmlText).toContain('id="examples"');
		expect(htmlText).toContain('id="formatHtml"');
		expect(htmlText).toContain('id="formatCss"');
		expect(htmlText).toContain('id="htmlHl"');
		expect(htmlText).toContain('id="cssHl"');
		expect(htmlText).toContain('id="saveExample"');
		expect(htmlText).toContain('data-theme="brand"'); // primary default
		expect(htmlText).toContain('/favicon.svg'); // canonical asset referenced
	});
	test('visual shell uses the branded S7 workspace and reusable local SVG controls', () => {
		const htmlText = readPreviewViewSource();
		const appText = readFileSync(join(import.meta.dir, '../src/application/studio-controller.service.ts'), 'utf8');
		const cssText = readPreviewStyleSource();
		const shellText = readFileSync(join(import.meta.dir, '../public/index.html'), 'utf8');
		expect(htmlText).toContain('class="app-shell"');
		expect(htmlText).toContain('brand-wordmark');
		expect(htmlText).toContain('viewer-workspace');
		expect(htmlText).toContain('data-ui-icon="code"');
		expect(htmlText).toContain('data-ui-icon="eye"');
		expect(htmlText).not.toContain('class="panel-index"');
		expect(htmlText).not.toContain('id="health"');
		expect(htmlText).not.toContain('id="codeStateGroup"');
		expect(htmlText).not.toMatch(/>0[12]<\/span>/);
		expect((htmlText.match(/data-foldout-toggle/g) ?? []).length).toBe(0);
		expect(htmlText).toContain('className="foldout data-foldout data-projections-panel data-workspace is-open"');
		for (const id of ['editorTabHtml', 'editorTabStyles', 'editorTabData', 'editorTabOptions', 'editorHtmlPanel', 'editorStylesPanel', 'editorDataPanel', 'editorOptionsPanel']) {
			expect(htmlText).toContain(`id="${id}"`);
		}
		for (const removed of ['editorTabExport', 'editorExportPanel']) expect(htmlText).not.toContain(`id="${removed}"`);
		expect(htmlText).not.toContain('id="codeFoldoutContent"');
		expect(htmlText).not.toContain('id="cssFoldoutContent"');
		expect(htmlText).toContain("localStorage.setItem('yampdf-editor-tab'");
		expect(htmlText).toContain("localStorage.getItem('yampdf-editor-tab')");
		for (const panel of ['editorHtmlPanel', 'editorStylesPanel', 'editorDataPanel', 'editorOptionsPanel']) {
			expect(htmlText).toContain(`aria-controls="${panel}"`);
		}
		for (const removed of ['exportSave', 'exportOpen', 'exportDownload', 'saveDialog', 'sdkModeTabs', 'sdkExampleTitle', 'sdkExample']) {
			expect(htmlText).not.toContain(`id="${removed}"`);
		}
		expect(shellText).not.toContain('id="examples"');
		const templateStart = htmlText.indexOf('id="examples"');
		const optionsPanelStart = htmlText.indexOf('id="editorOptionsPanel"');
		const renderStart = htmlText.indexOf('id="render"');
		expect(templateStart).toBeGreaterThan(-1);
		expect(templateStart).toBeLessThan(optionsPanelStart);
		expect(templateStart).toBeLessThan(renderStart);
		expect(htmlText).toContain('id="templateDirtyBadge"');
		expect(appText).toContain('footerStatusMount');
		expect(appText).toContain("sessionStatus?.append(footerStatusMount)");
		expect(appText).toContain('viewerProgressMount');
		expect(cssText).toContain('.editor-tabs');
		expect(cssText).toContain('.footer-status-mount');
		expect(cssText).toContain('.viewer-progress-mount');
		expect(cssText).toContain('@media (min-width: 961px) and (max-height: 559px)');
		expect(cssText).not.toContain('.header-identity .code-state-group');
		expect(htmlText).toMatch(/class(?:Name)?="[^"]*template-library-workspace[^"]*"/);
		expect(htmlText).toContain('id="templateQuickList"');
		expect(htmlText).toMatch(/id="renderLabel" class(?:Name)?="sr-only"/);
		expect(htmlText).toContain('id="styleType"');
		expect(htmlText).toContain('value="scss"');
		expect(htmlText).toContain('value="less"');
		expect(htmlText).toContain('value="sass"');
		const editorStart = shellText.indexOf('class="panel editor-panel"');
		const resultStart = shellText.indexOf('class="panel result-panel"');
		expect(shellText.slice(editorStart, resultStart)).not.toContain('id="save"');
		expect(shellText.slice(resultStart)).not.toContain('id="save"');
		for (const id of ['exampleDialog', 'templateQuickList', 'templateHtmlPreview', 'templateStylePreview', 'templateDataPreview', 'templateProjectionPreview', 'templateRuntimeLabel', 'exportTemplates', 'importTemplates', 'importTemplatesFile']) {
			expect(htmlText).toContain(`id="${id}"`);
		}
		expect(htmlText).toMatch(/select id="examples"[^>]*data-i18n-aria-label="templateSelectorLabel"[^>]*aria-label="Starting template"/);
		expect(htmlText).not.toMatch(/select id="examples"[^>]*hidden/);
		expect(htmlText).toContain('data-i18n="manageTemplates"');
		expect(htmlText).toContain('className="field data-runtime-field data-workspace__runtime"');
		expect(htmlText).toContain('id="sdkLang"');
		expect(htmlText).toMatch(/<label class(?:Name)?="file-button">\s*<span data-i18n="importImages">[\s\S]*?<\/span>\s*<input[^>]*id="mediaFile"[^>]*\s*\/?\s*>/);
		expect(htmlText).not.toMatch(/label class(?:Name)?="file-button" data-i18n=/);
		expect(htmlText).toMatch(/class(?:Name)?="[^"]*result-body[^"]*"/);
		expect(htmlText).toMatch(/class(?:Name)?="[^"]*measure-rail[^"]*"/);
		for (const id of ['zoomOut', 'zoomIn', 'fitWidth', 'fitPageHeight', 'fitAllPages', 'resetView', 'fullscreen', 'openPdf', 'downloadPdf']) {
			expect(htmlText, `${id} lost its local icon slot`).toMatch(new RegExp(`id="${id}"[^>]*>[\\s\\S]*?data-ui-icon=`));
		}
		expect(htmlText).toContain('data-ui-icon="zoom-out"');
		expect(htmlText).toContain('data-ui-icon="external-link"');
		expect(htmlText).toContain('data-i18n-aria-label="viewerToolsLabel"');
		const brandMark = /&__mark\s*\{([^}]*)\}/.exec(cssText);
		expect(brandMark, 'brand mark rule missing').not.toBeNull();
		expect(brandMark![1]).not.toContain('border:');
		expect(brandMark![1]).not.toContain('background:');
		expect(brandMark![1]).not.toContain('box-shadow:');
	});
	test('local icon vocabulary renders profile marks with the official Docker 2026 symbol', () => {
		for (const name of ['zoom-in', 'zoom-out', 'fit-width', 'fit-page-height', 'fit-all-pages', 'reset-view', 'refresh', 'template-save', 'upload', 'fullscreen', 'external-link', 'download'] as const) {
			const svg = uiIcon(name);
			expect(svg).toContain('<svg');
			expect(svg).toContain('aria-hidden="true"');
		}
		const docker = profileIcon('docker');
		expect(docker).toContain('viewBox="0 0 1252 757.78"');
		expect(docker).toContain('fill="currentColor"');
		expect(docker).toContain('M1077.76,0c-75.81');
		expect(docker).not.toContain('M13.983 11.078');
		expect(docker).not.toContain('#2496ed');
		expect(docker).not.toContain('#6172FF');
		expect(docker).not.toContain('undefined');
		const footer = footerHtml('es');
		expect((footer.match(/<svg/g) ?? []).length).toBe(PROFILE_LINKS.length - 1);
		expect(footer).toContain('profile-icon--cartago');
		expect(footer).not.toContain('f-link--docker');
		expect(footer).toContain('Vista previa local · descarga directa');
		expect(footer).toContain('id="health"');
		expect(footer).toContain('f-session-status');
		expect(footer).toContain('Perfiles del autor');
		const portfolio = profileIcon('portfolio');
		expect(portfolio).toContain('profile-icon--cartago');
		expect(portfolio).toContain('aria-hidden="true"');
		expect(portfolio).not.toContain('<svg');
	});
	test('CSS exposes reusable responsive and theme-transition primitives without text tracking drift', () => {
		const cssText = readPreviewStyleSource();
		expect(cssText).toContain("data-theme-transition='1'");
		expect(cssText).toContain('@media (max-width: 640px)');
		expect(cssText).toContain('.viewer-workspace');
		expect(cssText).toContain('.app-footer');
		expect(cssText).toContain('.f-session-status');
		expect(cssText).toMatch(/\.template-code-summary\s*\{[\s\S]*?&__head\s*\{[^}]*>\s*span,\s*>\s*strong\s*\{[^}]*letter-spacing:\s*0;/);
		expect(cssText).not.toContain('.template-code-summary span, .template-code-summary strong');
		expect(cssText).not.toContain('.f-link--docker');
		expect(cssText).toMatch(/\.f-link .profile-icon\s*\{[^}]*width:\s*19px;[^}]*height:\s*19px;/s);
		expect(cssText).toMatch(/&__controls[\s\S]*&--compact\s*\{\s*grid-template-columns:\s*repeat\(2, 132px\);/);
		expect(cssText).toMatch(/\.workspace\s*\{[^}]*align-items:\s*stretch;/s);
		expect(cssText).toMatch(/&__logo\s*\{[^}]*width:\s*52px;[^}]*height:\s*52px;/s);
		expect(cssText).toMatch(/\.foldout-content\s*\{[^}]*grid-template-rows:\s*0fr;[^}]*transition:/s);
		expect(cssText).toMatch(/\.foldout\.is-open \.foldout-content\s*\{[^}]*grid-template-rows:\s*1fr;/s);
		expect(cssText).toMatch(/\.result-viewer\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\) var\(--measurement-rail-column\);/s);
		expect(cssText).toMatch(/&__measurements\s*\{[^}]*position:\s*relative;[^}]*grid-column:\s*2;[^}]*width:\s*100%;/s);
		expect(cssText).toMatch(/\.editor-panel-body\s*\{[^}]*overflow-y:\s*auto;/s);
		expect(cssText).not.toContain('radial-gradient');
		const nonZeroTracking = [...cssText.matchAll(/letter-spacing:\s*([^;]+);/g)]
			.map((match) => match[1]!.trim())
			.filter((value) => value !== '0');
		expect(nonZeroTracking).toEqual([]);
	});
	test('i18n covers visual shell and footer strings (format/examples/serverDown)', () => {
		for (const k of ['formatBtn', 'examplesLabel', 'serverDown', 'themeBrand', 'formatError', 'exampleSaved', 'brandMode', 'viewerToolsLabel', 'footerLocalNote', 'allRights', 'authorProfiles', 'emptyHtml', 'viewerError', 'editorTabsLabel', 'editorTabStyles', 'editorTabData', 'editorTabOptions'] as const) {
			expect(STRINGS[k].en.length).toBeGreaterThan(0);
			expect(STRINGS[k].es.length).toBeGreaterThan(0);
			expect(STRINGS[k].en).not.toBe(STRINGS[k].es);
		}
		expect(STRINGS.editorTabHtml.en).toBe('HTML');
		expect(STRINGS.editorTabHtml.es).toBe('HTML');
		expect(STRINGS.serverDown.en).toContain('bun run preview');
		expect(STRINGS.serverDown.es).toContain('bun run preview');
	});
	test('draft edits retain and honestly label the last final measurements', () => {
		const appText = readFileSync(join(import.meta.dir, '../src/application/studio-controller.service.ts'), 'utf8');
		const commandText = readFileSync(join(import.meta.dir, '../src/application/preview-command.service.ts'), 'utf8');
		const htmlText = readPreviewViewSource();
		const dirty = appText.slice(appText.indexOf('function markPreviewDirty'), appText.indexOf('async function renderLivePreview'));
		expect(dirty).toContain('previewCommand.cancelPending()');
		expect(dirty).toContain('previewCommand.isFinalReady');
		expect(dirty).not.toContain('saveBtn');
		expect(dirty).toContain('renderMeasures()');
		expect(dirty).not.toContain('lastMeasures = null');
		expect(dirty).not.toContain("measures.innerHTML = ''");
		expect(appText).toContain("measurementsCurrent ? 'measurementsFinal' : 'measurementsPreviousFinal'");
		expect(commandText).toContain('publishMeasurements(committed.info, imageEvidence)');
		expect(htmlText).toContain('id="measurementState"');
		expect(STRINGS.measurementsPreviousFinal.en).toContain('Previous final');
	});
	test('app validates empty HTML before fetch and separates transport from viewer failures', () => {
		const appText = readFileSync(join(import.meta.dir, '../src/application/studio-controller.service.ts'), 'utf8');
		const commandText = readFileSync(join(import.meta.dir, '../src/application/preview-command.service.ts'), 'utf8');
		const viewerText = readFileSync(join(import.meta.dir, '../src/client/components/pdf-viewer.controller.ts'), 'utf8');
		const templateText = readFileSync(join(import.meta.dir, '../src/features/templates/template-feature.service.ts'), 'utf8');
		expect(appText).toContain('friendlyError');
		expect(appText).toContain("e instanceof TypeError && /fetch|network|connection|load failed/i.test(message)");
		expect(appText).toContain("t('viewerError', lang)");
		expect(commandText).toContain("if (mode !== 'data' && !state.html.trim())");
		expect(appText).toContain("fetch('/api/preview'");
		const renderHandler = commandText.slice(commandText.indexOf('async renderFinalDocument'), commandText.indexOf('async bootstrapFinalSession'));
		const validation = renderHandler.indexOf('const job = serverFinal ? null : await this.buildRepeatJob()');
		const startRender = renderHandler.indexOf('this.setFinalController(controller)');
		expect(validation).toBeGreaterThanOrEqual(0);
		expect(validation).toBeLessThan(startRender);
		const prepare = renderHandler.indexOf('const stagedViewer = await this.prepareFinalViewer({');
		const commit = renderHandler.indexOf('commitStagedPdf(stagedToken');
		const publish = renderHandler.indexOf('pdfViewer.publish({');
		const showFinal = renderHandler.indexOf('this.finalReady = true', publish);
		const enableExports = renderHandler.indexOf('pdfViewer.setFinalPdf(committedPdf)', showFinal);
		expect(prepare).toBeGreaterThanOrEqual(0);
		expect(prepare).toBeLessThan(commit);
		expect(commit).toBeLessThan(publish);
		expect(publish).toBeLessThan(showFinal);
		expect(showFinal).toBeLessThan(enableExports);
		expect(commandText).toContain('pdfViewer.setEnabled(true, this.finalReady)');
		expect(commandText).not.toContain('if (!lastPdf || !finalPdfReady)');
		expect(commandText).not.toContain("zoom = 1;\n\t\tfitMode = 'width';\n\t\tawait renderViewer();");
		expect(appText).toContain("setCodeState('previewWaiting', 'idle')");
		expect(viewerText).toContain("this.applyFitMode('page-height')");
		expect(viewerText).toContain("this.applyFitMode('document-height')");
		expect(viewerText).toContain("this.applyFitMode('width')");
		expect(templateText).toContain('this.htmlPreview.innerHTML = highlightHtml(snapshot.html)');
		expect(templateText).toContain('this.stylePreview.innerHTML = highlightCss(snapshot.css)');
		expect(templateText).not.toContain('this.htmlPreview.textContent = this.html.value');
		expect(templateText).not.toContain('this.stylePreview.textContent = this.css.value');
	});
	test('template and data managers keep Actual independent and apply imports explicitly', () => {
		const templateText = readFileSync(join(import.meta.dir, '../src/features/templates/template-feature.service.ts'), 'utf8');
		const dataText = readFileSync(join(import.meta.dir, '../src/features/data/data-feature.service.ts'), 'utf8');
		expect(templateText).toContain('applyRepeatPreset(suggested, false)');
		expect(templateText).not.toContain('applyRepeatPreset(suggested, true)');
		expect(templateText).toContain('templateManagerEntries(this.actualSnapshot, allExamples(this.dependencies.storage))');
		expect(dataText).toContain('dataPresetManagerEntries(actualData, loadUserDataPresets(this.dependencies.storage), this.examplesSelect.value || null, this.dependencies.selectedOperation())');
		expect(templateText).toContain('this.applyTemplateToActual(actual)');
		expect(templateText).toContain('this.dialog.close()');
		expect(dataText).toContain('this.dialog.close()');
		expect(dataText).toContain('this.repeatData.value = JSON.stringify(actual.data');
		expect(dataText).toContain('this.repeatProjection.value = actual.callback');
		expect(dataText).toContain('this.repeatData.value = this.editorData.value');
		expect(dataText).toContain('this.repeatProjection.value = this.editorProjection.value');
		const dataSave = dataText.slice(dataText.indexOf('private savePreset'), dataText.indexOf('private exportPresets'));
		expect(dataSave).not.toContain('this.repeatData.value');
		expect(dataSave).not.toContain('this.repeatProjection.value');
	});
	test('SDK source sets remain truthful without mounting an integrations UI', () => {
		const appText = readFileSync(join(import.meta.dir, '../src/application/studio-controller.service.ts'), 'utf8');
		const sourceFiles = readFileSync(join(import.meta.dir, '../src/client/sdk-files.ui.ts'), 'utf8');
		expect(buildSdkSourceSet).toBe(sharedSdkSourceSet);
		expect(sourceFiles).toContain('sdkSourceSet');
		expect(appText).not.toContain('renderSdkFileTabs');
		expect(appText).not.toContain('sdkMode');
		expect(appText).not.toContain('sdkExampleEl');
	});
	test('SDK examples expose real import/use code in every selectable language', () => {
		const source = { contractVersion: 0, html: '<main>Hi</main>', styles: [{ type: 'css', content: '@page{size:A4}' }], size: 'A4' } as const;
		const jobs: NeutralJob[] = [
			{ ...source, operation: 'render' },
			{ ...source, operation: 'repeat', repeat: { count: 3 } },
			{ contractVersion: 0, operation: 'renderBatch', documents: [{ ...source, operation: 'render' }] },
		];
		for (const lang of SDK_LANGUAGES) {
			for (const job of jobs) {
				const sample = sdkExample(lang, job);
				expect(sample.length).toBeGreaterThan(80);
				if (lang === 'ts' || lang === 'js') expect(sample).toContain("from 'yampdf'");
				if (lang === 'web-ts' || lang === 'web-js') expect(sample).toContain("fetch('/api/render'");
				if (lang === 'php') {
					expect(sample).toContain('\\YamPdf\\renderJob($job)');
					expect(sample).toContain('\\YamPdf\\save($pdf,');
				}
				if (lang === 'python') expect(sample).toContain('from yampdf import');
				if (lang === 'c') expect(sample).toContain('#include "yampdf.h"');
			}
		}
	});
	test('PDF fit scales support width, one-page height, and the complete document height', () => {
		const pages = [
			{ width: 600, height: 800 },
			{ width: 420, height: 595 },
			{ width: 300, height: 900 },
		];
		const width = calculatePdfPageScales(pages, { maxWidthPx: 500, maxHeightPx: 600, fitMode: 'width' });
		const pageHeight = calculatePdfPageScales(pages, { maxWidthPx: 500, maxHeightPx: 600, fitMode: 'page-height', pageLabelHeightPx: 18 });
		const documentHeight = calculatePdfPageScales(pages, { maxWidthPx: 500, maxHeightPx: 600, fitMode: 'document-height', pageLabelHeightPx: 18, pageGapPx: 16 });
		expect(width.every((scale) => scale > 0)).toBe(true);
		for (let i = 0; i < pages.length; i++) {
			expect(pageHeight[i]! * pages[i]!.height + 18).toBeLessThanOrEqual(600.01);
			expect(documentHeight[i]! * pages[i]!.width).toBeLessThanOrEqual(500.01);
		}
		const totalHeight = documentHeight.reduce((total, scale, index) => total + scale * pages[index]!.height + 18, 0) + 2 * 16;
		expect(totalHeight).toBeLessThanOrEqual(600.01);
		expect(new Set(documentHeight).size).toBe(1);
	});
	test('PDF viewer caches one PDF.js task per content identity and cleans it up explicitly', () => {
		const viewerText = readFileSync(join(import.meta.dir, '../src/client/pdfview.ui.ts'), 'utf8');
		expect(viewerText).toContain('pdfDocumentCacheKey(bytes, revision, publicationId, knownPdfSha256, signal)');
		expect(viewerText).toContain('assertNotAborted(signal)');
		expect(viewerText).toContain('cachedDocument?.cacheKey === cacheKey || cachedDocument?.contentSha256 === contentSha256');
		expect(viewerText).toContain('new BoundedLruPageCache<Promise<PDFPageProxy>>()');
		expect(viewerText).toContain('boundPdfRasterScales(bounds, scalesForBounds(bounds), rasterBudget.perPagePixels, rasterBudget.totalPixels)');
		expect(viewerText).toMatch(/'fetchRange' in bytes\s*\? createRangedTask\(bytes, signal\)/);
		expect(viewerText).toContain("import('pdfjs-dist/build/pdf.mjs')");
		expect(viewerText).not.toContain("import * as pdfjs from 'pdfjs-dist/build/pdf.mjs'");
		expect(viewerText).toContain('previous.loadingTask.destroy()');
		expect(viewerText).toContain('export async function destroyPdfRenderCache()');
		expect(viewerText).toContain('page.render({ canvas, viewport, intent:');
		expect(viewerText).not.toContain('doc.destroy()');
	});
	test('session bootstrap and stale viewer replacements are revision-gated', () => {
		const appText = readFileSync(join(import.meta.dir, '../src/application/studio-controller.service.ts'), 'utf8');
		const commandText = readFileSync(join(import.meta.dir, '../src/application/preview-command.service.ts'), 'utf8');
		const viewerText = readFileSync(join(import.meta.dir, '../src/client/components/pdf-viewer.controller.ts'), 'utf8');
		const bootstrapInit = appText.slice(appText.indexOf('/* ---------- init ---------- */'));
		expect(commandText).toContain("const request = { cache: 'no-store' as const");
		expect(commandText).toContain("fetch('/api/session', request)");
		expect(commandText).toContain("fetch('/api/pdf', request)");
		expect(viewerText).toContain('const publicationId = candidate?.publicationId ?? this.publicationId');
		expect(commandText).toContain('`stage:${stagedToken}`');
		expect(commandText).toContain('confirmed.generation.publicationId !== generation.publicationId');
		expect(commandText).toContain('session.revision < this.displayedRevision');
		expect(bootstrapInit.indexOf('await previewCommand.bootstrapFinalSession()')).toBeLessThan(bootstrapInit.indexOf('void health();'));
		expect(viewerText).toContain('documentRevision !== this.documentRevision');
		expect(viewerText).toContain('renderRevision !== this.renderRevision');
		expect(viewerText.indexOf('renderRevision !== this.renderRevision')).toBeLessThan(viewerText.indexOf('this.pages.replaceChildren'));
		expect(viewerText).toContain('VIEWER_CRISP_DELAY_MS = 140');
		expect(viewerText).toContain('this.layout.restoreAnchor(anchor)');
		expect(viewerText).toContain('this.render(geometryAnchor)');
		expect(viewerText).not.toContain('zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));\n\t}\n\tvoid this.render()');
	});
});
