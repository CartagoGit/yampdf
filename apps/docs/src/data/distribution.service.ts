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
type Support = {
  status: string;
  plannedTargets: { id: string; priority: number }[];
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
  const support = read<Support>("docs/planning/support-matrix.json");
  const rows = Object.entries(registry.components)
    .map(([id, component]) => {
      const version =
        compatibility.components[id]?.version ?? state.versions[id] ?? "0.0.0";
      const record = state.components[id];
      const publishedVersion =
        record?.publishedVersion ?? state.published[id] ?? null;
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
