import { execFileSync, spawnSync } from "node:child_process";
import { loadDistribution } from "./distribution.service";
import {
  loadPackageManifests,
  resolveDownloadCatalog,
  resolvePackageDistributions,
  type DistributionInputs,
} from "../../../../libs/package-downloads/downloads.registry.ts";

const revisionPattern = /^[a-f0-9]{40}$/u;
const projectTagPattern = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:alpha|beta)\.(?:0|[1-9]\d*))?$/u;

type ReleaseState = DistributionInputs["state"];

export type DocsDistributionContext = {
  ledgerRevision: string | null;
  releasedProject?: Pick<ReleaseState["lastRelease"], "tag" | "revision">;
  packageDistributions: ReturnType<typeof resolvePackageDistributions>;
  downloadCatalog: ReturnType<typeof resolveDownloadCatalog>;
  distribution: ReturnType<typeof loadDistribution>;
};

function git(root: string, args: string[]): string {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function readJsonAt<T>(root: string, revision: string, path: string): T {
  return JSON.parse(git(root, ["show", `${revision}:${path}`])) as T;
}

function sameVersions(left: unknown, right: unknown): boolean {
  if (!left || typeof left !== "object" || Array.isArray(left) || !right || typeof right !== "object" || Array.isArray(right)) return false;
  const a = left as Record<string, unknown>;
  const b = right as Record<string, unknown>;
  const keys = Object.keys(a).sort();
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key] && typeof a[key] === "string");
}

function isAncestor(root: string, ancestor: string, descendant: string, message: string): void {
  const result = spawnSync("git", ["merge-base", "--is-ancestor", ancestor, descendant], { cwd: root, stdio: "ignore" });
  if (result.status !== 0) throw new Error(message);
}

function verifyReleaseLedger(root: string, sourceRevision: string, ledgerRevision: string): {
  inputs: DistributionInputs;
} {
  if (!revisionPattern.test(sourceRevision) || !revisionPattern.test(ledgerRevision)) {
    throw new Error("Released Docs require exact source and distribution ledger revisions");
  }
  if (git(root, ["rev-parse", "HEAD"]) !== sourceRevision) throw new Error("Docs source does not match the released project revision");
  const project = readJsonAt<{ version?: unknown }>(root, sourceRevision, "package.json");
  if (typeof project.version !== "string") throw new Error("Released Docs source has no project version");
  const projectTag = `v${project.version}`;
  if (!projectTagPattern.test(projectTag)) throw new Error("Released Docs source has an invalid project tag");
  if (git(root, ["cat-file", "-t", `refs/tags/${projectTag}`]) !== "tag"
    || git(root, ["rev-parse", `refs/tags/${projectTag}^{commit}`]) !== sourceRevision) {
    throw new Error("Released Docs source must be the exact commit of its annotated project tag");
  }
  const developRef = "refs/remotes/origin/develop";
  git(root, ["rev-parse", "--verify", `${developRef}^{commit}`]);
  isAncestor(root, sourceRevision, developRef, "Released Docs source is not reachable from origin/develop");
  isAncestor(root, sourceRevision, ledgerRevision, "Distribution ledger does not descend from the released Docs source");
  isAncestor(root, ledgerRevision, developRef, "Distribution ledger is not reachable from origin/develop");

  const sourceState = readJsonAt<ReleaseState>(root, sourceRevision, "releases/state.json");
  const ledgerState = readJsonAt<ReleaseState>(root, ledgerRevision, "releases/state.json");
  if (ledgerState.lastRelease.tag !== projectTag || ledgerState.lastRelease.revision !== sourceRevision
    || !sameVersions(sourceState.versions, ledgerState.versions)
    || !sameVersions(sourceState.versions, ledgerState.lastRelease.versions)) {
    throw new Error("Distribution ledger does not match the released project identity and carried component versions");
  }

  const components = readJsonAt<DistributionInputs["components"]>(root, sourceRevision, "releases/components.json");
  const distribution = readJsonAt<DistributionInputs["distribution"]>(root, sourceRevision, "releases/distribution.json");
  const compatibility = readJsonAt<NonNullable<DistributionInputs["compatibility"]>>(root, sourceRevision, "releases/compatibility.json");
  // A historical ledger can predate entries in the current component registry.
  const sourceVersions: Readonly<Record<string, string>> = sourceState.versions;
  for (const componentId of Object.keys(components.components) as Array<keyof typeof components.components>) {
    const definition = components.components[componentId];
    const version = sourceVersions[componentId];
    const ledgerComponent = ledgerState.components[componentId as keyof ReleaseState["components"]];
    if (!version || !ledgerComponent || ledgerComponent.releasedVersion !== version) {
      throw new Error(`Distribution ledger changed the carried ${componentId} release identity`);
    }
    const componentTag = `${definition.tagPrefix}${version}`;
    const componentRevision = git(root, ["rev-parse", `refs/tags/${componentTag}^{commit}`]);
    if (git(root, ["cat-file", "-t", `refs/tags/${componentTag}`]) !== "tag"
      || componentRevision !== ledgerComponent.releasedCommit) {
      throw new Error(`Carried ${componentId} version does not match its annotated component tag`);
    }
    isAncestor(root, componentRevision, sourceRevision, `Carried ${componentId} source is not in the project release`);
  }
  return {
    inputs: {
      components,
      distribution,
      state: ledgerState,
      compatibility,
      manifests: loadPackageManifests(root, components, distribution, (path) => git(root, ["show", `${sourceRevision}:${path}`])),
    },
  };
}

export function resolveDocsDistributionContext(
  root: string,
  sourceRevision: string,
  ledgerRevision?: string,
): DocsDistributionContext {
  const inputs = ledgerRevision ? verifyReleaseLedger(root, sourceRevision, ledgerRevision).inputs : undefined;
  const packageDistributions = resolvePackageDistributions(root, inputs);
  return {
    ledgerRevision: ledgerRevision ?? null,
    releasedProject: inputs?.state.lastRelease,
    packageDistributions,
    downloadCatalog: resolveDownloadCatalog(root, inputs, packageDistributions),
    distribution: loadDistribution(root, packageDistributions),
  };
}

export function verifyDocsDistributionLedger(root: string, sourceRevision: string, ledgerRevision: string): void {
  verifyReleaseLedger(root, sourceRevision, ledgerRevision);
}
