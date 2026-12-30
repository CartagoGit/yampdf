import { writeCodeToClipboard } from './clipboard.ui.ts';
import { resolveAppLocale, type PreviewLinkLocale } from '../capabilities/preview-link-preferences.constant.ts';

interface JsonLabels {
  view: string;
  copy: string;
  copied: string;
  copyFailed: string;
  download: string;
  close: string;
  loading: string;
  unavailable: string;
}

export const jsonPanelLabels = {
  en: {
    view: 'View JSON', copy: 'Copy', copied: 'JSON copied.', copyFailed: 'Select the JSON and copy it manually.',
    download: 'Download', close: 'Close', loading: 'Loading JSON…', unavailable: 'Could not display this JSON file.',
  },
  es: {
    view: 'Ver JSON', copy: 'Copiar', copied: 'JSON copiado.', copyFailed: 'Selecciona el JSON y cópialo manualmente.',
    download: 'Descargar', close: 'Cerrar', loading: 'Cargando JSON…', unavailable: 'No se pudo mostrar el archivo JSON.',
  },
  fr: {
    view: 'Voir le JSON', copy: 'Copier', copied: 'JSON copié.', copyFailed: 'Sélectionnez le JSON et copiez-le manuellement.',
    download: 'Télécharger', close: 'Fermer', loading: 'Chargement du JSON…', unavailable: 'Impossible d’afficher ce fichier JSON.',
  },
  pt: {
    view: 'Ver JSON', copy: 'Copiar', copied: 'JSON copiado.', copyFailed: 'Selecione o JSON e copie-o manualmente.',
    download: 'Transferir', close: 'Fechar', loading: 'A carregar JSON…', unavailable: 'Não foi possível apresentar este ficheiro JSON.',
  },
} as const satisfies Record<PreviewLinkLocale, JsonLabels>;

type Highlighter = (source: string) => string;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

async function displayJson(trigger: HTMLAnchorElement, highlight: Highlighter) {
  const t = jsonPanelLabels[resolveAppLocale(document.documentElement.lang)];
  const dialog = element('dialog', 'json-panel');
  const filename = trigger.download || trigger.pathname.split('/').pop()!;
  const heading = element('h2', 'json-panel__heading', trigger.textContent?.trim() || filename);
  heading.id = 'json-panel-title';
  dialog.setAttribute('aria-labelledby', heading.id);
  const close = element('button', 'json-panel__close', '×');
  close.setAttribute('aria-label', t.close);
  const header = element('div', 'json-panel__header');

  const status = element('p', 'json-panel__status', t.loading);
  status.setAttribute('role', 'status');
  const area = element('pre', 'json-panel__source');
  area.tabIndex = 0;
  area.hidden = true;
  const code = document.createElement('code');
  area.append(code);
  const copy = element('button', 'app-action json-panel__copy', t.copy);
  copy.disabled = true;
  const download = element('a', 'json-panel__download', t.download);
  download.download = filename;
  download.href = trigger.href;
  header.append(heading, copy, close);
  const actions = element('div', 'json-panel__actions');
  actions.append(status, download);
  dialog.append(header, area, actions);

  const request = new AbortController();
  close.onclick = () => dialog.close();
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    request.abort();
    dialog.remove();
    if (document.activeElement === document.body) trigger.focus({ preventScroll: true });
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  try {
    // Keep the original URL available for byte-exact download, even on a load or parse error.
    const response = await fetch(download.href, { mode: 'same-origin', redirect: 'error', signal: request.signal });
    if (!response.ok) throw new Error('JSON request failed');
    const value = await response.json();
    if (!dialog.open) return;
    const text = JSON.stringify(value, null, 2);
    code.innerHTML = highlight(text);
    area.hidden = false;
    status.textContent = '';
    copy.disabled = false;
    copy.onclick = async () => {
      try {
        await writeCodeToClipboard(text);
        status.textContent = t.copied;
      } catch {
        status.textContent = t.copyFailed;
        area.focus();
      }
    };
  } catch {
    status.textContent = t.unavailable;
  }
}

function isLocalJson(link: HTMLAnchorElement): boolean {
  return link.origin === location.origin && /^https?:$/.test(link.protocol) && link.pathname.endsWith('.json');
}

/** Delegate only the calling app's evidence links, including links replaced during hydration. */
export function mountJsonPanels(root: HTMLElement, selector: string, highlight: Highlighter) {
  if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return;
  const t = jsonPanelLabels[resolveAppLocale(document.documentElement.lang)];
  function enhance() {
    for (const link of root.querySelectorAll<HTMLAnchorElement>(selector)) {
      if (!isLocalJson(link)) continue;
      link.setAttribute('aria-haspopup', 'dialog');
      link.dataset.jsonAction = t.view;
    }
  }
  enhance();
  new MutationObserver(enhance).observe(root, { childList: true, subtree: true });
  root.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>(selector);
    if (!link || !isLocalJson(link)) return;
    event.preventDefault();
    void displayJson(link, highlight);
  });
}
