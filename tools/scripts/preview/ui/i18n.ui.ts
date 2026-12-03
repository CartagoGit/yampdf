// YamPdf preview inspector — i18n dictionaries (PROJECT-POLICY §4: every
// visual surface multi-language en/es). Complete key parity is tested.
export const LANGS = ['en', 'es'] as const;
export type Lang = typeof LANGS[number];

export const STRINGS = {
	title: { en: 'YamPdf Preview', es: 'Vista previa YamPdf' },
	subtitle: { en: 'Real PDF · real measurements · explicit save', es: 'PDF real · medidas reales · guardado explícito' },
	htmlLabel: { en: 'HTML', es: 'HTML' },
	cssLabel: { en: 'CSS', es: 'CSS' },
	sizeLabel: { en: 'Page size', es: 'Tamaño' },
	renderBtn: { en: 'Render PDF', es: 'Generar PDF' },
	formatBtn: { en: 'Format', es: 'Formatear' },
	formatHtmlTitle: { en: 'Indent & format HTML (Prettier)', es: 'Indentar y formatear HTML (Prettier)' },
	formatCssTitle: { en: 'Format CSS (Prettier)', es: 'Formatear CSS (Prettier)' },
	formatting: { en: 'Formatting…', es: 'Formateando…' },
	formatted: { en: 'Formatted', es: 'Formateado' },
	formatError: { en: 'Cannot format: fix the syntax first', es: 'No se puede formatear: corrige la sintaxis primero' },
	saveBtn: { en: 'Save PDF…', es: 'Guardar PDF…' },
	savePathLabel: { en: 'Destination path', es: 'Ruta de destino' },
	overwriteLabel: { en: 'Allow overwrite', es: 'Permitir sobrescribir' },
	confirmSave: { en: 'Save', es: 'Guardar' },
	cancel: { en: 'Cancel', es: 'Cancelar' },
	examplesLabel: { en: 'Examples', es: 'Ejemplos' },
	examplesPlaceholder: { en: 'Load an example…', es: 'Cargar un ejemplo…' },
	saveExampleBtn: { en: 'Save as example', es: 'Guardar como ejemplo' },
	saveExampleTitle: { en: 'Save current HTML/CSS as a personal example', es: 'Guardar el HTML/CSS actual como ejemplo personal' },
	exampleNameLabel: { en: 'Example name', es: 'Nombre del ejemplo' },
	exampleSaved: { en: 'Example saved', es: 'Ejemplo guardado' },
	exampleLoaded: { en: 'Example loaded', es: 'Ejemplo cargado' },
	builtinGroup: { en: 'Built-in', es: 'Incluidos' },
	userGroup: { en: 'Mine', es: 'Míos' },
	measurements: { en: 'Measurements', es: 'Medidas' },
	pages: { en: 'Pages', es: 'Páginas' },
	pageSize: { en: 'Page size (mm)', es: 'Tamaño de página (mm)' },
	encrypted: { en: 'Encrypted', es: 'Cifrado' },
	yes: { en: 'Yes', es: 'Sí' },
	no: { en: 'No', es: 'No' },
	engine: { en: 'Engine', es: 'Motor' },
	available: { en: 'ready', es: 'listo' },
	unavailable: { en: 'not provisioned', es: 'no aprovisionado' },
	rendering: { en: 'Rendering…', es: 'Generando…' },
	rendered: { en: 'Rendered', es: 'Generado' },
	saved: { en: 'Saved to', es: 'Guardado en' },
	nothingYet: { en: 'Load an example or write HTML, then Render.', es: 'Carga un ejemplo o escribe HTML y genera.' },
	errorPrefix: { en: 'Error', es: 'Error' },
	serverDown: { en: 'Cannot reach the preview server. Start it with: bun tools/scripts/preview/preview.script.ts', es: 'No se puede contactar con el servidor. Arráncalo con: bun tools/scripts/preview/preview.script.ts' },
	themeBrand: { en: 'Brand', es: 'Marca' },
	themeLight: { en: 'Light', es: 'Claro' },
	themeDark: { en: 'Dark', es: 'Oscuro' },
	language: { en: 'Language', es: 'Idioma' },
	theme: { en: 'Theme', es: 'Tema' },
	previewFrame: { en: 'PDF preview', es: 'Vista previa del PDF' },
	bytes: { en: 'bytes', es: 'bytes' },
	localhostNote: { en: 'Localhost only · nothing is persisted until you save explicitly', es: 'Solo localhost · nada se persiste hasta que guardes explícitamente' },
	editorPanel: { en: 'Editor', es: 'Editor' },
	resultPanel: { en: 'Result', es: 'Resultado' },
	emptyPreview: { en: 'The rendered PDF will appear here', es: 'El PDF generado aparecerá aquí' },
} as const;

export type StringKey = keyof typeof STRINGS;

export function t(key: StringKey, lang: Lang): string {
	return STRINGS[key][lang];
}