import label from '../../templates/label.template.json';
import invoice from '../../templates/invoice.template.json';
import catalog from '../../templates/catalog.template.json';
import badge from '../../templates/badge.template.json';
import unicode from '../../templates/unicode.template.json';
import report from '../../templates/report.template.json';
import labels from '../../templates/labels.template.json';
import mixed from '../../templates/mixed.template.json';
import magazine from '../../templates/magazine.template.json';
import lookbook from '../../templates/lookbook.template.json';
import proposal from '../../templates/proposal.template.json';
import menu from '../../templates/menu.template.json';
import certificate from '../../templates/certificate.template.json';
import eventTicket from '../../templates/event-ticket.template.json';
import shippingLabel from '../../templates/shipping-label.template.json';
import caseStudy from '../../templates/case-study.template.json';
import portfolio from '../../templates/portfolio.template.json';
import recipe from '../../templates/recipe.template.json';
import type { TemplateRecord } from './template-manager.ui.ts';

interface TemplateArchive {
	format: string;
	version: number;
	templates: TemplateRecord[];
}

function builtinTemplate(source: unknown): TemplateRecord {
	const archive = source as TemplateArchive;
	if (archive.format !== 'yampdf-templates' || archive.version !== 3 || archive.templates.length !== 1) {
		throw new Error('Invalid built-in YamPdf template archive');
	}
	const record = archive.templates[0]!;
	if (!record.id || !record.name?.en || !record.name?.es || typeof record.html !== 'string' || typeof record.css !== 'string') {
		throw new Error('Built-in YamPdf template is incomplete');
	}
	return { ...record, builtin: true };
}

export const BUILTIN_TEMPLATE_EXAMPLES: TemplateRecord[] = [
	label,
	invoice,
	catalog,
	badge,
	unicode,
	report,
	labels,
	mixed,
	magazine,
	lookbook,
	proposal,
	menu,
	certificate,
	eventTicket,
	shippingLabel,
	caseStudy,
	portfolio,
	recipe,
].map(builtinTemplate);
