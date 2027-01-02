import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { PackageDistribution, PackageInstallation, SecondaryChannel } from "../../../../libs/package-downloads/downloads.model.ts";
import { resolvePackageDistributions } from "../../../../libs/package-downloads/downloads.registry.ts";

function findRepositoryRoot(): string {
  const starts = [process.cwd(), dirname(fileURLToPath(import.meta.url))];
  for (const start of starts) {
    let directory = start;
    for (;;) {
      if (existsSync(join(directory, "releases/components.json")))
        return directory;
      const parent = dirname(directory);
      if (parent === directory) break;
      directory = parent;
    }
  }
  throw new Error("Could not locate the repository release registry");
}

const root = findRepositoryRoot();

type RuntimeEvidence = {
  minimum: string;
  tested: readonly string[];
  legacyMinimum?: boolean;
};

export type RuntimeProfile = RuntimeEvidence & { id: string; legacyMinimum: boolean };

// Release component IDs differ from support matrix IDs for these components.
const supportRuntimeIds: Readonly<Record<string, readonly string[]>> = {
  core: ["rust"],
  ts: ["js", "typescript"],
};

type Support = {
  status: string;
  plannedTargets: { id: string; priority: number }[];
  runtimeVersions: Record<string, RuntimeEvidence | string | undefined>;
  bindings: {
    id: string;
    registry: string;
    stage?: string;
    runtimes?: string[];
  }[];
};

export type DistributionRow = {
  id: string;
  title: string;
  registry: string | null;
  plannedRegistry: string | null;
  runtimes: readonly RuntimeProfile[];
  version: string;
  releasedVersion: string | null;
  publishedVersion: string | null;
  state: "published" | "verified" | "local";
  coreVersion: string | null;
  installation: PackageInstallation;
  publicInstallation?: PackageDistribution["publicInstallation"];
  secondaryChannels?: readonly SecondaryChannel[];
};

export type DistributionModel = {
  rows: DistributionRow[];
  supportStatus: string;
  targets: string[];
  bindingCount: number;
};

export function loadDistribution(
  repositoryRoot = root,
  packageDistributions = resolvePackageDistributions(repositoryRoot),
): DistributionModel {
  const support = JSON.parse(readFileSync(join(repositoryRoot, "docs/planning/support-matrix.json"), "utf8")) as Support;
  const rows = packageDistributions
    .map(({ identity, secondaryChannels, configuredRegistry, plannedRegistry, carriedVersion, coreVersion, verifiedPublishedVersion, installation, publicInstallation }) => {
      const { componentId: id, title, releasedVersion } = identity;
      const runtimes = (supportRuntimeIds[id] ?? [id]).flatMap((runtimeId) => {
        const profile = support.runtimeVersions[runtimeId];
        if (!profile || typeof profile === "string") return [];
        return [{
          id: runtimeId,
          minimum: profile.minimum,
          tested: profile.tested,
          legacyMinimum: profile.legacyMinimum === true,
        }];
      });
      const stateValue = verifiedPublishedVersion
        ? "published"
        : releasedVersion
          ? "verified"
          : "local";
      return {
        id,
        title,
        registry: configuredRegistry,
        plannedRegistry,
        runtimes,
        version: carriedVersion ?? "0.0.0",
        releasedVersion,
        publishedVersion: verifiedPublishedVersion,
        state: stateValue,
        coreVersion,
        installation,
        ...(publicInstallation ? { publicInstallation } : {}),
        ...(secondaryChannels ? { secondaryChannels } : {}),
      } satisfies DistributionRow;
    })
    .sort((a, b) => a.title.localeCompare(b.title));
  return {
    rows,
    supportStatus: support.status,
    targets: support.plannedTargets
      .sort((a, b) => a.priority - b.priority)
      .map((target) => target.id),
    bindingCount: support.bindings.length,
  };
}

export const distribution = loadDistribution();
