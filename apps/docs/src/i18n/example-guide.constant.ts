import type { PlaygroundDesign } from '../data/playground-designs.service.ts';
import type { Locale } from './site.constant';

import { getOperationGuide, type OperationGuide } from '../../../../libs/app-shell/operation-guide.constant.ts';
export { getOperationGuide, type OperationGuide };

export interface ExampleGuide extends OperationGuide {
	sdkTip: string;
}

const sdkTips = {
	en: {
		core: 'Rust · Start with cargo init --bin in an empty folder. Add the dependency, paste the example into src/main.rs and run cargo run from the project root.', ruby: 'Ruby · Run ruby example.rb.', cpp: 'C++ · On Linux x64 (glibc), save the code as main.cpp and run the setup block from the same directory.',
		ts: 'TypeScript: keep the generated types and await asynchronous file writes.', js: 'JavaScript: run the sample with Node.js and await asynchronous file writes.',
		'web-ts': 'Browser TypeScript: use the browser entrypoint and provide browser-safe inputs.', 'web-js': 'Browser JavaScript: use the browser entrypoint and provide browser-safe inputs.',
		python: 'Python: use pathlib paths and write returned bytes with write_bytes().', php: 'PHP: pass local paths and write returned bytes with file_put_contents().', c: 'C · On Linux x64 (glibc), save the code as main.c and run the setup block from the same directory.',
		go: 'Go: install the local module and check each returned error before using its value.', dotnet: '.NET: add the local package reference and await Task-based calls.', java: 'Java: use the local Maven artifact and close file resources with try-with-resources.',
	},
	es: {
		core: 'Rust · En una carpeta vacía ejecuta cargo init --bin. Añade la dependencia, pega el ejemplo en src/main.rs y ejecuta cargo run desde la raíz del proyecto.', ruby: 'Ruby · Ejecuta ruby example.rb.', cpp: 'C++ · En Linux x64 (glibc), guarda el código como main.cpp y ejecuta el bloque de preparación en esa carpeta.',
		ts: 'TypeScript: conserva los tipos generados y espera las escrituras asíncronas.', js: 'JavaScript: ejecuta el ejemplo con Node.js y espera las escrituras asíncronas.',
		'web-ts': 'TypeScript para navegador: usa el punto de entrada web y datos compatibles con el navegador.', 'web-js': 'JavaScript para navegador: usa el punto de entrada web y datos compatibles con el navegador.',
		python: 'Python: usa rutas pathlib y escribe los bytes devueltos con write_bytes().', php: 'PHP: usa rutas locales y guarda los bytes con file_put_contents().', c: 'C · En Linux x64 (glibc), guarda el código como main.c y ejecuta el bloque de preparación en esa carpeta.',
		go: 'Go: instala el módulo local y comprueba cada error antes de usar el resultado.', dotnet: '.NET: añade la referencia al paquete local y espera las llamadas basadas en Task.', java: 'Java: usa el artefacto Maven local y cierra archivos con try-with-resources.',
	},
	fr: {
		core: 'Rust · Dans un dossier vide, lancez cargo init --bin. Ajoutez la dépendance, collez le code dans src/main.rs puis lancez cargo run à la racine du projet.', ruby: 'Ruby · Lancez ruby example.rb.', cpp: 'C++ · Sous Linux x64 (glibc), enregistrez le code dans main.cpp et lancez la préparation depuis ce dossier.',
		ts: 'TypeScript : conservez les types générés et attendez les écritures asynchrones.', js: 'JavaScript : exécutez avec Node.js et attendez les écritures asynchrones.',
		'web-ts': 'TypeScript navigateur : utilisez le point d’entrée web et des données compatibles.', 'web-js': 'JavaScript navigateur : utilisez le point d’entrée web et des données compatibles.',
		python: 'Python : utilisez pathlib et écrivez les octets avec write_bytes().', php: 'PHP : utilisez des chemins locaux et file_put_contents().', c: 'C · Sous Linux x64 (glibc), enregistrez le code dans main.c et lancez la préparation depuis ce dossier.',
		go: 'Go : installez le module local et vérifiez chaque erreur avant usage.', dotnet: '.NET : ajoutez la référence locale et attendez les appels Task.', java: 'Java : utilisez l’artefact Maven local et fermez les fichiers avec try-with-resources.',
	},
	pt: {
		core: 'Rust · Execute cargo init --bin numa pasta vazia. Adicione a dependência, cole o exemplo em src/main.rs e execute cargo run na raiz do projeto.', ruby: 'Ruby · Execute ruby example.rb.', cpp: 'C++ · Em Linux x64 (glibc), guarde o código como main.cpp e execute o bloco de preparação nessa pasta.',
		ts: 'TypeScript: mantenha os tipos gerados e aguarde pelas escritas assíncronas.', js: 'JavaScript: execute com Node.js e aguarde pelas escritas assíncronas.',
		'web-ts': 'TypeScript no navegador: use a entrada web e dados compatíveis com o navegador.', 'web-js': 'JavaScript no navegador: use a entrada web e dados compatíveis com o navegador.',
		python: 'Python: use caminhos pathlib e grave os bytes com write_bytes().', php: 'PHP: use caminhos locais e file_put_contents().', c: 'C · Em Linux x64 (glibc), guarde o código como main.c e execute o bloco de preparação nessa pasta.',
		go: 'Go: instale o módulo local e verifique cada erro antes de usar o resultado.', dotnet: '.NET: adicione a referência local e aguarde chamadas baseadas em Task.', java: 'Java: use o artefacto Maven local e feche ficheiros com try-with-resources.',
	},
} as const satisfies Record<Locale, Record<string, string>>;

const designs = {
	en: {
		'render-resume': { goal: 'Create a one-column A4 résumé with selectable text.', steps: ['Edit the name, email and experience in the HTML.', 'Open the PDF and search for the email address.'] },
		'render-proposal': { goal: 'Print an A4 quotation for a restoration project.', steps: ['Replace the client and the scope of work.', 'Check the prices and total in the saved PDF.'] },
		'render-presentation': { goal: 'Turn a transit report into widescreen slides.', steps: ['Edit the ridership figures in the HTML sections.', 'Keep the 256 × 144 mm format and check the page breaks.'] },
	},
	es: {
		'render-resume': { goal: 'Crea un currículum A4 de una columna con texto seleccionable.', steps: ['Cambia el nombre, el correo y la experiencia en el HTML.', 'Abre el PDF y busca la dirección de correo.'] },
		'render-proposal': { goal: 'Imprime un presupuesto de restauración en A4.', steps: ['Sustituye el cliente y la descripción de los trabajos.', 'Comprueba los importes y el total en el PDF guardado.'] },
		'render-presentation': { goal: 'Convierte un informe de movilidad en diapositivas panorámicas.', steps: ['Actualiza los datos de viajeros en las secciones del HTML.', 'Mantén el formato de 256 × 144 mm y revisa los saltos de página.'] },
	},
	fr: {
		'render-resume': { goal: 'Créez un CV A4 sur une colonne avec du texte sélectionnable.', steps: ['Modifiez le nom, le courriel et les expériences dans le HTML.', 'Ouvrez le PDF et recherchez le courriel.'] },
		'render-proposal': { goal: 'Imprimez un devis de restauration au format A4.', steps: ['Remplacez le client et le descriptif des travaux.', 'Vérifiez les montants et le total dans le PDF enregistré.'] },
		'render-presentation': { goal: 'Transformez le bilan de mobilité en diapositives panoramiques.', steps: ['Modifiez les chiffres de fréquentation dans le HTML.', 'Gardez le format 256 × 144 mm et vérifiez les sauts de page.'] },
	},
	pt: {
		'render-resume': { goal: 'Crie um currículo A4 de uma coluna com texto selecionável.', steps: ['Altere o nome, o email e a experiência no HTML.', 'Abra o PDF e pesquise o endereço de email.'] },
		'render-proposal': { goal: 'Imprima um orçamento de restauração em A4.', steps: ['Substitua o cliente e a descrição dos trabalhos.', 'Confira os valores e o total no PDF guardado.'] },
		'render-presentation': { goal: 'Converta um relatório de mobilidade em diapositivos panorâmicos.', steps: ['Atualize os dados dos passageiros nas secções do HTML.', 'Mantenha o formato de 256 × 144 mm e confirme as quebras de página.'] },
	},
} satisfies Record<Locale, Record<`render-${PlaygroundDesign}`, OperationGuide>>;

export function getExampleGuide(locale: Locale, operationId: string, exampleId: string, sdkId: string): ExampleGuide {
	const guide = operationId === 'render' && Object.hasOwn(designs[locale], exampleId)
		? designs[locale][exampleId as keyof typeof designs.en] : getOperationGuide(locale, operationId);
	return { ...guide, sdkTip: (sdkTips[locale] as Record<string, string>)[sdkId] ?? sdkTips[locale].ts };
}
