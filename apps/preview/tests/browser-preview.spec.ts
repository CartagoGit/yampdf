import { describe, expect, test } from 'bun:test';
import {
	BROWSER_PREVIEW_CSP,
	BROWSER_PREVIEW_SOURCE_LIMIT,
	browserPageSize,
	browserPreviewShellDocument,
} from '../src/browser/browser-preview.model.ts';

import { BUILTIN_TEMPLATE_EXAMPLES } from '../src/client/template-gallery.registry.ts';

describe('Preview browser edition boundary', () => {
	test('reuses the built-in localized Preview resume template', () => {
		const resume = BUILTIN_TEMPLATE_EXAMPLES.find(template => template.id === 'resume')!;
		expect(resume.id).toBe('resume');
		expect(resume.name).toMatchObject({
			en: 'One-column resume', es: 'Currículum de una columna', fr: 'CV sur une colonne', pt: 'Currículo de uma coluna',
		});
		expect(resume.html).toContain('<main data-yampdf-resume="true">');
		expect(resume.css).toContain('@page { size: A4; margin: 18mm; }');
	});

	test('preserves print colors when background graphics are disabled and the renderer appends nodes', () => {
		const shell = browserPreviewShellDocument();
		expect(shell).toMatch(/@media print\{html\{[^}]*print-color-adjust:exact/u);
		const deck = BUILTIN_TEMPLATE_EXAMPLES.find(template => template.id === 'presentation')!;
		expect(deck.css).toContain('section:last-of-type');
		expect(deck.css).not.toContain('section:last-child');
	});

	test('reads the CLI paper size and custom units from the selected template', () => {
		expect(browserPageSize('A5', '')).toEqual([148, 210]);
		expect(browserPageSize('css', '@page { size: a4 landscape; }')).toEqual([297, 210]);
		expect(browserPageSize('css', '@page { size: landscape Letter; }')).toEqual([279.4, 215.9]);
		expect(browserPageSize('100x50', '@page { size: A4; }')).toEqual([100, 50]);
		expect(browserPageSize('css', '@page { size: 100mm 150mm; }')).toEqual([100, 150]);
		expect(browserPageSize(['2in', '7cm'], '')).toEqual([50.8, 70]);
		expect(browserPageSize(['72pt', '10mm'], '')).toEqual([25.4, 10]);
	});

	test('creates an empty isolated frame shell with a deny-by-default CSP', () => {
		const shell = browserPreviewShellDocument();
		expect(shell).toContain(`content="${BROWSER_PREVIEW_CSP}"`);
		for (const directive of ["default-src 'none'", "script-src 'none'", "connect-src 'none'", "img-src data:", "frame-src 'none'", "form-action 'none'", "base-uri 'none'", "navigate-to 'none'"]) {
			expect(BROWSER_PREVIEW_CSP).toContain(directive);
		}
		expect(shell).not.toContain('localhost');
		expect(BROWSER_PREVIEW_SOURCE_LIMIT).toBe(16_000);
	});
});
