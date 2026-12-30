import type { Lang } from '../client/i18n.ui.ts';
import type { TemplateRecord } from '../client/template-manager.ui.ts';

type ResumeField = 'experienceHeading' | 'role' | 'achievement' | 'contribution'
	| 'educationHeading' | 'education' | 'skillsHeading' | 'skills';

const RESUME_COPY = {
	es: {
		experienceHeading: 'Experiencia',
		role: 'Coordinadora de operaciones',
		achievement: 'Coordinó 120 solicitudes de servicio semanales en tres oficinas de barrio. Introdujo un calendario de turnos compartido que redujo las visitas incumplidas de 14 a 3 al mes.',
		contribution: 'Formó a 18 compañeros en el uso de una lista bilingüe para el relevo de turnos. Redujo de diez a seis días el tiempo de incorporación de un nuevo coordinador.',
		educationHeading: 'Formación',
		education: 'Diploma en Administración de Empresas · Centro de Formación Vela · 2021',
		skillsHeading: 'Competencias',
		skills: 'Planificación de servicios, tablas dinámicas de Excel, seguimiento de incidencias y documentación de procesos. Dominio del inglés y del español.',
	},
	fr: {
		experienceHeading: 'Expérience',
		role: 'Coordinatrice des opérations',
		achievement: 'A coordonné 120 demandes de service par semaine dans trois bureaux de quartier. A mis en place un planning partagé qui a réduit le nombre de visites manquées de 14 à 3 par mois.',
		contribution: 'A formé 18 collègues à une liste de contrôle bilingue pour la passation des consignes. A réduit de dix à six jours le délai d’intégration d’un nouveau coordinateur.',
		educationHeading: 'Formation',
		education: 'Diplôme en administration des entreprises · Centre de formation Vela · 2021',
		skillsHeading: 'Compétences',
		skills: 'Planification des services, tableaux croisés dynamiques Excel, suivi des incidents et documentation des processus. Anglais et espagnol courants.',
	},
	pt: {
		experienceHeading: 'Experiência',
		role: 'Coordenadora de operações',
		achievement: 'Coordenou 120 pedidos de serviço por semana em três gabinetes de bairro. Introduziu uma escala partilhada que reduziu de 14 para 3 o número de visitas em falta por mês.',
		contribution: 'Formou 18 colegas na utilização de uma lista de verificação bilingue para a passagem de turno. Reduziu de dez para seis dias o tempo de integração de um novo coordenador.',
		educationHeading: 'Formação',
		education: 'Diploma em Administração de Empresas · Centro de Formação Vela · 2021',
		skillsHeading: 'Competências',
		skills: 'Planeamento de serviços, tabelas dinâmicas do Excel, acompanhamento de ocorrências e documentação de processos. Fluente em inglês e espanhol.',
	},
} satisfies Record<Exclude<Lang, 'en'>, Record<ResumeField, string>>;

// Use the same authored source in the Pages editor and in the native gallery.
export function studioTemplateHtml(template: Readonly<TemplateRecord>, locale: Lang): string {
	if (!template.builtin || template.id !== 'resume' || locale === 'en') return template.html;
	const copy: Readonly<Record<string, string>> = RESUME_COPY[locale];
	return template.html
		.replace('<html lang="en">', `<html lang="${locale}">`)
		.replace('<main data-yampdf-resume="true">', `<main lang="${locale}" data-yampdf-resume="true">`)
		.replace(/(<(?:h2|h3|p|li) data-resume-field="([a-zA-Z]+)">)[^<]*(<\/(?:h2|h3|p|li)>)/gu, (original, start: string, field: string, end: string) => {
			if (!Object.hasOwn(copy, field)) return original;
			const text = copy[field]!.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
			return start + text + end;
		});
}
