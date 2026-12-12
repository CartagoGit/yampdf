/** @jsx h */
import { h } from "preact";
import { SiteLayout } from "./site-layout.component";
import { copy, type Locale } from "../i18n/site.constant";
import type { DistributionModel } from "../data/distribution.service";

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
                <td>{row.registry ?? t.localOnly}</td>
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
      <section class="note">
        <h2>{t.targetsTitle}</h2>
        <p>{distribution.targets.join(" · ")}</p>
      </section>
    </SiteLayout>
  );
}
