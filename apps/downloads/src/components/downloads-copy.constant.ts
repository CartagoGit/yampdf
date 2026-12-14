import type { DownloadStatus } from '../../../../libs/package-downloads/downloads.model.ts';

export type DownloadsLocale = 'en' | 'es';

const englishStatuses: Record<DownloadStatus, string> = {
	measured: 'Measured',
	'reportable-zero': 'Reported zero',
	'not-yet-published': 'Pending publication',
	unreported: 'Unreported',
	stale: 'Older measurement',
	unavailable: 'Unavailable',
	partial: 'Partial coverage',
	'limited-history': 'Limited history',
	'counter-reset': 'Counter reset',
};
const spanishStatuses: Record<DownloadStatus, string> = {
	measured: 'Medido',
	'reportable-zero': 'Cero confirmado',
	'not-yet-published': 'Pendiente de publicar',
	unreported: 'Sin informe',
	stale: 'Medición anterior',
	unavailable: 'No disponible',
	partial: 'Cobertura parcial',
	'limited-history': 'Historial limitado',
	'counter-reset': 'Contador reiniciado',
};

export const downloadsCopy = {
	en: {
		title: 'Downloads', packages: 'Packages', allPackages: 'All packages', allSources: 'All sources',
		dailyWindow: 'Daily window', days: 'days', provider: 'Source', filterVersion: 'Version or release', coverageLabel: 'Coverage',
		allVersions: 'All versions', updated: 'Snapshot', observed: 'Observed', period: 'Period',
		packageName: 'Package or asset', total: 'Downloads', state: 'Status', details: 'Registry',
		release: 'GitHub release', lifetime: 'Lifetime', noDate: 'Unspecified',
		exportReport: 'Export filtered data', empty: 'No statistics match these filters.',
		unavailable: 'A verified download snapshot is currently unavailable.',
		coverage: 'Registry downloads, version reports and release asset counters measure different things.',
		chart: 'Daily npm package downloads', publishedVersion: 'Published version',
		levels: { package: 'Package', version: 'Version', 'native-asset': 'Release asset' },
		statuses: englishStatuses,
	},
	es: {
		title: 'Descargas', packages: 'Paquetes', allPackages: 'Todos los paquetes', allSources: 'Todas las fuentes',
		dailyWindow: 'Intervalo diario', days: 'días', provider: 'Fuente', filterVersion: 'Versión o release', coverageLabel: 'Cobertura',
		allVersions: 'Todas las versiones', updated: 'Captura', observed: 'Observado', period: 'Periodo',
		packageName: 'Paquete o archivo', total: 'Descargas', state: 'Estado', details: 'Registro',
		release: 'Release de GitHub', lifetime: 'Histórico', noDate: 'Sin fecha',
		exportReport: 'Exportar datos filtrados', empty: 'Ninguna estadística coincide con los filtros.',
		unavailable: 'En este momento no hay una captura de descargas verificada.',
		coverage: 'Cada registro, informe por versión y contador de archivos de release mide descargas distintas.',
		chart: 'Descargas diarias del paquete npm', publishedVersion: 'Versión publicada',
		levels: { package: 'Paquete', version: 'Versión', 'native-asset': 'Archivo de release' },
		statuses: spanishStatuses,
	},
} as const;
