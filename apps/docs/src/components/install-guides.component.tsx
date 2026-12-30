/** @jsx h */
import { h } from "preact";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import registry from "../../../../releases/components.json";
import type { DistributionModel } from "../data/distribution.service";
import { AppActionButton } from "../../../../libs/app-shell/app-action.component.tsx";
import { copy, type Locale } from "../i18n/site.constant";

const instructions = {
  en: ["Install YamPdf", "Open the package page to check the release. In your project directory, run the command below.", "Usage excerpt", "Full guide and prerequisites", "Other package managers"],
  es: ["Instalar YamPdf", "Comprueba la versión en el registro. Ejecuta el comando desde la carpeta de tu proyecto.", "Ejemplo de uso", "Guía completa y requisitos", "Otros gestores de paquetes"],
  fr: ["Installer YamPdf", "Vérifiez la version dans le registre. Exécutez la commande dans le dossier du projet.", "Exemple d’utilisation", "Guide complet et prérequis", "Autres gestionnaires de paquets"],
  pt: ["Instalar YamPdf", "Confira a versão no registro. Execute o comando na pasta do projeto.", "Exemplo de uso", "Guia completo e requisitos", "Outros gerenciadores de pacotes"],
} as const;

export const sdkIcons: Readonly<Record<string, string>> = { ts: "typescript", python: "python", php: "php", c: "c" };
const guides = new Map(Object.entries(registry.components).flatMap(([id, component]) => {
  if (!("packageReadme" in component)) return [];
  const path = component.packageReadme;
  const source = readFileSync(resolve(import.meta.dir, "../../../..", path), "utf8");
  const example = source.match(/^```(?:rust|js|python|php|ruby|go|csharp|java)\r?\n([\s\S]+?)\r?\n```/mu)?.[1];
  const alternatives = [...source.matchAll(/^\| [^|]+ \| `([^\n`]+)` \|/gmu)].flatMap(match => match[1] ? [match[1]] : []);
  return [[id, { example, alternatives, path }] as const];
}));

function CopySnippet({ locale, source, label }: { locale: Locale; source: string; label: string }) {
  const t = copy[locale];
  return <div class="install__snippet" data-install-snippet>
    <pre><code>{source}</code></pre>
    <AppActionButton type="button" className="install__copy" hidden
      title={t.playgroundCopy} aria-label={`${t.playgroundCopy} · ${label}`} data-copied={t.playgroundCopied} data-copy-failed={t.playgroundCopyFailed}>
      <svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="8" y="8" width="13" height="13" rx="2" /><path d="M5 16H3V3h13v2" />
      </svg>
      <span>{t.playgroundCopy}</span>
    </AppActionButton>
    <span role="status" class="sr-only" />
  </div>;
}

export function InstallGuides({ locale, base, distribution }: { locale: Locale; base: string; distribution: DistributionModel }) {
  const [title, setup, usage, guide, others] = instructions[locale];
  const packages = distribution.rows.flatMap(({ id, title, installation, registry }) => {
    const readme = guides.get(id);
    return installation.kind === "published" && readme ? [{ id, title, installation, registry, readme }] : [];
  });
  if (!packages.length) return null;
  return <section class="install" aria-labelledby="install-title">
    <h2 id="install-title">{title}</h2>
    <fieldset class="install__choices">
      <legend class="sr-only">{title}</legend>
      {packages.map(({ id, title, registry, installation, readme }, index) => {
        const name = title.replace(/^YamPdf | (binding|SDK|core)$/gu, "");
        const icon = sdkIcons[id];
        return <div key={id} class="install__choice">
          <input class="sr-only" type="radio" name="sdk" id={`sdk-${id}`} checked={index === 0} aria-controls={`guide-${id}`} />
          <label htmlFor={`sdk-${id}`}>{icon && <img src={`${base}assets/preview/icons/${icon}.svg`} alt="" width="20" height="20" />}{name}</label>
          <article id={`guide-${id}`} class="install__guide">
            <div>
              <h3 data-step="01"><a href={installation.url}>{registry ?? name} · {installation.version} ↗</a></h3>
              <p>{setup}</p>
              <CopySnippet locale={locale} source={installation.command} label={registry ?? name} />
              {id === "ts" && <details><summary>{others}</summary>{readme.alternatives.map(command =>
                <CopySnippet key={command} locale={locale} source={command} label={command} />)}</details>}
              <a href={`https://github.com/CartagoGit/yampdf/blob/main/${readme.path}`}>{guide} ↗</a>
            </div>
            {readme.example && <div><h3 data-step="02">{usage}</h3><CopySnippet locale={locale} source={readme.example} label={usage} /></div>}
          </article>
        </div>;
      })}
    </fieldset>
  </section>;
}
