// YamPdf preview inspector — i18n dictionaries (PROJECT-POLICY §4: every
// visual surface multi-language en/es). Complete key parity is tested.
export const LANGS = ['en', 'es'] as const;
export type Lang = typeof LANGS[number];

export const STRINGS = {
	title: { en: 'YamPdf Preview Inspector', es: 'Inspector de vista previa YamPdf' },
	subtitle: { en: 'Real PDF · real measurements · explicit save', es: 'PDF real · medidas reales · guardado explícito' },
	htmlLabel: { en: 'HTML (already resolved)', es: 'HTML (ya resuelto)' },
	cssLabel: { en: 'CSS styles', es: 'Estilos CSS' },
	sizeLabel: { en: 'Page size', es: 'Tamaño de página' },
	renderBtn: { en: 'Render PDF', es: 'Generar PDF' },
	saveBtn: { en: 'Save to path…', es: 'Guardar en ruta…' },
	savePathLabel: { en: 'Destination path', es: 'Ruta de destino' },
	overwriteLabel: { en: 'Allow overwrite', es: 'Permitir sobrescribir' },
	confirmSave: { en: 'Save', es: 'Guardar' },
	cancel: { en: 'Cancel', es: 'Cancelar' },
	measurements: { en: 'Measurements', es: 'Medidas' },
	pages: { en: 'Pages', es: 'Páginas' },
	pageSize: { en: 'Page size (mm)', es: 'Tamaño de página (mm)' },
	encrypted: { en: 'Encrypted', es: 'Cifrado' },
	yes: { en: 'Yes', es: 'Sí' },
	no: { en: 'No', es: 'No' },
	engine: { en: 'Engine', es: 'Motor' },
	available: { en: 'available', es: 'disponible' },
	unavailable: { en: 'not provisioned', es: 'no aprovisionado' },
	rendering: { en: 'Rendering…', es: 'Generando…' },
	rendered: { en: 'Rendered', es: 'Generado' },
	saved: { en: 'Saved to', es: 'Guardado en' },
	nothingYet: { en: 'Nothing rendered yet — write HTML and press Render.', es: 'Nada generado aún — escribe HTML y pulsa Generar.' },
	errorPrefix: { en: 'Error', es: 'Error' },
	themeLight: { en: 'Light', es: 'Claro' },
	themeDark: { en: 'Dark', es: 'Oscuro' },
	language: { en: 'Language', es: 'Idioma' },
	theme: { en: 'Theme', es: 'Tema' },
	previewFrame: { en: 'PDF preview', es: 'Vista previa del PDF' },
	bytes: { en: 'bytes', es: 'bytes' },
	localhostNote: { en: 'Localhost only · nothing is persisted until you save explicitly', es: 'Solo localhost · nada se persiste hasta que guardes explícitamente' },
} as const;

export type StringKey = keyof typeof STRINGS;

export function t(key: StringKey, lang: Lang): string {
	return STRINGS[key][lang];
}