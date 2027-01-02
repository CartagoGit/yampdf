import { mountCodePanels } from "../../../../libs/app-shell/code-panel.ui.ts";
import { mountJsonPanels } from "../../../../libs/app-shell/json-panel.ui.ts";
import { mountNavigation } from "../../../../libs/app-shell/workspace-navigation.ui.ts";
import { highlightJson, highlightSdk, isSdkHighlightLanguage } from "../../../preview/src/client/highlight.ui.ts";
import { enhanceDropdown } from "../../../../libs/app-shell/dropdown.ui.ts";
import { applyAppTheme, isAppTheme, readAppTheme, saveAppLocale, saveAppTheme } from "../../../../libs/app-shell/preferences.service.ts";
import { PREVIEW_LINK_LOCALES, resolveAppLocale } from "../../../../libs/capabilities/preview-link-preferences.constant.ts";

const root = document.documentElement;
mountNavigation();
const benchmarkStudio = document.getElementById("benchmark-studio");
if (benchmarkStudio) mountJsonPanels(benchmarkStudio, ".bench-studio__downloads a[href]", highlightJson);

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

function renderSource(code: HTMLElement, language: string) {
  if (language === "cpp") language = "c";
  const source = code.textContent ?? "";
  if (language === "json") {
    let formatted = source;
    try { formatted = JSON.stringify(JSON.parse(source), null, 2); } catch { /* Preserve malformed reports for inspection. */ }
    code.innerHTML = highlightJson(formatted);
  } else if (isSdkHighlightLanguage(language)) code.innerHTML = highlightSdk(source, language);
}

const actions = document.querySelector<HTMLTemplateElement>("#code-actions");
const panels = actions && mountCodePanels(actions, renderSource);
const install = document.querySelector(".install");
if (install && panels) install.addEventListener("change", () => panels.clear(install));
if (panels && benchmarkStudio && !benchmarkStudio.dataset.ready) {
  const observer = new MutationObserver(() => {
    observer.disconnect();
    panels.enhance(benchmarkStudio);
  });
  observer.observe(benchmarkStudio, { attributes: true, attributeFilter: ["data-ready"] });
}

const playground = document.querySelector<HTMLElement>("[data-playground]");
if (playground) {
  const operationSelect = playground.querySelector<HTMLSelectElement>("[data-playground-operation]");
  const languageSelect = playground.querySelector<HTMLSelectElement>("[data-playground-language]");
  const exampleSelect = playground.querySelector<HTMLSelectElement>("[data-playground-example]");
  const code = playground.querySelector<HTMLElement>("[data-playground-code]");
  const entrypoint = playground.querySelector<HTMLElement>("[data-playground-entrypoint]");
  const setup = playground.querySelector<HTMLElement>("[data-playground-setup]");
  const guide = playground.querySelector<HTMLElement>("[data-playground-guide]");
  const studioLink = playground.querySelector<HTMLAnchorElement>("[data-studio-link]");
  const previewLink = playground.querySelector<HTMLAnchorElement>("[data-playground-preview]");
  const executionSelect = playground.querySelector<HTMLSelectElement>("[data-playground-execution]");
  const executionField = playground.querySelector<HTMLElement>("[data-playground-execution-field]");
  const records = [...playground.querySelectorAll<HTMLTemplateElement>("template[data-playground-record]")];
  const output = playground.querySelector<HTMLElement>("[data-playground-output]");
  const resultStatus = playground.querySelector<HTMLElement>("[data-playground-status]");
  let selectedRecord: HTMLTemplateElement | undefined;

  if (operationSelect && languageSelect && exampleSelect && code && entrypoint && setup && guide && records.length > 0) {
    const selectors = new Map([operationSelect, languageSelect, exampleSelect, executionSelect]
      .filter((select): select is HTMLSelectElement => select !== null)
      .map(select => [select, enhanceDropdown(select)] as const));
    const icons = new Map([...languageSelect.options, ...executionSelect?.options ?? []]
      .map(option => [option.value, option.dataset.iconSrc]));
    const languageTitles = new Map([...languageSelect.options].map((option) => [option.value, option.textContent ?? option.value]));
    const executionTitles = new Map([...executionSelect?.options ?? []].map((option) => [option.value, option.textContent ?? option.value]));
    const selectOptions = (select: HTMLSelectElement, values: readonly string[], titles: ReadonlyMap<string, string>, selected: string): void => {
      select.replaceChildren(...values.map((value) => {
        const option = document.createElement("option");
        option.value = value;
        const icon = select === exampleSelect ? undefined : icons.get(value);
        if (icon) option.dataset.iconSrc = icon;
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
        panels?.refresh(code, languageSelect.value, record.content.querySelector("[data-playground-record-source]")?.textContent ?? "");
        for (const [slot, destination] of [["setup", setup], ["guide", guide], ["output", output]] as const) {
          const content = record.content.querySelector(`[data-playground-record-${slot}]`);
          if (!content || !destination) continue;
          destination.replaceChildren(...[...content.childNodes].map(node => node.cloneNode(true)));
          panels?.enhance(destination);
        }
        if (selectedRecord && matchMedia("(prefers-reduced-motion: no-preference)").matches) {
          for (const panel of [code.parentElement, setup, guide, output]) {
            panel?.animate([{ opacity: .8, translate: "0 .4rem" }, { opacity: 1, translate: "0 0" }],
              { duration: 220, easing: "ease-out" });
          }
        }
        if (selectedRecord && resultStatus) {
          resultStatus.textContent = [languageSelect, exampleSelect]
            .map(select => select.selectedOptions[0]?.textContent).join(" · ");
        }
        selectedRecord = record;
      }
      entrypoint.textContent = record.dataset.entrypoint ?? "";
      const design = record.dataset.design;
      if (studioLink) studioLink.search = design ? new URLSearchParams({ template: design }).toString() : "";
      if (!previewLink) return;
      const handoff = previewLink.closest<HTMLElement>(".playground__handoff");
      const hint = document.querySelector<HTMLElement>("#playgroundPreviewHint");
      const query = record.dataset.previewQuery;
      const hideHandoff = Boolean(design) || !query;
      if (handoff) handoff.hidden = hideHandoff;
      if (hint) hint.hidden = hideHandoff;
      if (hideHandoff) {
        previewLink.removeAttribute("href");
        if (executionField) executionField.hidden = true;
        return;
      }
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
      const destination = new URL(previewLink.dataset.playgroundPreview!);
      destination.search = params.toString();
      previewLink.href = destination.href;
    };

    const refreshChoices = (requestedExample?: string): void => {
      selectors.get(operationSelect)?.refresh();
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
      else {
        if (event.target === exampleSelect || event.target === executionSelect) selectors.get(event.target as HTMLSelectElement)?.refresh();
        refreshPlaygroundLink();
      }
      const url = new URL(location.href);
      const selection = new URLSearchParams({
        operation: operationSelect.value, language: languageSelect.value, example: exampleSelect.value,
      });
      if (selectedRecord?.dataset.previewQuery && !selectedRecord.dataset.design && executionSelect?.value) selection.set("execution", executionSelect.value);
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

const studioLink = document.querySelector<HTMLAnchorElement>("[data-studio-link]");
if (studioLink && new URLSearchParams(location.search).get("mode") === "live") {
  const target = new URL(studioLink.href);
  target.search = location.search;
  target.searchParams.delete("mode");
  location.replace(target);
}
