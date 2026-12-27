import { localPreviewHref } from "../../../../libs/app-shell/navigation.service.ts";
import { enhanceDropdown } from "../../../../libs/app-shell/dropdown.ui.ts";
import { applyAppTheme, isAppTheme, readAppTheme, saveAppLocale, saveAppTheme } from "../../../../libs/app-shell/preferences.service.ts";
import { PREVIEW_LINK_LOCALES } from "../../../../libs/capabilities/preview-link.model.ts";

const root = document.documentElement;
const themeSelect = document.querySelector<HTMLSelectElement>("#theme");
const localeSelect = document.querySelector<HTMLSelectElement>("#lang");
const theme = readAppTheme();
applyAppTheme(root, theme);
const localPreview = document.querySelector<HTMLAnchorElement>("[data-local-preview]");
const refreshLocalPreviewLink = () => {
  if (!localPreview) return;
  const locale = root.lang === "es" ? "es" : "en";
  const appliedTheme = root.dataset.theme;
  localPreview.href = localPreviewHref(new URLSearchParams({ locale, theme: isAppTheme(appliedTheme) ? appliedTheme : "brand" }));
};
refreshLocalPreviewLink();
let refreshPlaygroundLink = (): void => {};
if (themeSelect) {
  themeSelect.value = theme;
  enhanceDropdown(themeSelect);
  themeSelect.addEventListener("change", () => {
    const chosenTheme = themeSelect.value;
    if (!isAppTheme(chosenTheme)) return;
    applyAppTheme(root, chosenTheme, true);
    saveAppTheme(chosenTheme);
    refreshLocalPreviewLink();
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
  let selectedRecord = records[0];

  if (code && copyButton && copyStatus) {
    copyButton.hidden = false;
    copyButton.addEventListener("click", async () => {
      const record = selectedRecord;
      let message: string | undefined;
      try {
        await navigator.clipboard.writeText(code.textContent ?? "");
        message = copyButton.dataset.copied;
      } catch {
        message = copyButton.dataset.copyFailed;
      }
      if (record !== selectedRecord) return;
      copyStatus.textContent = message ?? "";
      copyStatus.classList.remove("sr-only");
    });
  }

  if (operationSelect && languageSelect && exampleSelect && code && entrypoint && setup && previewLink && records.length > 0) {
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
    };

    refreshPlaygroundLink = (): void => {
      const record = records.find((item) => item.dataset.operation === operationSelect.value
        && item.dataset.language === languageSelect.value
        && item.dataset.example === exampleSelect.value);
      if (!record) return;
      if (record !== selectedRecord) {
        code.textContent = record.content.querySelector("[data-playground-record-source]")?.textContent ?? "";
        const recipe = record.content.querySelector("[data-playground-record-setup]");
        if (recipe) setup.replaceChildren(...[...recipe.childNodes].map((node) => node.cloneNode(true)));
        const result = record.content.querySelector("[data-playground-record-output]");
        if (result && output) output.replaceChildren(...[...result.childNodes].map((node) => node.cloneNode(true)));
        if (copyStatus) {
          copyStatus.textContent = "";
          copyStatus.classList.add("sr-only");
        }
        selectedRecord = record;
      }
      entrypoint.textContent = record.dataset.entrypoint ?? "";
      const query = record.dataset.previewQuery;
      if (!query) return;
      const params = new URLSearchParams(query);
      const locale = root.lang === "es" ? "es" : "en";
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
      previewLink.href = localPreviewHref(params);
    };

    const refreshChoices = (): void => {
      const operation = operationSelect.value;
      const operationRecords = records.filter((record) => record.dataset.operation === operation);
      const allowedLanguages = [...new Set(operationRecords.map((record) => record.dataset.language ?? ""))].filter(Boolean);
      if (!allowedLanguages.includes(languageSelect.value)) languageSelect.value = allowedLanguages[0] ?? "";
      selectOptions(languageSelect, allowedLanguages, languageTitles, languageSelect.value);
      const languageRecords = operationRecords.filter((record) => record.dataset.language === languageSelect.value);
      const allowedExamples = languageRecords.map((record) => record.dataset.example ?? "").filter(Boolean);
      const exampleTitles = new Map(languageRecords.map((record) => [record.dataset.example ?? "", record.dataset.exampleTitle ?? ""]));
      if (!allowedExamples.includes(exampleSelect.value)) exampleSelect.value = allowedExamples[0] ?? "";
      selectOptions(exampleSelect, allowedExamples, exampleTitles, exampleSelect.value);
      refreshPlaygroundLink();
    };

    operationSelect.addEventListener("change", refreshChoices);
    languageSelect.addEventListener("change", refreshChoices);
    exampleSelect.addEventListener("change", refreshPlaygroundLink);
    executionSelect?.addEventListener("change", refreshPlaygroundLink);
    refreshChoices();
  }
}
