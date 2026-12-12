/** @jsx h */
import { h } from "preact";
import { SiteLayout } from "./site-layout.component";
import { copy, type Locale } from "../i18n/site.constant";

export interface PlaygroundExample {
  operation: string;
  operationTitle: string;
  language: string;
  languageTitle: string;
  example: string;
  entrypoint: string;
  setup: readonly string[];
  source: string;
  previewQuery: string;
}

export function PlaygroundPage({
  locale,
  base,
  routePath,
  examples,
}: {
  locale: Locale;
  base: string;
  routePath: string;
  examples: readonly PlaygroundExample[];
}) {
  const t = copy[locale];
  const initial = examples[0];
  if (!initial) throw new Error("The SDK catalog has no generated playground examples");
  const operations = [...new Map(examples.map((example) => [example.operation, example.operationTitle])).entries()];
  const languages = [...new Map(examples.map((example) => [example.language, example.languageTitle])).entries()];
  const selectedExamples = examples.filter((example) => example.operation === initial.operation && example.language === initial.language);

  return (
    <SiteLayout locale={locale} base={base} routePath={routePath} title={`YamPdf · ${t.navPlayground}`}>
      <section class="page-heading">
        <p class="eyebrow">{t.playgroundEyebrow}</p>
        <h1>{t.playgroundTitle}</h1>
        <p class="lede">{t.playgroundIntro}</p>
      </section>
      <section class="playground" data-playground data-preview-origin="http://127.0.0.1:4780/">
        <p class="playground__hint">{t.playgroundRuntimeHint}</p>
        <div class="playground__controls">
          <label>
            <span>{t.playgroundOperation}</span>
            <select data-playground-operation>
              {operations.map(([id, title]) => <option value={id} selected={id === initial.operation}>{title}</option>)}
            </select>
          </label>
          <label>
            <span>{t.playgroundLanguage}</span>
            <select data-playground-language>
              {languages.map(([id, title]) => <option value={id} selected={id === initial.language}>{title}</option>)}
            </select>
          </label>
          <label>
            <span>{t.playgroundExample}</span>
            <select data-playground-example>
              {selectedExamples.map((example) => <option value={example.example}>{example.example}</option>)}
            </select>
          </label>
        </div>
        <div class="playground__source">
          <p><strong>{t.playgroundEntrypoint}:</strong> <code data-playground-entrypoint>{initial.entrypoint}</code></p>
          <p><strong>{t.playgroundSetup}:</strong> <code data-playground-setup>{initial.setup.join(" · ") || "—"}</code></p>
          <h2>{t.playgroundSource}</h2>
          <pre><code data-playground-code>{initial.source}</code></pre>
          {examples.map((example) => (
            <template
              data-playground-record
              data-operation={example.operation}
              data-language={example.language}
              data-example={example.example}
              data-entrypoint={example.entrypoint}
              data-setup={example.setup.join(" · ")}
              data-preview-query={example.previewQuery}
            >{example.source}</template>
          ))}
        </div>
        <p class="playground__truth">{t.playgroundNotExecuted}</p>
        <p><a class="button" data-playground-preview href={`http://127.0.0.1:4780/${initial.previewQuery}`} target="_blank" rel="noreferrer">{t.playgroundOpenPreview}</a></p>
        <p class="playground__hint">{t.playgroundPreviewHint}</p>
      </section>
    </SiteLayout>
  );
}
