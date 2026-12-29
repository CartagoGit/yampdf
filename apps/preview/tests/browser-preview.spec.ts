import { describe, expect, test } from 'bun:test';
import {
	BROWSER_PREVIEW_CSP,
	BROWSER_PREVIEW_SOURCE_LIMIT,
	BROWSER_PREVIEW_TEMPLATE,
	browserPreviewShellDocument,
} from '../src/browser/browser-preview.model.ts';

describe('Preview browser edition boundary', () => {
	test('reuses the built-in localized Preview resume template', () => {
		expect(BROWSER_PREVIEW_TEMPLATE.id).toBe('resume');
		expect(BROWSER_PREVIEW_TEMPLATE.name).toMatchObject({
			en: 'One-column resume', es: 'Currículum de una columna', fr: 'CV sur une colonne', pt: 'Currículo de uma coluna',
		});
		expect(BROWSER_PREVIEW_TEMPLATE.html).toContain('<main data-yampdf-resume="true">');
		expect(BROWSER_PREVIEW_TEMPLATE.css).toContain('@page { size: A4; margin: 18mm; }');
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
