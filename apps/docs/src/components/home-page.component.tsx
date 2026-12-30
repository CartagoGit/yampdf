/** @jsx h */
import { h } from "preact";
import { AppActionLink } from "../../../../libs/app-shell/app-action.component.tsx";
import { DestinationIcon } from "../../../../libs/app-shell/app-header.component.tsx";
import { AppPanel } from "../../../../libs/app-shell/app-panel.component.tsx";
import { DOCS_PAGES, docsHref } from "../../../../libs/app-shell/navigation.service.ts";
import type { SiteAppVersions } from "../data/app-versions.service";
import { Reader } from "./reader.component";
import { SiteLayout } from "./site-layout.component";
import { copy, type Locale } from "../i18n/site.constant";

/** The same book, arch and page ribbon as the YamPdf mark. */
function CoverIllustration() {
  return (
    <svg class="dashboard__press" aria-hidden="true" viewBox="0 0 540 330" fill="none" stroke-linejoin="round" stroke-linecap="round">
      <defs>
        <linearGradient id="press-sky" x2="0" y2="1">
          <stop stop-color="#142d72" /><stop offset="1" stop-color="#168faa" />
        </linearGradient>
        <pattern id="press-lines" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
          <path stroke="currentColor" opacity=".3" d="M0 0v5" />
        </pattern>
      </defs>
      <path d="M116 256V168a154 154 0 0 1 308 0v88" fill="url(#press-sky)" />
      <path d="M104 237V168a166 166 0 0 1 332 0v69" stroke="currentColor" opacity=".45" strokeWidth="2"/>
      <circle cx="270" cy="169" r="141" fill="url(#press-lines)" />
      {Array.from({ length: 19 }, (_, i) => <path key={i} d="M270 25v12" stroke="var(--brand-cream)" strokeWidth="2" transform={`rotate(${i * 10 - 90} 270 169)`} />)}
      {[0, 1].map(side => <g key={side} transform={side ? "translate(540 0) scale(-1 1)" : undefined}>
        <path d="M46 239h111L149 135H62Z" fill="var(--brand-navy)" />
        <path d="M62 145h85m-92-9h98l-41-24zM65 157v70m29-70v70m29-70v70M51 235h104" stroke="currentColor" strokeWidth="5"/>
        <path d="M72 157v70m29-70v70m29-70v70" stroke="var(--brand-teal)" strokeWidth="2"/>
        <path d="M9 273q74-92 213-32v34" fill="#115893" />
        <path d="M18 275q56-56 176-27" stroke="var(--brand-teal)" strokeWidth="3" />
        <path d="M72 78q10 0 10-13 0 13 10 13-10 0-10 13 0-13-10-13M150 76l5-7 5 7-5 7Z" fill="currentColor" />
        <path d="M28 202q10-21 26-9m-17 33q-23-4-20-20 23 3 20 20" fill="var(--accent-text)" />
        <path d="M270 273Q184 236 84 257l11 25q90-15 175 14" fill="var(--brand-navy)" stroke="var(--brand-teal)" strokeWidth="5"/>
        <path d="M270 268Q189 223 97 247l6 27q88-14 167 15" fill="var(--brand-cream)" />
        <path d="M107 265q90-16 163 19m-163-26q85-20 163 21" stroke="#718faf" strokeWidth="2" />
      </g>)}
      <g class="dashboard__proof">
        <g transform="rotate(-12 257 244)">
          <rect x="176" y="84" width="147" height="156" rx="6" fill="var(--brand-navy)" stroke="var(--brand-teal)" strokeWidth="3" />
          <path d="M209 115l-14 12 14 12m30-24 14 12-14 12m-10-30-10 36m-23 23h41m-41 16h74m-74 16h49" stroke="var(--brand-teal)" strokeWidth="5" />
        </g>
        <g transform="rotate(8 307 177)">
          <path d="M237 60h107l43 43v129H237Z" fill="var(--brand-cream)" stroke="#071939" strokeWidth="4"/>
          <path d="M344 61v43h42" fill="#80d6d3" stroke="#071939" strokeWidth="4"/>
          <path d="M258 87h56" stroke="var(--brand-navy)" strokeWidth="8"/>
          <path d="M258 109h54m-54 13h68m-68 67h104m-104 14h79" stroke="#6180a2" strokeWidth="4"/>
          <rect x="259" y="138" width="27" height="33" fill="#156090"/>
          <path d="M293 171v-18h26v18m6 0v-43h26v43" fill="#0ba89f" />
          <rect x="340" y="143" width="83" height="39" rx="5" fill="#cf283e" stroke="#fff4e6" strokeWidth="3"/>
          <text x="381" y="171" textAnchor="middle" fill="white" fontSize="25" fontWeight="900" fontFamily="sans-serif">PDF</text>
        </g>
      </g>
      <path d="M219 258v62l14-10 14 10v-56" fill="var(--brand-red)" />
      <path d="M270 277v15" stroke="#071939" strokeWidth="3" />
    </svg>
  );
}

export function HomePage({
  locale,
  base,
  routePath,
  appVersions,
}: {
  locale: Locale;
  base: string;
  routePath: string;
  appVersions: SiteAppVersions;
}) {
  const t = copy[locale];
  const destinations = [
    { page: DOCS_PAGES.playground, label: t.navPlayground, version: appVersions.applications.playground.version, description: t.playgroundNote },
    { page: DOCS_PAGES.distribution, label: t.navDistribution, version: appVersions.applications.docs.version, description: t.installNote },
    { page: DOCS_PAGES.benchmarks, label: t.navBenchmarks, version: appVersions.applications.benchmarks.version, description: t.benchmarksNote },
    { page: DOCS_PAGES.downloads, label: t.navDownloads, version: appVersions.applications.downloads.version, description: t.downloadsNote },
  ];
  return (
    <SiteLayout locale={locale} base={base} routePath={routePath} title={`YamPdf · ${t.navHome}`}>
      <section class="dashboard" aria-labelledby="dashboard-title">
        <div class="dashboard__intro">
          <div>
            <a class="dashboard__version" href={`${base}app-versions.json`}>YamPdf {appVersions.projectVersion} · {t.buildVersions}</a>
            <h1 id="dashboard-title">{t.coverLead} <em>{t.coverFocus}</em></h1>
            <p class="lede">{t.intro}</p>
            <div class="dashboard__actions">
              <AppActionLink href={docsHref(base, locale, DOCS_PAGES.playground)}>
                {t.exploreExamples}<span aria-hidden="true">→</span>
              </AppActionLink>
              <Reader locale={locale} base={base} />
            </div>
          </div>
          <CoverIllustration />
        </div>
        <h2 class="dashboard__contents">{t.title}</h2>
        <ul class="dashboard__destinations">
          {destinations.map(({ page, label, description, version }) => (
            <li key={page}>
              <AppPanel as="a" className="dashboard__destination" href={docsHref(base, locale, page)}>
                <div class="dashboard__meta">
                  <DestinationIcon page={page} />
                  <small aria-label={`${t.appVersion} ${version}`}>v{version}</small>
                </div>
                <h3>{label}</h3>
                <p>{description}</p>
              </AppPanel>
            </li>
          ))}
        </ul>
      </section>
    </SiteLayout>
  );
}
