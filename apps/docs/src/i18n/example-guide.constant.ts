import type { Locale } from './site.constant';

export interface OperationGuide {
	goal: string;
	steps: readonly string[];
}

export interface ExampleGuide extends OperationGuide {
	sdkTip: string;
}

const operationGuides = {
	en: {
		render: { goal: 'Turn resolved HTML and CSS into a PDF.', steps: ['Provide the document content and page size.', 'Run the generated call and inspect the saved PDF.'] },
		repeat: { goal: 'Render one document several times in one request.', steps: ['Choose the document and repeat count.', 'Check the resulting PDF contains each copy.'] },
		renderBatch: { goal: 'Render multiple documents as one batch.', steps: ['Prepare each document in the batch.', 'Inspect the combined PDF output.'] },
		merge: { goal: 'Combine existing PDF files into one document.', steps: ['Replace the sample paths with local PDFs.', 'Write the returned PDF bytes to the destination.'] },
		mergeFiles: { goal: 'Merge PDF files directly into a destination path.', steps: ['Set the input and destination paths.', 'Check the returned path or status.'] },
		split: { goal: 'Extract selected page ranges into separate PDFs.', steps: ['Set the source file and page ranges.', 'Save each returned PDF part.'] },
		arrangePages: { goal: 'Select, reorder, rotate, or reverse pages.', steps: ['Edit the page selection list.', 'Choose the selection order and save the result.'] },
		inspect: { goal: 'Read page counts and document geometry from a PDF.', steps: ['Point the call at a local PDF.', 'Review the structured report.'] },
		compose: { goal: 'Impose source pages onto a target sheet.', steps: ['Choose source PDFs and sheet size.', 'Save and review the composed PDF.'] },
		save: { goal: 'Write PDF bytes to a local destination.', steps: ['Load bytes from a source PDF.', 'Choose the output path and verify it exists.'] },
	},
	es: {
		render: { goal: 'Convierte HTML y CSS ya resueltos en un PDF.', steps: ['Indica el contenido y el tamaño de página.', 'Ejecuta la llamada generada y revisa el PDF guardado.'] },
		repeat: { goal: 'Renderiza un documento varias veces en una petición.', steps: ['Elige el documento y el número de copias.', 'Comprueba que el PDF contiene cada copia.'] },
		renderBatch: { goal: 'Renderiza varios documentos en un mismo lote.', steps: ['Prepara cada documento del lote.', 'Revisa el PDF resultante.'] },
		merge: { goal: 'Combina archivos PDF existentes en un documento.', steps: ['Sustituye las rutas de ejemplo por PDF locales.', 'Guarda los bytes devueltos en el destino.'] },
		mergeFiles: { goal: 'Combina archivos PDF directamente en una ruta de destino.', steps: ['Indica las rutas de entrada y destino.', 'Comprueba la ruta o el estado devuelto.'] },
		split: { goal: 'Extrae rangos de páginas seleccionados en PDF separados.', steps: ['Indica el archivo y los rangos de páginas.', 'Guarda cada parte devuelta.'] },
		arrangePages: { goal: 'Selecciona, reordena, gira o invierte páginas.', steps: ['Edita la lista de selección de páginas.', 'Elige el orden y guarda el resultado.'] },
		inspect: { goal: 'Consulta el número de páginas y la geometría del PDF.', steps: ['Indica un PDF local.', 'Revisa el informe estructurado.'] },
		compose: { goal: 'Imprime páginas de origen sobre una hoja de destino.', steps: ['Elige los PDF de origen y el tamaño de hoja.', 'Guarda y revisa el PDF compuesto.'] },
		save: { goal: 'Escribe los bytes de un PDF en un destino local.', steps: ['Lee los bytes del PDF de origen.', 'Elige la ruta de salida y comprueba que existe.'] },
	},
	fr: {
		render: { goal: 'Convertissez du HTML et du CSS résolus en PDF.', steps: ['Fournissez le contenu et le format de page.', 'Exécutez l’appel généré et vérifiez le PDF enregistré.'] },
		repeat: { goal: 'Générez plusieurs copies d’un document en une requête.', steps: ['Choisissez le document et le nombre de copies.', 'Vérifiez que le PDF contient chaque copie.'] },
		renderBatch: { goal: 'Générez plusieurs documents dans un même lot.', steps: ['Préparez chaque document du lot.', 'Vérifiez le PDF obtenu.'] },
		merge: { goal: 'Fusionnez des fichiers PDF existants.', steps: ['Remplacez les chemins d’exemple par des PDF locaux.', 'Enregistrez les octets retournés.'] },
		mergeFiles: { goal: 'Fusionnez des PDF directement vers un chemin de destination.', steps: ['Définissez les chemins source et destination.', 'Vérifiez le chemin ou l’état retourné.'] },
		split: { goal: 'Extrayez des plages de pages en PDF séparés.', steps: ['Définissez le fichier source et les plages.', 'Enregistrez chaque partie retournée.'] },
		arrangePages: { goal: 'Sélectionnez, réordonnez, pivotez ou inversez des pages.', steps: ['Modifiez la liste de sélection.', 'Choisissez l’ordre et enregistrez le résultat.'] },
		inspect: { goal: 'Consultez le nombre de pages et la géométrie du PDF.', steps: ['Indiquez un PDF local.', 'Lisez le rapport structuré.'] },
		compose: { goal: 'Imposez les pages source sur une feuille cible.', steps: ['Choisissez les PDF source et le format.', 'Enregistrez et vérifiez le PDF composé.'] },
		save: { goal: 'Écrivez les octets PDF vers une destination locale.', steps: ['Lisez les octets du PDF source.', 'Choisissez le chemin de sortie et vérifiez-le.'] },
	},
	pt: {
		render: { goal: 'Converta HTML e CSS resolvidos num PDF.', steps: ['Indique o conteúdo e o tamanho da página.', 'Execute a chamada gerada e verifique o PDF guardado.'] },
		repeat: { goal: 'Gere várias cópias de um documento num pedido.', steps: ['Escolha o documento e o número de cópias.', 'Confirme que o PDF contém cada cópia.'] },
		renderBatch: { goal: 'Gere vários documentos no mesmo lote.', steps: ['Prepare cada documento do lote.', 'Verifique o PDF resultante.'] },
		merge: { goal: 'Combine ficheiros PDF existentes num documento.', steps: ['Substitua os caminhos de exemplo por PDFs locais.', 'Guarde os bytes devolvidos no destino.'] },
		mergeFiles: { goal: 'Combine PDFs diretamente para um caminho de destino.', steps: ['Defina os caminhos de entrada e destino.', 'Verifique o caminho ou estado devolvido.'] },
		split: { goal: 'Extraia intervalos de páginas para PDFs separados.', steps: ['Defina o ficheiro de origem e os intervalos.', 'Guarde cada parte devolvida.'] },
		arrangePages: { goal: 'Selecione, reordene, rode ou inverta páginas.', steps: ['Edite a lista de seleção de páginas.', 'Escolha a ordem e guarde o resultado.'] },
		inspect: { goal: 'Consulte o número de páginas e a geometria do PDF.', steps: ['Indique um PDF local.', 'Leia o relatório estruturado.'] },
		compose: { goal: 'Imponha páginas de origem numa folha de destino.', steps: ['Escolha os PDFs de origem e o tamanho da folha.', 'Guarde e verifique o PDF composto.'] },
		save: { goal: 'Escreva bytes PDF num destino local.', steps: ['Leia os bytes do PDF de origem.', 'Escolha o caminho de saída e confirme que existe.'] },
	},
} as const satisfies Record<Locale, Record<string, OperationGuide>>;

const sdkTips = {
	en: {
		ts: 'TypeScript: keep the generated types and await asynchronous file writes.', js: 'JavaScript: run the sample with Node.js and await asynchronous file writes.',
		'web-ts': 'Browser TypeScript: use the browser entrypoint and provide browser-safe inputs.', 'web-js': 'Browser JavaScript: use the browser entrypoint and provide browser-safe inputs.',
		python: 'Python: use pathlib paths and write returned bytes with write_bytes().', php: 'PHP: pass local paths and write returned bytes with file_put_contents().', c: 'C: follow the generated ABI setup and pass buffers with their documented lengths.',
		go: 'Go: install the local module and check each returned error before using its value.', dotnet: '.NET: add the local package reference and await Task-based calls.', java: 'Java: use the local Maven artifact and close file resources with try-with-resources.',
	},
	es: {
		ts: 'TypeScript: conserva los tipos generados y espera las escrituras asíncronas.', js: 'JavaScript: ejecuta el ejemplo con Node.js y espera las escrituras asíncronas.',
		'web-ts': 'TypeScript para navegador: usa el punto de entrada web y datos compatibles con el navegador.', 'web-js': 'JavaScript para navegador: usa el punto de entrada web y datos compatibles con el navegador.',
		python: 'Python: usa rutas pathlib y escribe los bytes devueltos con write_bytes().', php: 'PHP: usa rutas locales y guarda los bytes con file_put_contents().', c: 'C: sigue la configuración ABI generada y pasa los búferes con sus longitudes.',
		go: 'Go: instala el módulo local y comprueba cada error antes de usar el resultado.', dotnet: '.NET: añade la referencia al paquete local y espera las llamadas basadas en Task.', java: 'Java: usa el artefacto Maven local y cierra archivos con try-with-resources.',
	},
	fr: {
		ts: 'TypeScript : conservez les types générés et attendez les écritures asynchrones.', js: 'JavaScript : exécutez avec Node.js et attendez les écritures asynchrones.',
		'web-ts': 'TypeScript navigateur : utilisez le point d’entrée web et des données compatibles.', 'web-js': 'JavaScript navigateur : utilisez le point d’entrée web et des données compatibles.',
		python: 'Python : utilisez pathlib et écrivez les octets avec write_bytes().', php: 'PHP : utilisez des chemins locaux et file_put_contents().', c: 'C : suivez la configuration ABI et passez les longueurs des tampons.',
		go: 'Go : installez le module local et vérifiez chaque erreur avant usage.', dotnet: '.NET : ajoutez la référence locale et attendez les appels Task.', java: 'Java : utilisez l’artefact Maven local et fermez les fichiers avec try-with-resources.',
	},
	pt: {
		ts: 'TypeScript: mantenha os tipos gerados e aguarde pelas escritas assíncronas.', js: 'JavaScript: execute com Node.js e aguarde pelas escritas assíncronas.',
		'web-ts': 'TypeScript no navegador: use a entrada web e dados compatíveis com o navegador.', 'web-js': 'JavaScript no navegador: use a entrada web e dados compatíveis com o navegador.',
		python: 'Python: use caminhos pathlib e grave os bytes com write_bytes().', php: 'PHP: use caminhos locais e file_put_contents().', c: 'C: siga a configuração ABI e passe os comprimentos dos buffers.',
		go: 'Go: instale o módulo local e verifique cada erro antes de usar o resultado.', dotnet: '.NET: adicione a referência local e aguarde chamadas baseadas em Task.', java: 'Java: use o artefacto Maven local e feche ficheiros com try-with-resources.',
	},
} as const satisfies Record<Locale, Record<string, string>>;

const fallback: OperationGuide = { goal: 'Review the generated example and its saved output.', steps: ['Check the SDK setup.', 'Adapt the sample inputs and verify the result.'] };

export function getOperationGuide(locale: Locale, operationId: string): OperationGuide {
	return (operationGuides[locale] as Record<string, OperationGuide>)[operationId] ?? fallback;
}

export function getExampleGuide(locale: Locale, operationId: string, _exampleId: string, sdkId: string): ExampleGuide {
	return { ...getOperationGuide(locale, operationId), sdkTip: (sdkTips[locale] as Record<string, string>)[sdkId] ?? sdkTips[locale].ts };
}
