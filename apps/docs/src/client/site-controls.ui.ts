import { highlightSdk, isSdkHighlightLanguage } from "../../../preview/src/client/highlight.ui.ts";
import { enhanceDropdown } from "../../../../libs/app-shell/dropdown.ui.ts";
import { applyAppTheme, isAppTheme, readAppTheme, saveAppLocale, saveAppTheme } from "../../../../libs/app-shell/preferences.service.ts";
import { PREVIEW_LINK_LOCALES, resolveAppLocale } from "../../../../libs/capabilities/preview-link-preferences.constant.ts";

const root = document.documentElement;
function mountNavigation() {
  const header = document.querySelector(".site-header");
  const navigation = header?.querySelector(".app-shell__navigation");
  const preferences = header?.querySelector(".app-shell__tools");
  const trigger = header?.querySelector<HTMLButtonElement>('[aria-controls="site-drawer"]');
  const drawer = header?.querySelector<HTMLDialogElement>("#site-drawer");
  const footer = document.querySelector(".site-footer");
  if (!header || !navigation || !preferences || !trigger || !drawer?.showModal || !footer) return;

  // Move the existing controls so the selected theme, locale and event bindings survive resizing.
  const compact = matchMedia("(max-width: 700px)");
  const place = () => {
    const focused = document.activeElement;
    if (compact.matches) {
      trigger.hidden = false;
      drawer.append(navigation, preferences, footer);
      if (drawer.contains(focused)) trigger.focus({ preventScroll: true });
    } else if (drawer.contains(navigation)) {
      const restore = drawer.open || focused === trigger;
      drawer.close();
      trigger.before(navigation, preferences);
      document.getElementById("site-content")?.after(footer);
      trigger.hidden = true;
      if (restore) {
        const target = focused instanceof HTMLElement && (navigation.contains(focused) || preferences.contains(focused))
          ? focused : navigation.querySelector<HTMLElement>("[aria-current]") ?? navigation.querySelector("a");
        target?.focus({ preventScroll: true });
      }
    }
  };
  trigger.addEventListener("click", () => {
    drawer.showModal();
    trigger.setAttribute("aria-expanded", "true");
  });
  drawer.querySelector("button")?.addEventListener("click", () => drawer.close());
  drawer.addEventListener("close", () => trigger.setAttribute("aria-expanded", String(drawer.open)));
  drawer.addEventListener("click", event => {
    if (event.target !== drawer) return;
    const rect = drawer.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right) drawer.close();
  });
  compact.addEventListener("change", place);
  place();
}
mountNavigation();

const themeSelect = document.querySelector<HTMLSelectElement>("#theme");
const localeSelect = document.querySelector<HTMLSelectElement>("#lang");
const theme = readAppTheme();
applyAppTheme(root, theme);
let refreshPlaygroundLink = (): void => {};
if (themeSelect) {
  themeSelect.value = theme;
  enhanceDropdown(themeSelect);
  themeSelect.addEventListener("change", () => {
    const chosenTheme = themeSelect.value;
    if (!isAppTheme(chosenTheme)) return;
    applyAppTheme(root, chosenTheme, true);
    saveAppTheme(chosenTheme);
    refreshPlaygroundLink();
  });
}
if (localeSelect) {
  enhanceDropdown(localeSelect);
  localeSelect.addEventListener("change", () => {
    const target = localeSelect.selectedOptions[0]?.dataset.href;
    const locale = PREVIEW_LINK_LOCALES.find((value) => value === localeSelect.value);
    if (!target || !locale || locale === root.lang) return;
    const url = new URL(target, location.href);
    url.search = location.search;
    url.hash = location.hash;
    saveAppLocale(locale);
    location.assign(url);
  });
}

function bindCopy(code: HTMLElement | (() => string) | null, button: HTMLButtonElement | null, status: HTMLElement | null) {
  let request = 0;
  const clear = () => {
    request++;
    if (status) {
      status.textContent = "";
      status.classList.add("sr-only");
    }
  };
  if (code && button && status) {
    button.hidden = false;
    button.addEventListener("click", async () => {
      clear();
      const current = request;
      let message: string | undefined;
      try {
        await navigator.clipboard.writeText(typeof code === "function" ? code() : code.textContent ?? "");
        message = button.dataset.copied;
      } catch {
        message = button.dataset.copyFailed;
      }
      if (current !== request) return;
      status.textContent = message ?? "";
      status.classList.remove("sr-only");
    });
  }
  return clear;
}

function renderSource(code: HTMLElement, language: string, source = code.textContent ?? "") {
  if (isSdkHighlightLanguage(language)) code.innerHTML = highlightSdk(source, language);
  else code.textContent = source;
}

const install = document.querySelector(".install");
if (install) {
  for (const guide of install.querySelectorAll(".install__guide")) {
    for (const code of guide.querySelectorAll<HTMLElement>("pre code")) {
      renderSource(code, code.closest("div[data-install-snippet]")?.parentElement?.querySelector('[data-step="02"]')
        ? guide.id.slice("guide-".length) : "shell");
    }
  }
  const resets = [...install.querySelectorAll("[data-install-snippet]")].map(snippet =>
    bindCopy(snippet.querySelector("code"), snippet.querySelector("button"), snippet.querySelector('[role="status"]')));
  install.addEventListener("change", () => resets.forEach(reset => reset()));
}

const playground = document.querySelector<HTMLElement>("[data-playground]");
if (playground) {
  const operationSelect = playground.querySelector<HTMLSelectElement>("[data-playground-operation]");
  const languageSelect = playground.querySelector<HTMLSelectElement>("[data-playground-language]");
  const exampleSelect = playground.querySelector<HTMLSelectElement>("[data-playground-example]");
  const code = playground.querySelector<HTMLElement>("[data-playground-code]");
  const entrypoint = playground.querySelector<HTMLElement>("[data-playground-entrypoint]");
  const setup = playground.querySelector<HTMLElement>("[data-playground-setup]");
  const previewLink = playground.querySelector<HTMLAnchorElement>("[data-playground-preview]");
  const executionSelect = playground.querySelector<HTMLSelectElement>("[data-playground-execution]");
  const executionField = playground.querySelector<HTMLElement>("[data-playground-execution-field]");
  const records = [...playground.querySelectorAll<HTMLTemplateElement>("template[data-playground-record]")];
  const output = playground.querySelector<HTMLElement>("[data-playground-output]");
  const copyButton = playground.querySelector<HTMLButtonElement>("[data-playground-copy]");
  const copyStatus = playground.querySelector<HTMLElement>("[data-playground-copy-status]");
  let selectedRecord: HTMLTemplateElement | undefined;

  const clearCopy = bindCopy(code, copyButton, copyStatus);

  if (operationSelect && languageSelect && exampleSelect && code && entrypoint && setup && records.length > 0) {
    const selectors = new Map([operationSelect, languageSelect, exampleSelect, executionSelect]
      .filter((select): select is HTMLSelectElement => select !== null)
      .map(select => [select, enhanceDropdown(select)] as const));
    const languageTitles = new Map([...languageSelect.options].map((option) => [option.value, option.textContent ?? option.value]));
    const executionTitles = new Map([...executionSelect?.options ?? []].map((option) => [option.value, option.textContent ?? option.value]));
    const selectOptions = (select: HTMLSelectElement, values: readonly string[], titles: ReadonlyMap<string, string>, selected: string): void => {
      select.replaceChildren(...values.map((value) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = titles.get(value) ?? value;
        option.selected = value === selected;
        return option;
      }));
      selectors.get(select)?.refresh();
    };

    refreshPlaygroundLink = (): void => {
      const record = records.find((item) => item.dataset.operation === operationSelect.value
        && item.dataset.language === languageSelect.value
        && item.dataset.example === exampleSelect.value);
      if (!record) return;
      if (record !== selectedRecord) {
        renderSource(code, languageSelect.value, record.content.querySelector("[data-playground-record-source]")?.textContent ?? "");
        const recipe = record.content.querySelector("[data-playground-record-setup]");
        if (recipe) setup.replaceChildren(...[...recipe.childNodes].map((node) => node.cloneNode(true)));
        for (const command of setup.querySelectorAll<HTMLElement>("[data-sdk-setup] code")) renderSource(command, "shell");
        const result = record.content.querySelector("[data-playground-record-output]");
        if (result && output) output.replaceChildren(...[...result.childNodes].map((node) => node.cloneNode(true)));
        clearCopy();
        if (selectedRecord && matchMedia("(prefers-reduced-motion: no-preference)").matches) {
          for (const panel of [code.parentElement, setup, output]) {
            panel?.animate([{ opacity: .8, translate: "0 .4rem" }, { opacity: 1, translate: "0 0" }],
              { duration: 220, easing: "ease-out" });
          }
        }
        selectedRecord = record;
      }
      entrypoint.textContent = record.dataset.entrypoint ?? "";
      if (!previewLink) return;
      const query = record.dataset.previewQuery;
      if (!query) return;
      const params = new URLSearchParams(query);
      const locale = resolveAppLocale(root.lang);
      const theme = root.dataset.theme;
      params.set("locale", locale);
      params.set("theme", isAppTheme(theme) ? theme : "brand");
      if (executionSelect && executionField) {
        const targets = (record.dataset.executionTargets ?? "").split(" ").filter(Boolean);
        const selection = targets.includes(executionSelect.value) ? executionSelect.value : "";
        if (record.dataset.operation !== executionSelect.dataset.operation) {
          selectOptions(executionSelect, ["", ...targets], executionTitles, selection);
          executionSelect.dataset.operation = record.dataset.operation;
        }
        executionField.hidden = targets.length === 0;
        if (selection) params.set("execution", selection);
        else params.delete("execution");
      }
      previewLink.search = params.toString();
    };

    const refreshChoices = (requestedExample?: string): void => {
      const operation = operationSelect.value;
      const operationRecords = records.filter((record) => record.dataset.operation === operation);
      const allowedLanguages = [...new Set(operationRecords.map((record) => record.dataset.language ?? ""))].filter(Boolean);
      if (!allowedLanguages.includes(languageSelect.value)) languageSelect.value = allowedLanguages[0] ?? "";
      selectOptions(languageSelect, allowedLanguages, languageTitles, languageSelect.value);
      const languageRecords = operationRecords.filter((record) => record.dataset.language === languageSelect.value);
      const allowedExamples = languageRecords.map((record) => record.dataset.example ?? "").filter(Boolean);
      const exampleTitles = new Map(languageRecords.map((record) => [record.dataset.example ?? "", record.dataset.exampleTitle ?? ""]));
      const preferred = requestedExample ?? exampleSelect.value;
      selectOptions(exampleSelect, allowedExamples, exampleTitles,
        allowedExamples.includes(preferred) ? preferred : allowedExamples[0] ?? "");
      refreshPlaygroundLink();
    };

    // Only catalog identifiers survive a reload or a change of interface language.
    const params = new URLSearchParams(location.search);
    const requested = records.find(({ dataset }) =>
      dataset.operation === params.get("operation") && dataset.language === params.get("language")
      && dataset.example === params.get("example"));
    if (requested) {
      operationSelect.value = requested.dataset.operation!;
      languageSelect.value = requested.dataset.language!;
    }
    refreshChoices(requested?.dataset.example);
    const execution = params.get("execution");
    if (requested && executionSelect && execution && [...executionSelect.options].some(({ value }) => value === execution)) {
      executionSelect.value = execution;
      refreshPlaygroundLink();
    }

    selectors.forEach(selector => selector.refresh());

    const onSelectionChange = (event: Event): void => {
      if (event.target === operationSelect || event.target === languageSelect) refreshChoices();
      else refreshPlaygroundLink();
      const url = new URL(location.href);
      const selection = new URLSearchParams(selectedRecord?.dataset.previewQuery);
      if (executionSelect?.value) selection.set("execution", executionSelect.value);
      for (const key of ["operation", "language", "example", "execution"]) {
        const value = selection.get(key);
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      history.replaceState(history.state, "", url);
    };
    for (const select of [operationSelect, languageSelect, exampleSelect, executionSelect]) {
      select?.addEventListener("change", onSelectionChange);
    }
  }
}

function mountPreviewModes(editor: HTMLElement) {
  const reset = bindCopy(
    () => editor.querySelector<HTMLTextAreaElement>(".browser-preview__choice:has(input:checked) textarea")?.value ?? "",
    editor.querySelector("[data-editor-copy]"), editor.querySelector("[data-editor-feedback]"));
  editor.addEventListener("input", reset);
  editor.addEventListener("change", reset);
  const choices = document.querySelectorAll<HTMLInputElement>("[data-playground-mode-choice]");
  const panels = document.querySelectorAll<HTMLElement>("[data-playground-panel]");
  const templates = editor.querySelector<HTMLSelectElement>("[data-browser-preview-template]");
  const show = (mode: string) => {
    if (!choices.length) return;
    for (const choice of choices) choice.checked = choice.value === mode;
    for (const panel of panels) panel.hidden = panel.dataset.playgroundPanel !== mode;
  };
  const select = (mode: string) => {
    show(mode);
    const url = new URL(location.href);
    if (choices.length && mode === "live") url.searchParams.set("mode", mode);
    else url.searchParams.delete("mode");
    if (templates) url.searchParams.set("template", templates.value);
    history.replaceState(history.state, "", url);
  };
  const params = new URLSearchParams(location.search);
  show(params.get("mode") === "live" ? "live" : "sdk");
  for (const choice of choices) choice.addEventListener("change", () => select(choice.value));
  if (templates) {
    const requested = params.get("template");
    if (requested && [...templates.options].some(option => option.value === requested)) {
      templates.value = requested;
      templates.dispatchEvent(new Event("change"));
    }
    enhanceDropdown(templates);
    templates.addEventListener("change", () => select("live"));
  }
}

const browserPreview = document.querySelector<HTMLElement>("[data-browser-preview]");
if (browserPreview) {
  const labels = {
    ready: browserPreview.dataset.ready ?? "",
    updated: browserPreview.dataset.updated ?? "",
    printUnavailable: browserPreview.dataset.printUnavailable ?? "",
    printStarted: browserPreview.dataset.printStarted ?? "",
    tooLong: browserPreview.dataset.tooLong ?? "",
  };
  void import("../../../preview/src/browser/browser-preview.ui.ts")
    .then(({ mountBrowserPreview }) => {
      mountBrowserPreview(browserPreview, labels);
      mountPreviewModes(browserPreview);
    })
    .catch(() => {
      const status = browserPreview.querySelector<HTMLElement>("[data-browser-preview-status]");
      if (status) status.textContent = labels.printUnavailable;
    });
}
