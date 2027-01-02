export interface BrowserPreviewCopy {
	modeLabel: string;
	liveEditor: string;
	sdkExamples: string;
	templateLabel: string;
	title: string;
	description: string;
	staticNote: string;
	htmlLabel: string;
	cssLabel: string;
	print: string;
	frameTitle: string;
	ready: string;
	updated: string;
	printUnavailable: string;
	printStarted: string;
	tooLong: string;
}

export const BROWSER_PREVIEW_COPY: Readonly<Record<'en' | 'es' | 'fr' | 'pt', BrowserPreviewCopy>> = {
	en: {
		modeLabel: 'Choose a playground mode', liveEditor: 'Live editor', sdkExamples: 'SDK examples', templateLabel: 'Template',
		title: 'Browser Preview',
		description: 'Edit the certificate, event ticket, invoice or resume sample included with Preview and see its HTML and CSS in this browser.',
		staticNote: 'This is a browser layout preview, not a YamPdf PDF render. Scripts, links, forms and network loads are blocked. Print opens your browser’s Save as PDF flow.',
		htmlLabel: 'HTML', cssLabel: 'CSS', print: 'Print / Save as PDF', frameTitle: 'Isolated browser preview',
		ready: 'Preview ready.', updated: 'Browser preview updated.', printUnavailable: 'The browser preview is not ready to print.',
		printStarted: 'Print dialog requested. Choose Save as PDF in your browser.', tooLong: 'HTML or CSS exceeds the 16,000 character limit.',
	},
	es: {
		modeLabel: 'Elige un modo del espacio de pruebas', liveEditor: 'Editor en directo', sdkExamples: 'Ejemplos del SDK', templateLabel: 'Plantilla',
		title: 'Vista previa del navegador',
		description: 'Edita las muestras de certificado, entrada de evento, factura o currículum incluidas en Preview y mira su HTML y CSS en este navegador.',
		staticNote: 'Es una vista de diseño del navegador, no un PDF generado por YamPdf. Se bloquean scripts, enlaces, formularios y cargas de red. Imprimir abre la opción Guardar como PDF del navegador.',
		htmlLabel: 'HTML', cssLabel: 'CSS', print: 'Imprimir / Guardar como PDF', frameTitle: 'Vista aislada del navegador',
		ready: 'Vista lista.', updated: 'Vista del navegador actualizada.', printUnavailable: 'La vista del navegador todavía no se puede imprimir.',
		printStarted: 'Se solicitó el diálogo de impresión. Elige Guardar como PDF en el navegador.', tooLong: 'El HTML o CSS supera el límite de 16.000 caracteres.',
	},
	fr: {
		modeLabel: 'Choisir un mode de l’atelier', liveEditor: 'Éditeur en direct', sdkExamples: 'Exemples du SDK', templateLabel: 'Modèle de document',
		title: 'Aperçu dans le navigateur',
		description: 'Modifiez les exemples de certificat, billet, facture ou CV inclus dans Preview et visualisez leur HTML et CSS dans ce navigateur.',
		staticNote: 'Cet aperçu montre la mise en page du navigateur, pas un PDF YamPdf. Les scripts, liens, formulaires et chargements réseau sont bloqués. Imprimer ouvre l’option Enregistrer au format PDF du navigateur.',
		htmlLabel: 'HTML', cssLabel: 'CSS', print: 'Imprimer / Enregistrer en PDF', frameTitle: 'Aperçu isolé dans le navigateur',
		ready: 'Aperçu prêt.', updated: 'Aperçu du navigateur mis à jour.', printUnavailable: 'L’aperçu du navigateur n’est pas prêt à imprimer.',
		printStarted: 'La boîte de dialogue d’impression a été demandée. Choisissez Enregistrer au format PDF dans le navigateur.', tooLong: 'Le HTML ou le CSS dépasse la limite de 16 000 caractères.',
	},
	pt: {
		modeLabel: 'Escolha um modo do ambiente de testes', liveEditor: 'Editor ao vivo', sdkExamples: 'Exemplos do SDK', templateLabel: 'Modelo de documento',
		title: 'Pré-visualização no navegador',
		description: 'Edite os exemplos de certificado, bilhete, fatura ou currículo incluídos no Preview e veja o respetivo HTML e CSS neste navegador.',
		staticNote: 'Esta é uma pré-visualização do layout do navegador, não um PDF gerado pelo YamPdf. Scripts, ligações, formulários e pedidos de rede são bloqueados. Imprimir abre a opção Guardar como PDF do navegador.',
		htmlLabel: 'HTML', cssLabel: 'CSS', print: 'Imprimir / Guardar como PDF', frameTitle: 'Pré-visualização isolada no navegador',
		ready: 'Pré-visualização pronta.', updated: 'Pré-visualização do navegador atualizada.', printUnavailable: 'A pré-visualização do navegador ainda não pode ser impressa.',
		printStarted: 'A janela de impressão foi solicitada. Escolha Guardar como PDF no navegador.', tooLong: 'O HTML ou CSS excede o limite de 16.000 caracteres.',
	},
};
