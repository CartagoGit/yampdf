import { PREVIEW_LINK_THEMES } from "../../../../libs/capabilities/preview-link.model.ts";

const root = document.documentElement;
const key = "yampdf-docs-theme";
const isPreviewTheme = (value: string | null | undefined): value is (typeof PREVIEW_LINK_THEMES)[number] =>
  typeof value === "string" && PREVIEW_LINK_THEMES.some((theme) => theme === value);
const stored = window.localStorage.getItem(key);
if (isPreviewTheme(stored))
  root.dataset.theme = stored;
let refreshPlaygroundLink = (): void => {};
document
  .querySelectorAll<HTMLButtonElement>("button[data-theme]")
  .forEach((button) =>
    button.addEventListener("click", () => {
      const theme = button.dataset.theme;
      if (!isPreviewTheme(theme)) return;
      root.dataset.theme = theme;
      window.localStorage.setItem(key, theme);
      refreshPlaygroundLink();
    }),
  );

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
        const result = record.content.querySelector("[data-playground-record-output]");
        if (result && output) output.replaceChildren(...[...result.childNodes].map((node) => node.cloneNode(true)));
        if (copyStatus) {
          copyStatus.textContent = "";
          copyStatus.classList.add("sr-only");
        }
        selectedRecord = record;
      }
      entrypoint.textContent = record.dataset.entrypoint ?? "";
      setup.textContent = record.dataset.setup || "—";
      const query = record.dataset.previewQuery;
      if (!query) return;
      const params = new URLSearchParams(query.startsWith("?") ? query.slice(1) : query);
      const locale = root.lang === "es" ? "es" : "en";
      const theme = root.dataset.theme;
      params.set("locale", locale);
      params.set("theme", isPreviewTheme(theme) ? theme : "brand");
      if (executionSelect && executionField) {
        const targets = (record.dataset.executionTargets ?? "").split(" ").filter(Boolean);
        const selection = targets.includes(executionSelect.value) ? executionSelect.value : "";
        if (record.dataset.operation !== executionSelect.dataset.operation) {
          selectOptions(executionSelect, ["", ...targets], executionTitles, selection);
          executionSelect.dataset.operation = record.dataset.operation;
        }
        executionField.hidden = targets.length === 0;
        if (selection) params.set("execution", selection);
      }
      const origin = playground.dataset.previewOrigin;
      if (origin === "http://127.0.0.1:4780/") previewLink.href = `${origin}?${params.toString()}`;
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
