import { beforeAll, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dist = join(import.meta.dir, "../dist");

beforeAll(() => {
  const root = join(import.meta.dir, "../../..");
  for (const env of [
    { ...process.env, DOCS_BASE: "/" },
    { ...process.env, DOCS_BASE: "/yampdf" },
  ]) {
    const result = Bun.spawnSync({
      cmd: ["bun", "run", "docs:build"],
      cwd: root,
      env,
    });
    expect(result.exitCode).toBe(0);
  }
});

test("static docs output contains both locales and every route", () => {
  for (const route of ["", "distribution", "es", "es/distribution"]) {
    expect(existsSync(join(dist, route, "index.html"))).toBe(true);
  }
  expect(existsSync(join(dist, "assets/site-controls.ui.js"))).toBe(true);
  const spanish = readFileSync(join(dist, "es/index.html"), "utf8");
  expect(spanish).toContain('lang="es"');
  expect(spanish).toContain("Generación PDF");
});

test("base-path build keeps links and matrix facts inside the configured path", () => {
  const home = readFileSync(join(dist, "index.html"), "utf8");
  const matrix = readFileSync(join(dist, "distribution/index.html"), "utf8");
  expect(home).toContain("/yampdf/assets/site-controls.ui.js");
  expect(home).toContain("/yampdf/distribution/");
  expect(home).toContain("/yampdf/es/");
  expect(home).toContain('data-theme="light"');
  expect(home).toContain('data-theme="dark"');
  expect(home).toContain('data-theme="brand"');
  expect(matrix).toContain("linux-x64-gnu");
  expect(matrix).toContain("/yampdf/es/distribution/");
  expect(matrix).not.toContain("<style>");
});
