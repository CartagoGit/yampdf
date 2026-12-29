import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { PREVIEW_LINK_LOCALES, type PreviewLinkLocale } from "../../../../libs/capabilities/preview-link-preferences.constant.ts";
import { DOCS_PAGES, docsRoutePath } from "../../../../libs/app-shell/navigation.service.ts";
import { verifyDocsDistributionLedger } from "./distribution-ledger.service";

const applicationPages = {
  docs: DOCS_PAGES.home,
  playground: DOCS_PAGES.playground,
  benchmarks: DOCS_PAGES.benchmarks,
  downloads: DOCS_PAGES.downloads,
} as const;

const versionPattern = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/u;

export type SiteAppVersions = {
  schemaVersion: 1;
  revision: string;
  distributionLedgerRevision?: string;
  projectVersion: string;
  applications: Record<keyof typeof applicationPages, {
    component: "docs" | "preview" | "benchmarks" | "downloads";
    version: string;
    routes: Record<PreviewLinkLocale, string>;
  }>;
};

export function describeSiteApps(
  revision: string,
  projectVersion: string,
  versions: Readonly<{ docs?: string; preview?: string; benchmarks: string; downloads: string }>,
  distributionLedgerRevision?: string,
): SiteAppVersions {
  if (!/^[a-f0-9]{40}$/u.test(revision)) throw new Error("Docs build requires an exact source revision");
  if (distributionLedgerRevision !== undefined && !/^[a-f0-9]{40}$/u.test(distributionLedgerRevision)) {
    throw new Error("Docs build requires an exact distribution ledger revision");
  }
  // Before the first independent Docs release the site carried the project version.
  const { docs = projectVersion, preview = docs, benchmarks, downloads } = versions;
  for (const [component, version] of Object.entries({ project: projectVersion, docs, preview, benchmarks, downloads })) {
    if (!versionPattern.test(version)) throw new Error(`Invalid Docs build version for ${component}`);
  }
  const releases = { docs, preview, benchmarks, downloads };
  const application = (id: keyof typeof applicationPages, component: keyof typeof releases) => ({
    component,
    version: releases[component],
    routes: Object.fromEntries(PREVIEW_LINK_LOCALES.map((locale) =>
      [locale, docsRoutePath(locale, applicationPages[id])])) as Record<PreviewLinkLocale, string>,
  });
  return {
    schemaVersion: 1,
    revision,
    ...(distributionLedgerRevision && { distributionLedgerRevision }),
    projectVersion,
    applications: {
      docs: application("docs", "docs"),
      playground: application("playground", versions.preview === undefined ? "docs" : "preview"),
      benchmarks: application("benchmarks", "benchmarks"),
      downloads: application("downloads", "downloads"),
    },
  };
}

export async function readSiteAppVersions(
  root: string,
  expectedRevision?: string,
  distributionLedgerRevision?: string,
): Promise<SiteAppVersions> {
  const git = Bun.spawnSync(["git", "rev-parse", "HEAD"], { cwd: root });
  const revision = git.stdout.toString().trim();
  if (git.exitCode !== 0 || (expectedRevision !== undefined && expectedRevision !== revision)) {
    throw new Error("Docs source does not match the requested build revision");
  }
  if (distributionLedgerRevision !== undefined) verifyDocsDistributionLedger(root, revision, distributionLedgerRevision);
  const [project, ledger] = await Promise.all([
    readFile(join(root, "package.json"), "utf8"),
    readFile(join(root, "releases/state.json"), "utf8"),
  ]);
  const { version } = JSON.parse(project);
  const { versions } = JSON.parse(ledger);
  return describeSiteApps(revision, version, versions, distributionLedgerRevision);
}

export async function verifyBuiltAppRoutes(output: string, manifest: SiteAppVersions): Promise<void> {
  const routes = Object.values(manifest.applications).flatMap(({ routes }) => Object.values(routes));
  await Promise.all(routes.map(async (route) => {
    const file = await stat(join(output, route, "index.html")).catch(() => undefined);
    if (!file?.isFile() || !file.size) throw new Error(`Missing built Docs app route: /${route}`);
  }));
}
