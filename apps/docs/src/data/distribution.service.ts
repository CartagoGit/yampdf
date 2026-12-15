import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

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
const read = <T>(file: string): T =>
  JSON.parse(readFileSync(join(root, file), "utf8")) as T;

type Registry = {
  components: Record<
    string,
    { title: string; registry: string | null; publishable: boolean }
  >;
};
type State = {
  versions: Record<string, string>;
  published: Record<string, string>;
  components: Record<
    string,
    {
      releasedVersion: string;
      releasedCommit: string;
      publishedVersion: string | null;
    }
  >;
  publicationReceipts?: Record<string, { version?: string; channelObservation?: { version?: string; latest?: string } }>;
};
type Compatibility = {
  components: Record<
    string,
    {
      version: string;
      coreVersion: string | null;
      coreVersionRange: string | null;
    }
  >;
};
type DistributionCatalog = {
  candidateFormats: Record<string, { plannedRegistry?: string }>;
};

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
};

export type DistributionModel = {
  rows: DistributionRow[];
  supportStatus: string;
  targets: string[];
  bindingCount: number;
};

export function loadDistribution(): DistributionModel {
  const registry = read<Registry>("releases/components.json");
  const state = read<State>("releases/state.json");
  const compatibility = read<Compatibility>("releases/compatibility.json");
  const { candidateFormats } = read<DistributionCatalog>("releases/distribution.json");
  const support = read<Support>("docs/planning/support-matrix.json");
  const rows = Object.entries(registry.components)
    .map(([id, component]) => {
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
      const version =
        compatibility.components[id]?.version ?? state.versions[id] ?? "0.0.0";
      const record = state.components[id];
      // The component pointer is the current published projection. Immutable
      // version receipts are historical evidence and never select a newer Git
      // release or regress this pointer.
      const publishedVersion =
        record?.publishedVersion ?? state.published[id] ?? state.publicationReceipts?.[id]?.version ?? null;
      const releasedVersion = record?.releasedVersion ?? null;
      const stateValue = publishedVersion
        ? "published"
        : releasedVersion
          ? "verified"
          : "local";
      return {
        id,
        title: component.title,
        registry: component.registry,
        plannedRegistry: candidateFormats[id]?.plannedRegistry ?? null,
        runtimes,
        version,
        releasedVersion,
        publishedVersion,
        state: stateValue,
        coreVersion: compatibility.components[id]?.coreVersion ?? null,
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
