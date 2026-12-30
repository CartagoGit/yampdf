import type { CompiledCapabilityCatalog } from '../../../../libs/capabilities/capability.model.ts';
import { buildSdkOperationExample, type SdkOperationExample } from '../../../../libs/capabilities/sdk-operation-examples.service.ts';
import { bindCopyCodeControl } from './copy-code.ui.ts';
import { enhanceDropdown } from './dropdown.ui.ts';
import { previewLanguageIcon } from './icons.ui.ts';
import { highlightSdk } from './highlight.ui.ts';
import type { Lang } from './i18n.ui.ts';

export function bindOperationSdkExample(language: () => Lang) {
	const panel = document.getElementById('operationSdkExample')!;
	const selector = document.getElementById('operationSdkExampleLanguage') as HTMLSelectElement;
	const dropdown = enhanceDropdown(selector);
	const code = document.getElementById('operationSdkExampleSource')!;
	const button = document.getElementById('copyOperationSdkExample') as HTMLButtonElement;
	const status = document.getElementById('copyOperationSdkExampleStatus')!;
	let examples: SdkOperationExample[] = [];
	let preferredLanguage: string | undefined;

	function show(): void {
		const example = examples.find((candidate) => candidate.language === selector.value);
		const source = example?.source ?? '';
		code.dataset.copySource = source;
		const syntax = example?.language;
		if (syntax === 'ts' || syntax === 'js' || syntax === 'python' || syntax === 'php') {
			code.innerHTML = highlightSdk(source, syntax);
		} else {
			code.textContent = source;
		}
	}
	selector.addEventListener('change', () => {
		preferredLanguage = selector.value;
		dropdown.refresh();
		show();
	});
	bindCopyCodeControl({ button, status, language, source: () => code.dataset.copySource ?? '' });

	return (catalog: CompiledCapabilityCatalog | null, operation: string | null): void => {
		examples = [];
		selector.replaceChildren();
		if (catalog && operation) {
			for (const { id, title } of catalog.languages) {
				const example = buildSdkOperationExample(catalog, id, operation);
				if (!example) continue;
				examples.push(example);
				const option = new Option(title, id);
				const icon = previewLanguageIcon(id);
				if (icon) option.dataset.iconSrc = icon;
				selector.add(option);
			}
		}
		if (preferredLanguage && examples.some(({ language }) => language === preferredLanguage)) {
			selector.value = preferredLanguage;
		}
		panel.hidden = examples.length === 0;
		dropdown.refresh();
		show();
	};
}
