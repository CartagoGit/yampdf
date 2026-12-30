/** @jsx h */
/** @jsxFrag Fragment */
import { sdkSetupRows, type SdkExampleSetup } from "../../../../libs/capabilities/sdk-source.registry.ts";
import { AppPanel } from "../../../../libs/app-shell/app-panel.component.tsx";
import { AppSelect } from "../../../../libs/app-shell/app-select.component.tsx";
import { AppActionButton, AppActionLink } from "../../../../libs/app-shell/app-action.component.tsx";
import { Fragment, h } from "preact";
import { Reader } from "./reader.component";
import { SiteLayout } from "./site-layout.component";
import { operationTitle } from "../../../../libs/app-shell/operation-titles.constant.ts";
import { copy, type Locale } from "../i18n/site.constant";
import { localPreviewHref } from "../../../../libs/app-shell/navigation.service.ts";
import { BROWSER_PREVIEW_COPY } from "./browser-preview-copy.constant.ts";
import { BROWSER_PREVIEW_SAMPLES, BROWSER_PREVIEW_TEMPLATE } from "../../../preview/src/browser/browser-preview.model.ts";

export type PlaygroundResult = {
  sdkVersion: string;
  runtime: string;
} & (
  { kind: "pdf"; pdf: string; thumbnail: string }
  | { kind: "json"; report: string }
);

export interface PlaygroundExample {
  operation: string;
  operationTitle: string;
  language: string;
  languageTitle: string;
  example: string;
  exampleTitle?: string;
  entrypoint: string;
  setup: SdkExampleSetup;
  source: string;
  previewQuery: string;
  executionTargets: readonly { id: string; title: string }[];
  result?: PlaygroundResult;
}

function PlaygroundExampleSetup({ setup, locale }: { setup: SdkExampleSetup; locale: Locale }) {
  const rows = sdkSetupRows(setup, copy[locale].playgroundSetupLabels);
  if (!rows.length) return <span>—</span>;
  return <ol>{rows.map((row) => <li key={`${row.kind}:${row.label}`} data-sdk-setup={row.kind}>
    {row.url ? <a href={row.url}>{row.label}</a> : row.label}
    {row.code && <> <code>{row.code}</code></>}
  </li>)}</ol>;
}

function PlaygroundExampleOutput({ example, locale }: { example: PlaygroundExample; locale: Locale }) {
  const t = copy[locale];
  const result = example.result;
  if (!result) return <p class="playground__empty">{t.playgroundNoResult}</p>;

  return (
    <div class="playground__verified" data-playground-verified>
      <p class="playground__provenance">{example.languageTitle} SDK {result.sdkVersion} · {result.runtime}</p>
      {result.kind === "pdf" ? (
        <>
          <figure class="playground__thumbnail">
            <img src={result.thumbnail} alt={t.playgroundThumbnail} loading="lazy" decoding="async" data-playground-thumbnail />
          </figure>
          <div class="playground__result-actions">
            <AppActionLink href={result.pdf} data-playground-open-pdf target="_blank" rel="noreferrer">{t.playgroundOpenPdf}</AppActionLink>
            <a class="playground__download" href={result.pdf} download>{t.playgroundDownloadPdf}</a>
          </div>
        </>
      ) : <pre><code data-playground-report>{result.report}</code></pre>}
    </div>
  );
}

export function PlaygroundPage({
  locale,
  base,
  routePath,
  examples,
  localStudio = false,
}: {
  localStudio?: boolean;
  locale: Locale;
  base: string;
  routePath: string;
  examples: readonly PlaygroundExample[];
}) {
  const t = copy[locale];
  const browserPreview = BROWSER_PREVIEW_COPY[locale];
  const initial = examples[0];
  if (!initial) throw new Error("The SDK catalog has no generated playground examples");
  const title = (id: string, fallback: string) => operationTitle(locale, id, fallback);
  const initialQuery = new URLSearchParams(initial.previewQuery);
  initialQuery.set("locale", locale);
  const operations = [...new Map(examples.map((example) => [example.operation, title(example.operation, example.operationTitle)])).entries()];
  const languages = [...new Map(examples.map((example) => [example.language, example.languageTitle])).entries()];
  const executionTitles = [...new Map(examples.flatMap(({ executionTargets }) => executionTargets.map(({ id, title }) => [id, title] as const))).entries()];
  const selectedExamples = examples.filter((example) => example.operation === initial.operation && example.language === initial.language);

  return (
    <SiteLayout locale={locale} base={base} routePath={routePath} title={`YamPdf · ${t.navPlayground}`}>
      <section class="playground" data-playground>
        <div class="playground__mast">
          <h1>{browserPreview.sdkExamples}</h1>
        <fieldset class="playground__mode" data-playground-mode aria-label={browserPreview.modeLabel}>
          <legend class="sr-only">{browserPreview.modeLabel}</legend>
          <label><input type="radio" name="playground-mode" value="sdk" checked data-playground-mode-choice="sdk" />{browserPreview.sdkExamples}</label>
          <label><input type="radio" name="playground-mode" value="live" data-playground-mode-choice="live" />{browserPreview.liveEditor}</label>
        </fieldset>
          <Reader locale={locale} base={base} />
        </div>
        <div class="playground__mode-panel" data-playground-panel="sdk">
        <p class="eyebrow">{t.playgroundEyebrow}</p>
        <h2>{t.playgroundTitle}</h2>
        <p class="lede">{t.playgroundIntro}</p>
        <div class="playground__controls">
          <label>
            <span>{t.playgroundOperation}</span>
            <AppSelect data-playground-operation>
              {operations.map(([id, title]) => <option value={id} selected={id === initial.operation}>{title}</option>)}
            </AppSelect>
          </label>
          <label>
            <span>{t.playgroundLanguage}</span>
            <AppSelect data-playground-language>
              {languages.map(([id, title]) => <option value={id} selected={id === initial.language}>{title}</option>)}
            </AppSelect>
          </label>
          <label>
            <span>{t.playgroundExample}</span>
            <AppSelect data-playground-example>
              {selectedExamples.map((example) => <option value={example.example}>{title(example.example, example.exampleTitle ?? example.example)}</option>)}
            </AppSelect>
          </label>
        </div>
        <div class="playground__panels">
          <AppPanel className="playground__source" aria-labelledby="playground-source-title">
            <div class="playground__panel-heading">
              <h2 id="playground-source-title">{t.playgroundSource}</h2>
              <AppActionButton type="button" className="playground__copy" data-playground-copy data-copied={t.playgroundCopied} data-copy-failed={t.playgroundCopyFailed} hidden>{t.playgroundCopy}</AppActionButton>
            </div>
            <p><strong>{t.playgroundEntrypoint}:</strong> <code data-playground-entrypoint>{initial.entrypoint}</code></p>
            <div><strong>{t.playgroundSetup}</strong>
              <div data-playground-setup><PlaygroundExampleSetup setup={initial.setup} locale={locale} /></div>
            </div>
            <pre><code data-playground-code>{initial.source}</code></pre>
            <p class="sr-only" role="status" data-playground-copy-status />
          </AppPanel>
          <AppPanel className="playground__result" aria-labelledby="playground-result-title">
            <div class="playground__panel-heading">
              <h2 id="playground-result-title">{t.playgroundResult}</h2>
            </div>
            <div data-playground-output aria-live="polite">
              <PlaygroundExampleOutput example={initial} locale={locale} />
            </div>
          </AppPanel>
        </div>
        <p class="playground__truth">{t.playgroundNotExecuted}</p>
        {localStudio && <>
        <div class="playground__handoff">
          <label hidden data-playground-execution-field>
            <span>{t.playgroundExecution}</span>
            <AppSelect data-playground-execution aria-describedby="playgroundPreviewHint">
              <option value="">{t.playgroundExecutionDefault}</option>
              {executionTitles.map(([id, title]) => <option value={id}>{title}</option>)}
            </AppSelect>
          </label>
          <AppActionLink data-playground-preview href={localPreviewHref(initialQuery)} target="_blank" rel="noreferrer">{t.playgroundOpenPreview}</AppActionLink>
        </div>
        <p class="playground__hint" id="playgroundPreviewHint">{t.playgroundPreviewHint}</p>
        </>}
        </div>
        <BrowserEditor locale={locale} />
        {examples.map((example) => (
          <template
            data-playground-record
            data-operation={example.operation}
            data-language={example.language}
            data-example={example.example}
            data-example-title={title(example.example, example.exampleTitle ?? example.example)}
            data-entrypoint={example.entrypoint}
            data-preview-query={example.previewQuery}
            data-execution-targets={localStudio ? example.executionTargets.map(({ id }) => id).join(" ") : undefined}
          >
            <code data-playground-record-source>{example.source}</code>
            <div data-playground-record-setup><PlaygroundExampleSetup setup={example.setup} locale={locale} /></div>
            <div data-playground-record-output><PlaygroundExampleOutput example={example} locale={locale} /></div>
          </template>
        ))}
      </section>
    </SiteLayout>
  );
}

export function PreviewPage({ locale, base, routePath }: { locale: Locale; base: string; routePath: string }) {
  const title = copy[locale].navPlayground;
  return (
    <SiteLayout locale={locale} base={base} routePath={routePath} title={`YamPdf · ${title}`}>
      <section class="playground">
        <div class="playground__mast">
          <h1>{title}</h1>
          <Reader locale={locale} base={base} />
        </div>
        <BrowserEditor locale={locale} standalone />
      </section>
    </SiteLayout>
  );
}

function BrowserEditor({ locale, standalone = false }: { locale: Locale; standalone?: boolean }) {
  const t = copy[locale];
  const browserPreview = BROWSER_PREVIEW_COPY[locale];
  return (
    <section class="browser-preview playground__mode-panel" data-playground-panel={standalone ? undefined : "live"} hidden={!standalone} data-browser-preview
      data-ready={browserPreview.ready}
      data-updated={browserPreview.updated}
      data-print-unavailable={browserPreview.printUnavailable}
      data-print-started={browserPreview.printStarted}
      data-too-long={browserPreview.tooLong}>
      <div class="browser-preview__toolbar">
      <details class="browser-preview__heading">
        <summary>{browserPreview.title}</summary>
        <p>{browserPreview.description}</p>
        <p>{browserPreview.staticNote}</p>
      </details>
      <label class="browser-preview__template">
        <span>{browserPreview.templateLabel}</span>
        <select data-browser-preview-template>
          {BROWSER_PREVIEW_SAMPLES.map((sample) => <option value={sample.id} selected={sample.id === BROWSER_PREVIEW_TEMPLATE.id}>{sample.name[locale]}</option>)}
        </select>
      </label>
      </div>
      <div class="browser-preview__workspace">
        <AppPanel className="browser-preview__editors">
          <div class="browser-preview__tabs">
            {(["html", "css"] as const).map((field) => (
              <div class="browser-preview__choice" key={field}>
                <input type="radio" class="sr-only" name="editor" id={`edit-${field}`} checked={field === "html"} />
                <label htmlFor={`edit-${field}`}>{field.toUpperCase()}</label>
                <div class="browser-preview__field">
                  <pre aria-hidden="true"><code /></pre>
                  <textarea aria-label={field === "html" ? browserPreview.htmlLabel : browserPreview.cssLabel}
                    data-browser-preview-html={field === "html" || undefined} data-browser-preview-css={field === "css" || undefined}
                    wrap="off" maxLength={16_000} spellcheck={false}>{BROWSER_PREVIEW_TEMPLATE[field]}</textarea>
                </div>
              </div>
            ))}
            <AppActionButton type="button" data-editor-copy hidden data-copied={t.playgroundCopied}
              data-copy-failed={t.playgroundCopyFailed}>{t.playgroundCopy}</AppActionButton>
          </div>
          <div class="browser-preview__actions">
            <span class="sr-only" data-editor-feedback role="status" />
            <AppActionButton type="button" data-browser-preview-print disabled>{browserPreview.print}</AppActionButton>
            <p class="browser-preview__status" data-browser-preview-status role="status" aria-live="polite" />
          </div>
        </AppPanel>
        <AppPanel className="browser-preview__result">
          <iframe class="browser-preview__frame" data-browser-preview-frame title={browserPreview.frameTitle}
            sandbox="allow-same-origin allow-modals" referrerPolicy="no-referrer" />
        </AppPanel>
      </div>
    </section>
  );
}
