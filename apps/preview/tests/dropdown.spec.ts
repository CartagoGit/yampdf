import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileAsync } from 'sass';
import { ensureTestChrome } from '../../../libs/native/chrome-toolchain.helper.ts';
import { normalizeDropdownIconSrc, normalizeDropdownSwatch, normalizeDropdownText } from '../src/client/dropdown.ui.ts';
import { LANGUAGE_FLAG_PATHS, previewLanguageIcon } from '../src/client/icons.ui.ts';
import { openOwnedPreviewBrowser, type PreviewCdpClient } from './devtools-browser.helper.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../..');
const dropdownSource = readFileSync(join(HERE, '../../../libs/app-shell/dropdown.ui.ts'), 'utf8');

describe('local dropdown assets', () => {
	test('resolves licensed language logos in CLI and nested Pages previews', () => {
		for (const [id, file] of Object.entries({
			ts: 'typescript', js: 'javascript', 'web-ts': 'typescript', 'web-js': 'javascript',
			python: 'python', php: 'php', go: 'go', dotnet: 'dotnetcore', java: 'java', c: 'c',
			html: 'html5', css: 'css3', scss: 'sass', less: 'less', sass: 'sass',
		})) {
			const path = `/assets/languages/${file}.svg`;
			expect(previewLanguageIcon(id)).toBe(path);
			expect(previewLanguageIcon(id, '/public/site/assets/')).toBe('/public/site' + path);
			expect(existsSync(join(ROOT, path))).toBe(true);
		}
		expect(previewLanguageIcon('')).toBeUndefined();
		expect(previewLanguageIcon('unknown')).toBeUndefined();
	});

	test('ships every portfolio language flag', () => {
		expect(Object.keys(LANGUAGE_FLAG_PATHS)).toHaveLength(19);

		for (const assetPath of Object.values(LANGUAGE_FLAG_PATHS)) {
			const filePath = join(ROOT, assetPath.slice(1));
			expect(assetPath).toMatch(/^\/assets\/preview\/flags\/[a-z0-9-]+\.svg$/);
			expect(existsSync(filePath)).toBe(true);
			const svg = readFileSync(filePath, 'utf8');
			expect(svg).toContain('<svg');
			expect(svg).toMatch(/\bviewBox="[^"]+"/);
			expect(svg).not.toMatch(/<(?:script|image)\b|\bon[a-z]+=|(?:href|src)="(?:https?:)?\/\//i);
		}
	});
});

describe('dropdown decoration contract', () => {
	test('accepts local preview SVGs and allowlisted theme swatches only', () => {
		expect(normalizeDropdownIconSrc('/assets/preview/flags/en.svg')).toBe('/assets/preview/flags/en.svg');
		expect(normalizeDropdownIconSrc('/yampdf/assets/preview/flags/es.svg')).toBe('/yampdf/assets/preview/flags/es.svg');
		expect(normalizeDropdownIconSrc('//example.org/assets/preview/flags/es.svg')).toBeUndefined();
		expect(normalizeDropdownIconSrc('/assets/preview/icons/typescript.svg')).toBeUndefined();
		expect(normalizeDropdownIconSrc('/yampdf/assets/languages/cplusplus.svg')).toBe('/yampdf/assets/languages/cplusplus.svg');
		expect(normalizeDropdownIconSrc('//host/assets/languages/php.svg')).toBeUndefined();
		expect(normalizeDropdownIconSrc('/assets/languages/../other.svg')).toBeUndefined();
		expect(normalizeDropdownIconSrc('https://example.com/en.svg')).toBeUndefined();
		expect(normalizeDropdownIconSrc('/assets/preview/flags/../secret.svg')).toBeUndefined();
		expect(normalizeDropdownIconSrc('/assets/preview/flags/en.png')).toBeUndefined();
		expect(normalizeDropdownSwatch('brand')).toBe('var(--theme-swatch-brand)');
		expect(normalizeDropdownSwatch('light')).toBe('var(--theme-swatch-light)');
		expect(normalizeDropdownSwatch('dark')).toBe('var(--theme-swatch-dark)');
		expect(normalizeDropdownSwatch('forest')).toBe('var(--theme-swatch-forest)');
		expect(normalizeDropdownSwatch('brand; color: red')).toBeUndefined();
		expect(normalizeDropdownSwatch('var(--accent)')).toBeUndefined();
		expect(normalizeDropdownSwatch('#3FE0D0')).toBeUndefined();
		expect(normalizeDropdownText('  Live\n\t preview\u0000 ')).toBe('Live preview');
		expect(normalizeDropdownText(' \t\n ')).toBeUndefined();
		expect(normalizeDropdownText('x'.repeat(130))).toHaveLength(120);
	});

	test('uses the same image, swatch, and secondary text in the control and menu', () => {
		const syncButton = dropdownSource.slice(
			dropdownSource.indexOf('function syncButton'),
			dropdownSource.indexOf('function renderMenu'),
		);
		const renderMenu = dropdownSource.slice(
			dropdownSource.indexOf('function renderMenu'),
			dropdownSource.indexOf('function setActive'),
		);
		expect(syncButton).toContain('optionVisual(option)');
		expect(syncButton).toContain("optionText(option,");
		expect(renderMenu).toContain('optionVisual(o)');
		expect(renderMenu).toContain("optionText(o,");
		expect(dropdownSource).toContain("image.src = option.iconSrc");
		expect(dropdownSource).toContain("swatch.style.backgroundColor = option.swatch");
		expect(dropdownSource).toContain('detail.textContent = option.detail');
	});
});


const dropdownFixture = `<!doctype html>
<html lang="en"><title>Dropdown accessibility</title><link rel="stylesheet" href="/styles.css">
<button id="before" type="button">Before</button>
<label for="native" id="mode-label">Source mode</label>
<select id="native" disabled><option value="files">Separate files</option><option value="inline">Inline</option></select>
<fieldset id="size-scope"><label><span id="size-label">Page size</span><select id="size">
	<option value="A4" data-icon-src="/assets/languages/css3.svg">A4</option>
	<option value="A5" data-icon-src="/assets/languages/sass.svg">A5</option>
</select></label></fieldset>
<span id="override-label">Formato</span>
<script type="module">
	import { enhanceDropdown } from '/dropdown.js';
	const dropdowns = new Map(Array.from(document.querySelectorAll('select'), (select) => [select.id, enhanceDropdown(select)]));
	window.refreshDropdown = (id) => dropdowns.get(id).refresh();
</script>
</html>`;

async function dropdownAx(client: PreviewCdpClient, selector: string) {
	const document = await client.send('DOM.getDocument') as { root: { nodeId: number } };
	const { nodeId } = await client.send('DOM.querySelector', { nodeId: document.root.nodeId, selector }) as { nodeId: number };
	const { nodes } = await client.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false }) as {
		nodes: Array<{
			name?: { value: string };
			role: { value: string };
			value?: { value: string };
			properties?: Array<{ name: string; value: { value: unknown } }>;
		}>;
	};
	const [node] = nodes;
	return {
		name: node?.name?.value,
		role: node?.role.value,
		value: node?.value?.value,
		disabled: node?.properties?.some(({ name, value }) => name === 'disabled' && value.value === true) ?? false,
	};
}

async function pressKey(client: PreviewCdpClient, key: string, windowsVirtualKeyCode: number): Promise<void> {
	for (const type of ['rawKeyDown', 'keyUp']) {
		await client.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode });
	}
}

test('the animated dropdown mirrors the native label, availability and keyboard focus in Chromium', async () => {
	const enginePath = ensureTestChrome(ROOT);
	const [bundle, styles] = await Promise.all([
		Bun.build({ entrypoints: [join(HERE, '../src/client/dropdown.ui.ts')], target: 'browser' }),
		compileAsync(join(HERE, '../src/client/styles/style.scss')),
	]);
	if (!bundle.success) throw new Error(`Dropdown bundle failed: ${bundle.logs.join('; ')}`);
	const server = Bun.serve({
		hostname: '127.0.0.1',
		port: 0,
		fetch(request) {
			switch (new URL(request.url).pathname) {
				case '/dropdown.js': return new Response(bundle.outputs[0], { headers: { 'content-type': 'text/javascript' } });
				case '/styles.css': return new Response(styles.css, { headers: { 'content-type': 'text/css' } });
				case '/assets/languages/css3.svg': return new Response(Bun.file(join(ROOT, 'assets/languages/css3.svg')));
				case '/assets/languages/sass.svg': return new Response(Bun.file(join(ROOT, 'assets/languages/sass.svg')));
				default: return new Response(dropdownFixture, { headers: { 'content-type': 'text/html' } });
			}
		},
	});
	try {
		const browser = await openOwnedPreviewBrowser({
			root: ROOT, enginePath, url: server.url.href, profilePrefix: 'dropdown-browser-',
			width: 900, height: 600, startupStderr: 'capture',
			readyExpression: 'document.querySelectorAll(".dd-btn").length === 2',
			defaultEvaluateTimeoutMs: 5_000,
			evaluateTimeoutMessage: (_, timeoutMs) => `Dropdown browser evaluation timed out after ${timeoutMs} ms`,
			startupError: (error, _width, _height, diagnostic) => `Dropdown browser failed: ${String(error)} ${diagnostic}`,
		});
		try {
			const { client } = browser;
			const nativeTrigger = '#native + .dd-btn';
			const sizeTrigger = '#size + .dd-btn';
			const native = 'document.getElementById("native")';
			const trigger = `document.querySelector(${JSON.stringify(nativeTrigger)})`;
			expect(await dropdownAx(client, nativeTrigger)).toEqual({ name: 'Source mode', role: 'combobox', value: 'Separate files', disabled: true });
			expect(await dropdownAx(client, sizeTrigger)).toEqual({ name: 'Page size', role: 'combobox', value: 'A4', disabled: false });

			await client.evaluate('document.getElementById("before").focus()');
			await pressKey(client, 'Tab', 9);
			expect(await client.evaluate('document.activeElement.previousElementSibling.id')).toBe('size');

			await client.evaluate(`${native}.disabled = false; document.getElementById("mode-label").textContent = 'Modo';`);
			expect(await dropdownAx(client, nativeTrigger)).toEqual({ name: 'Modo', role: 'combobox', value: 'Separate files', disabled: false });
			await client.evaluate(`${native}.setAttribute('aria-label', 'Salida'); ${native}.setAttribute('aria-labelledby', 'override-label');`);
			expect(await dropdownAx(client, nativeTrigger)).toEqual({ name: 'Formato', role: 'combobox', value: 'Separate files', disabled: false });
			await client.evaluate(`${native}.setAttribute('aria-labelledby', 'late-label');`);
			expect((await dropdownAx(client, nativeTrigger)).name).toBe('Salida');
			await client.evaluate(`(() => {
				const label = document.createElement('span');
				label.id = 'late-label';
				label.textContent = 'Archivo';
				document.body.appendChild(label);
			})()`);
			expect((await dropdownAx(client, nativeTrigger)).name).toBe('Archivo');
			await client.evaluate(`${native}.removeAttribute('aria-labelledby');`);
			expect(await dropdownAx(client, nativeTrigger)).toEqual({ name: 'Salida', role: 'combobox', value: 'Separate files', disabled: false });
			await client.evaluate(`${native}.removeAttribute('aria-label');
				document.getElementById('mode-label').htmlFor = 'before';
				refreshDropdown('native');`);
			expect((await dropdownAx(client, nativeTrigger)).name).not.toBe('Modo');
			await client.evaluate(`document.getElementById('mode-label').htmlFor = 'native';`);
			expect((await dropdownAx(client, nativeTrigger)).name).toBe('Modo');
			await client.evaluate(`${native}.setAttribute('aria-label', 'Salida');`);
			await client.evaluate('document.getElementById("size-label").textContent = "Tamaño";');
			expect(await dropdownAx(client, sizeTrigger)).toEqual({ name: 'Tamaño', role: 'combobox', value: 'A4', disabled: false });

			await client.evaluate('document.getElementById("mode-label").click()');
			expect(await client.evaluate(`document.activeElement === ${trigger}`)).toBe(true);
			await pressKey(client, 'ArrowDown', 40);
			await pressKey(client, 'ArrowDown', 40);
			expect(await client.evaluate(`(() => {
				const button = ${trigger};
				const listbox = document.getElementById(button.getAttribute('aria-controls'));
				const active = document.getElementById(button.getAttribute('aria-activedescendant'));
				return [document.activeElement === button, listbox.contains(active), active.textContent];
			})()`)).toEqual([true, true, 'Inline']);
			await pressKey(client, 'Escape', 27);
			expect(await client.evaluate(`[${native}.value, document.activeElement === ${trigger}, ${trigger}.getAttribute('aria-expanded')]`)).toEqual(['files', true, 'false']);
			await pressKey(client, 'ArrowDown', 40);
			await pressKey(client, 'End', 35);
			await pressKey(client, 'Enter', 13);
			expect(await client.evaluate(`[${native}.value, document.activeElement === ${trigger}]`)).toEqual(['inline', true]);

			await pressKey(client, 'ArrowDown', 40);
			await client.evaluate(`(() => {
				const select = ${native};
				select.options[0].disabled = true;
				select.setAttribute("aria-describedby", "mode-label");
				refreshDropdown('native');
				select.closest(".dd").querySelector(".dd-option").click();
			})()`);
			expect(await client.evaluate(`[${native}.value, ${trigger}.getAttribute('aria-describedby'),
				${native}.closest('.dd').querySelector('.dd-option').getAttribute('aria-disabled')]`)).toEqual(['inline', 'mode-label', 'true']);
			await pressKey(client, 'ArrowUp', 38);
			await pressKey(client, 'Enter', 13);
			expect(await client.evaluate(`[${native}.value, ${trigger}.getAttribute('aria-expanded')]`)).toEqual(['inline', 'true']);
			await client.evaluate(`${native}.disabled = true;`);
			expect(await dropdownAx(client, nativeTrigger)).toEqual({ name: 'Salida', role: 'combobox', value: 'Inline', disabled: true });
			expect(await client.evaluate(`[${trigger}.disabled, ${trigger}.getAttribute('aria-expanded'), ${trigger}.hasAttribute('aria-activedescendant')]`)).toEqual([true, 'false', false]);
			await client.evaluate(`document.querySelector(${JSON.stringify(sizeTrigger)}).focus()`);
			await pressKey(client, 'ArrowDown', 40);
			expect(await client.evaluate(`(async () => {
				const size = document.getElementById('size');
				const wrap = size.closest('.dd');
				const button = wrap.querySelector('.dd-btn');
				const buttonImage = () => button.querySelector('img');
				const rows = [...wrap.querySelectorAll('.dd-option')];
				const icons = [buttonImage(), ...rows.map(row => row.querySelector('img'))];
				const activeId = button.getAttribute('aria-activedescendant');
				const decoding = Promise.all(icons.map(image => image.decode()));
				size.replaceChildren(...Array.from(size.options, option => option.cloneNode(true)));
				refreshDropdown('size');
				await decoding;
				const unchanged = buttonImage() === icons[0] && icons.every((image) =>
					image.isConnected && image.naturalWidth > 0 && getComputedStyle(image).filter === 'none'
					&& getComputedStyle(image).maskImage === 'none');
				const activeRetained = button.getAttribute('aria-activedescendant') === activeId
					&& document.getElementById(activeId) === rows[0] && document.activeElement === button;
				size.options[0].textContent = 'A4 translated';
				refreshDropdown('size');
				const relabelled = buttonImage() === icons[0] && button.textContent.includes('A4 translated');
				const relabelledRows = [...wrap.querySelectorAll('.dd-option')];
				size.selectedIndex = 1;
				refreshDropdown('size');
				const selectionUpdated = buttonImage().getAttribute('src') === '/assets/languages/sass.svg'
					&& relabelledRows[0].getAttribute('aria-selected') === 'false'
					&& relabelledRows[1].getAttribute('aria-selected') === 'true'
					&& relabelledRows.every(row => row.isConnected);
				size.options[0].textContent = 'A4';
				size.selectedIndex = 0;
				refreshDropdown('size');
				return { unchanged, activeRetained, relabelled, selectionUpdated };
			})()`)).toEqual({ unchanged: true, activeRetained: true, relabelled: true, selectionUpdated: true });
			await client.evaluate('document.getElementById("size-scope").disabled = true;');
			expect(await dropdownAx(client, sizeTrigger)).toEqual({ name: 'Tamaño', role: 'combobox', value: 'A4', disabled: true });
			expect(await client.evaluate(`document.querySelector(${JSON.stringify(sizeTrigger)}).getAttribute('aria-expanded')`)).toBe('false');

			const menuDuration = 'parseFloat(getComputedStyle(document.querySelector(".dd-menu")).transitionDuration)';
			expect(Number(await client.evaluate(menuDuration))).toBeGreaterThan(0.01);
			await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
			expect(Number(await client.evaluate(menuDuration))).toBeLessThan(0.01);
		} finally {
			await browser.close();
		}
	} finally {
		server.stop(true);
	}
}, 360_000);
