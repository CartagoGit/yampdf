import type { Locale } from './site.constant';

import { getOperationGuide, type OperationGuide } from '../../../../libs/app-shell/operation-guide.constant.ts';
export { getOperationGuide, type OperationGuide };

export interface ExampleGuide extends OperationGuide {
	sdkTip: string;
}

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

export function getExampleGuide(locale: Locale, operationId: string, _exampleId: string, sdkId: string): ExampleGuide {
	return { ...getOperationGuide(locale, operationId), sdkTip: (sdkTips[locale] as Record<string, string>)[sdkId] ?? sdkTips[locale].ts };
}
