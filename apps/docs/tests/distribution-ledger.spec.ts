import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, test } from "bun:test";
import { compileCapabilityCatalog } from "../../../libs/capabilities/capability-compiler.service.ts";
import { buildSdkOperationExample } from "../../../libs/capabilities/sdk-operation-examples.service.ts";
import { resolveDocsDistributionContext } from "../src/data/distribution-ledger.service";
import { readSiteAppVersions } from "../src/data/app-versions.service";

const projectTag = "v0.50.0";
const reconciledLedger = "1a594ff1996e88536795b4c04092f3f771d8d2ae";

function git(root: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

type FixtureState = {
  versions: Record<string, string>;
  lastRelease: { tag: string; revision: string; [key: string]: unknown };
};

async function releaseFixture(tag = projectTag, ledger = reconciledLedger) {
  const root = await mkdtemp(join(tmpdir(), "yampdf-docs-release-ledger-"));
  const repositoryRoot = resolve(import.meta.dir, "../../..");
  try {
    git(tmpdir(), "clone", "--shared", "--no-checkout", repositoryRoot, root);
    const sourceRevision = git(root, "rev-parse", `refs/tags/${tag}^{commit}`);
    const ledgerRevision = git(root, "rev-parse", `${ledger}^{commit}`);
    git(root, "update-ref", "refs/remotes/origin/develop", ledgerRevision);
    git(root, "checkout", "--detach", sourceRevision);
    git(root, "config", "user.name", "Docs fixture");
    git(root, "config", "user.email", "docs-fixture@example.invalid");

    async function addMismatchedLedger(change: (state: FixtureState) => void): Promise<string> {
      git(root, "checkout", "--detach", ledgerRevision);
      const statePath = join(root, "releases/state.json");
      const state = JSON.parse(await readFile(statePath, "utf8")) as FixtureState;
      change(state);
      await writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`);
      git(root, "add", "releases/state.json");
      git(root, "commit", "-m", "test: alter the paired Docs distribution ledger");
      const mismatchRevision = git(root, "rev-parse", "HEAD");
      git(root, "update-ref", "refs/remotes/origin/develop", mismatchRevision);
      git(root, "checkout", "--detach", sourceRevision);
      return mismatchRevision;
    }

    return { root, sourceRevision, ledgerRevision, addMismatchedLedger };
  } catch (error) {
    await rm(root, { force: true, recursive: true });
    throw error;
  }
}

test("the reconciled post-publication ledger feeds Installation, Playground and Downloads", async () => {
  const fixture = await releaseFixture();
  try {
    const before = resolveDocsDistributionContext(fixture.root, fixture.sourceRevision);
    const after = resolveDocsDistributionContext(fixture.root, fixture.sourceRevision, fixture.ledgerRevision);
    const javaBefore = before.packageDistributions.find(({ identity }) => identity.componentId === "java")!;
    const javaAfter = after.packageDistributions.find(({ identity }) => identity.componentId === "java")!;
    const installationRow = after.distribution.rows.find(({ id }) => id === "java")!;
    const download = after.downloadCatalog.catalog.find(({ componentId }) => componentId === "java")!;
    expect(javaBefore.installation.kind).toBe("source");
    expect(javaAfter.installation.kind).toBe("published");
    expect(javaAfter.installation.version).toBe("0.3.7");
    expect(installationRow.installation).toEqual(javaAfter.installation);
    expect(download.publicEvidence?.version).toBe("0.3.7");
    expect(after.ledgerRevision).toBe(fixture.ledgerRevision);
    expect(before.releasedProject).toBeUndefined();
    expect(after.releasedProject).toMatchObject({ tag: projectTag, revision: fixture.sourceRevision });
    expect((await readSiteAppVersions(fixture.root, fixture.sourceRevision, fixture.ledgerRevision)).distributionLedgerRevision)
      .toBe(fixture.ledgerRevision);

    const installations = Object.fromEntries(after.packageDistributions.map(({ identity, installation }) => [identity.componentId, installation]));
    const capabilities = await compileCapabilityCatalog(fixture.root, { installations });
    const playgroundExample = buildSdkOperationExample(capabilities, "java", "render");
    expect(playgroundExample?.setup.installation).toEqual(javaAfter.installation);
  } finally {
    await rm(fixture.root, { force: true, recursive: true });
  }
});

test.each([
  ["project identity", (state: FixtureState) => { state.lastRelease.tag = "v0.49.0"; }],
  ["carried component versions", (state: FixtureState) => { state.versions.java = "0.99.0"; }],
])("the release ledger rejects a mismatched %s", async (_label, change) => {
  const fixture = await releaseFixture();
  try {
    const mismatchRevision = await fixture.addMismatchedLedger(change);
    expect(() => resolveDocsDistributionContext(fixture.root, fixture.sourceRevision, mismatchRevision)).toThrow("Distribution ledger");
  } finally {
    await rm(fixture.root, { force: true, recursive: true });
  }
});

test("paired Docs resolves the public C and C++ archive while the release-only source remains pending", async () => {
  const fixture = await releaseFixture("v0.50.1", "9101d5f3");
  try {
    const before = resolveDocsDistributionContext(fixture.root, fixture.sourceRevision).downloadCatalog.nativeChannels;
    const after = resolveDocsDistributionContext(fixture.root, fixture.sourceRevision, fixture.ledgerRevision).downloadCatalog.nativeChannels;
    expect(before.map(({ availability }) => availability)).toEqual(["pending-native-distribution", "pending-native-distribution"]);
    expect(after.map(({ availability }) => availability)).toEqual(["verified-publication", "verified-publication"]);
    for (const channel of after) {
      if (channel.availability !== "verified-publication") throw new Error("Missing native installation");
      expect(channel.componentTag).toBe("core/v0.17.3");
      expect(channel.installation.url).toEndWith("yampdf-native-sdk-linux-x64-glibc-0.17.3.tar.gz");
      expect(channel.installation.command).toContain(channel.sha256);
    }
  } finally {
    await rm(fixture.root, { force: true, recursive: true });
  }
});
