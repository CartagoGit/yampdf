/** @jsx h */
/** @jsxFrag Fragment */
import { sdkSetupRows, type SdkExampleSetup } from "../../../../libs/capabilities/sdk-source.registry.ts";
import { AppPanel } from "../../../../libs/app-shell/app-panel.component.tsx";
import { AppSelect } from "../../../../libs/app-shell/app-select.component.tsx";
import { AppActionLink } from "../../../../libs/app-shell/app-action.component.tsx";
import { languageIconHref } from "../../../../libs/app-shell/language-icons.constant.ts";
import { Fragment, h } from "preact";
import { Reader } from "./reader.component";
import { SiteLayout } from "./site-layout.component";
import { operationTitle } from "../../../../libs/app-shell/operation-titles.constant.ts";
import { copy, type Locale } from "../i18n/site.constant";
import { DOCS_PAGES, docsHref, localPreviewHref } from "../../../../libs/app-shell/navigation.service.ts";
import { BROWSER_PREVIEW_COPY } from "./browser-preview-copy.constant.ts";
import { getExampleGuide } from "../i18n/example-guide.constant.ts";

export type PlaygroundResult = {
  sdkVersion: string;
  runtime: string;
} & (
  { kind: "pdf"; pdf: string; thumbnail: string; secondPart?: string }
  | { kind: "json"; report: string }
);

export interface PlaygroundExample {
  operation: string;
  operationTitle: string;
  language: string;
  languageTitle: string;
  example: string;
  exampleTitle?: string;
  design?: { id: string; name: Partial<Record<Locale, string>> };
  entrypoint: string;
  setup: SdkExampleSetup;
  inputs?: readonly { name: string; file: string }[];
  source: string;
  previewQuery: string;
  executionTargets: readonly { id: string; title: string }[];
  result?: PlaygroundResult;
}

const inputInstructions = {
  en: "Save these files in the directory where you run the program.",
  es: "Guarda estos archivos en la carpeta desde la que ejecutas el programa.",
  fr: "Enregistrez ces fichiers dans le dossier depuis lequel vous exécutez le programme.",
  pt: "Guarde estes ficheiros na pasta onde executa o programa.",
} satisfies Record<Locale, string>;

function PlaygroundExampleSetup({ example, locale }: { example: PlaygroundExample; locale: Locale }) {
  const { setup, inputs = [] } = example;
  const rows = sdkSetupRows(setup, copy[locale].playgroundSetupLabels);
  if (!rows.length && !inputs.length) return <span>—</span>;
  return <ol>{rows.map((row) => <li key={`${row.kind}:${row.label}`} data-sdk-setup={row.kind}>
    {row.url ? <a href={row.url}>{row.label}</a> : row.label}
    {row.code && <div data-code-language="shell" data-code-label={row.label}><code>{row.code}</code></div>}
  </li>)}{inputs.length > 0 && <li data-sdk-setup="inputs">
    {inputInstructions[locale]}
    {inputs.map(({ name, file }) => <Fragment key={name}> <a href={file} download={name}>{name}</a></Fragment>)}
  </li>}</ol>;
}

function PlaygroundExampleGuide({ example, locale }: { example: PlaygroundExample; locale: Locale }) {
  const guide = getExampleGuide(locale, example.operation, example.example, example.language);
  return <div>
    <p data-playground-guide-goal>{guide.goal}</p>
    <ol data-playground-guide-steps>{guide.steps.map((step) => <li>{step}</li>)}</ol>
    <p class="playground__sdk-tip" data-playground-sdk-tip>{guide.sdkTip}</p>
  </div>;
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
            <a class="playground__download" href={result.pdf} download>{t.playgroundDownloadPdf}{result.secondPart ? " 1" : ""}</a>
            {result.secondPart && <a class="playground__download" href={result.secondPart} download>{t.playgroundDownloadPdf} 2</a>}
          </div>
        </>
      ) : <div data-code-language="json" data-code-label={t.playgroundResult}><pre><code data-playground-report>{result.report}</code></pre></div>}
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
  const hideHandoff = Boolean(initial.design) || !initial.previewQuery;
  const initialQuery = new URLSearchParams(initial.previewQuery);
  initialQuery.set("locale", locale);
  const operations = [...new Map(examples.map((example) => [example.operation, title(example.operation, example.operationTitle)])).entries()];
  const languages = [...new Map(examples.map((example) => [example.language, example.languageTitle])).entries()];
  const executionTitles = [...new Map(examples.flatMap(({ executionTargets }) => executionTargets.map(({ id, title }) => [id, title] as const))).entries()];
  const selectedExamples = examples.filter((example) => example.operation === initial.operation && example.language === initial.language);

  return (
    <SiteLayout locale={locale} base={base} routePath={routePath} title={`YamPdf · ${t.navPlayground}`}>
      <section class="playground" data-playground>
        <header class="playground__mast">
          <div class="playground__intro">
            <h1>{browserPreview.sdkExamples}</h1>
            <p class="lede">{t.playgroundIntro}</p>
          </div>
          <div class="playground__actions">
            <AppActionLink data-studio-link href={docsHref(base, locale, DOCS_PAGES.preview)}>{browserPreview.liveEditor}</AppActionLink>
            <Reader locale={locale} base={base} />
          </div>
        </header>
        <div class="playground__mode-panel" data-playground-panel="sdk">
        <div class="playground__controls" role="group" aria-label={t.playgroundTitle}>
          <label>
            <span>{t.playgroundOperation}</span>
            <AppSelect data-playground-operation>
              {operations.map(([id, title]) => <option value={id} selected={id === initial.operation}>{title}</option>)}
            </AppSelect>
          </label>
          <label>
            <span>{t.playgroundLanguage}</span>
            <AppSelect data-playground-language>
              {languages.map(([id, title]) => <option value={id} selected={id === initial.language} data-icon-src={languageIconHref(base, id)}>{title}</option>)}
            </AppSelect>
          </label>
          <label>
            <span>{t.playgroundExample}</span>
            <AppSelect data-playground-example>
              {selectedExamples.map((example) => <option value={example.example}>{example.design?.name[locale] ?? title(example.example, example.exampleTitle ?? example.example)}</option>)}
            </AppSelect>
          </label>
        </div>
        <div class="playground__panels">
          <AppPanel className="playground__setup">
            <h2>{t.playgroundSetup}</h2>
            <div data-playground-setup><PlaygroundExampleSetup example={initial} locale={locale} /></div>
          </AppPanel>
          <AppPanel className="playground__guide">
            <h2>{t.playgroundGuide}</h2>
            <div data-playground-guide><PlaygroundExampleGuide example={initial} locale={locale} /></div>
          </AppPanel>
          <AppPanel className="playground__source" aria-labelledby="playground-source-title">
            <div class="playground__panel-heading">
              <h2 id="playground-source-title">{t.playgroundSource}</h2>
            </div>
            <p><strong>{t.playgroundEntrypoint}:</strong> <code data-playground-entrypoint>{initial.entrypoint}</code></p>
            <div data-code-language={initial.language} data-code-label={t.playgroundSource}>
              <pre><code data-playground-code>{initial.source}</code></pre>
            </div>
          </AppPanel>
          <AppPanel className="playground__result" aria-labelledby="playground-result-title">
            <div class="playground__panel-heading">
              <h2 id="playground-result-title">{t.playgroundResult}</h2>
            </div>
            <span class="sr-only" data-playground-status role="status" aria-atomic="true" />
            <div data-playground-output>
              <PlaygroundExampleOutput example={initial} locale={locale} />
            </div>
          </AppPanel>
        </div>
        <p class="playground__truth"><span class="eyebrow">{t.playgroundEyebrow}</span> {t.playgroundNotExecuted}</p>
        {localStudio && <>
        <div class="playground__handoff" hidden={hideHandoff}>
          <label hidden data-playground-execution-field>
            <span>{t.playgroundExecution}</span>
            <AppSelect data-playground-execution aria-describedby="playgroundPreviewHint">
              <option value="">{t.playgroundExecutionDefault}</option>
              {executionTitles.map(([id, title]) => <option value={id} data-icon-src={languageIconHref(base, id)}>{title}</option>)}
            </AppSelect>
          </label>
          <AppActionLink data-playground-preview={localPreviewHref("")} href={hideHandoff ? undefined : localPreviewHref(initialQuery)} target="_blank" rel="noreferrer">{t.playgroundOpenPreview}</AppActionLink>
        </div>
        <p class="playground__hint" id="playgroundPreviewHint" hidden={hideHandoff}>{t.playgroundPreviewHint}</p>
        </>}
        </div>
        {examples.map((example) => (
          <template
            data-playground-record
            data-operation={example.operation}
            data-language={example.language}
            data-example={example.example}
            data-example-title={example.design?.name[locale] ?? title(example.example, example.exampleTitle ?? example.example)}
            data-entrypoint={example.entrypoint}
            data-preview-query={example.previewQuery}
            data-design={example.design?.id}
            data-execution-targets={localStudio ? example.executionTargets.map(({ id }) => id).join(" ") : undefined}
          >
            <code data-playground-record-source>{example.source}</code>
            <div data-playground-record-setup><PlaygroundExampleSetup example={example} locale={locale} /></div>
            <div data-playground-record-guide><PlaygroundExampleGuide example={example} locale={locale} /></div>
            <div data-playground-record-output><PlaygroundExampleOutput example={example} locale={locale} /></div>
          </template>
        ))}
      </section>
    </SiteLayout>
  );
}

export function PreviewPage({ locale, base, routePath }: { locale: Locale; base: string; routePath: string }) {
  const title = copy[locale].navPlayground;
  return <SiteLayout locale={locale} base={base} routePath={routePath} title={`YamPdf · ${title}`} studio>{null}</SiteLayout>;
}
