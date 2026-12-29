import resumeTemplate from '../../templates/resume.template.json';

export const BROWSER_PREVIEW_SOURCE_LIMIT = 16_000;
export const BROWSER_PREVIEW_CSP = [
	"default-src 'none'",
	"script-src 'none'",
	"connect-src 'none'",
	"img-src data:",
	"style-src 'unsafe-inline'",
	"font-src data:",
	"media-src 'none'",
	"object-src 'none'",
	"frame-src 'none'",
	"worker-src 'none'",
	"form-action 'none'",
	"base-uri 'none'",
	"navigate-to 'none'",
].join('; ');

const resume = resumeTemplate.templates.find(({ id }) => id === 'resume');
if (!resume) throw new Error('Preview browser sample is missing the built-in resume template');
export const BROWSER_PREVIEW_TEMPLATE = resume;

export function browserPreviewShellDocument(): string {
	return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${BROWSER_PREVIEW_CSP}"><style id="browser-preview-canvas">html{background:#e8ebf1}body{box-sizing:border-box;width:210mm;min-height:297mm;margin:16px auto;padding:18mm;background:#fff;color:#17213a;box-shadow:0 6px 24px #0a1e5e22}@media print{html{background:#fff}body{width:auto;min-height:0;margin:0;padding:0;box-shadow:none}}</style><style id="browser-preview-user-style"></style></head><body></body></html>`;
}
