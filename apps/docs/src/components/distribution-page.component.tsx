/** @jsx h */
import { h } from "preact";
import { AppPanel } from "../../../../libs/app-shell/app-panel.component.tsx";
import { SiteLayout } from "./site-layout.component";
import { InstallGuides } from "./install-guides.component";
import { copy, type Locale } from "../i18n/site.constant";
import type { DistributionModel } from "../data/distribution.service";
import { SecondaryChannelsSection } from "../../../downloads/src/components/downloads-view.component.tsx";
import { downloadsCopy } from "../../../downloads/src/components/downloads-copy.constant.ts";

export function DistributionPage({
  locale,
  base,
  routePath,
  distribution,
}: {
  locale: Locale;
  base: string;
  routePath: string;
  distribution: DistributionModel;
}) {
  const t = copy[locale];
  const runtimeNames: Readonly<Record<string, string>> = { rust: t.runtimeRust, js: t.runtimeJs, typescript: t.runtimeTypescript };
  const label = (state: string) =>
    state === "published"
      ? t.published
      : state === "verified"
        ? t.verified
        : t.local;
  return (
    <SiteLayout
      locale={locale}
      base={base}
      routePath={routePath}
      title={`YamPdf · ${t.navDistribution}`}
    >
      <section class="page-heading">
        <p class="eyebrow">{t.matrixEyebrow}</p>
        <h1>{t.matrixTitle}</h1>
        <p class="lede">{t.matrixIntro}</p>
      </section>
      <InstallGuides locale={locale} base={base} distribution={distribution} />
      <details class="reference">
        <summary>{t.tableCaption}</summary>
        <div class="stat-strip">
          <div>
            <strong>{distribution.supportStatus}</strong>
            <span>{t.supportPosture}</span>
          </div>
          <div>
            <strong>{distribution.bindingCount}</strong>
            <span>{t.bindingFamilies}</span>
          </div>
          <div>
            <strong>{distribution.targets.length}</strong>
            <span>{t.plannedTargets}</span>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <caption class="sr-only">{t.tableCaption}</caption>
            <thead>
              <tr>
                <th>{t.component}</th>
                <th>{t.carried}</th>
                <th>{t.gitRelease}</th>
                <th>{t.registry}</th>
                <th>{t.status}</th>
              </tr>
            </thead>
            <tbody>
              {distribution.rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{row.title}</th>
                  <td>
                    <code>{row.version}</code>
                  </td>
                  <td>
                    {row.releasedVersion ? (
                      <code>{row.releasedVersion}</code>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {row.installation.kind === "published" ? (
                      <div>
                        <a href={row.installation.url}>{row.registry}</a>
                        <div data-code-language="shell"><small><code>{row.installation.command}</code></small></div>
                      </div>
                    ) : row.registry ?? row.plannedRegistry ?? t.localOnly}
                    {!row.registry && row.plannedRegistry && <small>{t.plannedRegistry}</small>}
                  </td>
                  <td>
                    <span class={`badge ${row.state}`}>{label(row.state)}</span>
                    {row.publishedVersion && (
                      <small>{row.publishedVersion}</small>
                    )}
                    {row.state === "verified" && <small>{t.releaseNote}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      {distribution.rows.some((row) => row.secondaryChannels?.length) && (
        <details class="reference runtime-matrix">
          <summary id="secondary-distribution-title">{downloadsCopy[locale].secondaryChannels}</summary>
          <div class="runtime-matrix__grid">
            {distribution.rows.map((row) => row.secondaryChannels?.length ? (
              <AppPanel as="article" key={row.id} className="runtime-matrix__component">
                <h3>{row.title}</h3>
                <SecondaryChannelsSection channels={row.secondaryChannels} locale={locale} />
              </AppPanel>
            ) : null)}
          </div>
        </details>
      )}
      <details class="reference runtime-matrix" id="runtime-compatibility">
        <summary>{t.compatibility}</summary>
        <p>{t.compatibilityNote}</p>
        <div class="runtime-matrix__grid">
          {distribution.rows.filter(({ runtimes }) => runtimes.length > 0).map((row) => (
            <AppPanel as="article" key={row.id} className="runtime-matrix__component">
              <h3>{row.title}</h3>
              {row.runtimes.map(({ id, minimum, tested, legacyMinimum }) => (
                <div key={id} class="runtime-matrix__profile">
                  {runtimeNames[id] && <h4>{runtimeNames[id]}</h4>}
                  <dl>
                    <dt>{legacyMinimum ? t.runtimeLegacyMinimum : t.runtimeMinimum}</dt>
                    <dd>{minimum}</dd>
                    <dt>{t.runtimeTested}</dt>
                    <dd><ul>{tested.map((version) => <li key={version}>{version}</li>)}</ul></dd>
                  </dl>
                </div>
              ))}
            </AppPanel>
          ))}
        </div>
      </details>
      <details class="reference">
        <summary>{t.targetsTitle}</summary>
        <p>{distribution.targets.join(" · ")}</p>
      </details>
    </SiteLayout>
  );
}
