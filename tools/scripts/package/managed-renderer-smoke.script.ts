#!/usr/bin/env bun
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { inspect, renderJob } from '../../../product/yampdf/bindings/ts/src/index.ts';
import { managedChromeTarget, chromeTestPath, chromeToolchain } from '../../../libs/native/chrome-toolchain.helper.ts';
import { createSyntheticEngineFixture, observeScopedEngineExit, orphanEnginePidsForScope } from '../rust/engine-process.helper.ts';
import { windowsProcessIdsForExecutable } from '../../../libs/native/native.helper.ts';

const [receiptPath, ...extraArgs] = process.argv.slice(2);
assert.ok(receiptPath && extraArgs.length === 0, 'Pass the local npm install smoke receipt.');
const receipt = JSON.parse(readFileSync(receiptPath, 'utf8')) as Record<string, unknown>;
const target = nativeTargetForCurrentRuntime();
const pin = managedChromeTarget(target?.id);
assert.ok(target && pin && ['linux', 'darwin', 'win32'].includes(process.platform), 'The smoke requires a supported managed browser.');
assert.equal(receipt.result, 'passed');
assert.equal(receipt.platform, target.id);

const root = resolve(import.meta.dir, '../../..');
const worker = join(productPaths(root).core, 'target', 'release', target.binaryFilename);
const workerSha256 = createHash('sha256').update(readFileSync(worker)).digest('hex');
assert.equal(receipt.workerBinarySha256, workerSha256, 'The renderer uses the same worker as the local npm installation.');

// Exercise the managed engine through its own verification path.
delete process.env.YAMPDF_ENGINE;
delete process.env.YAMPDF_CHROME;
process.env.YAMPDF_WORKER = worker;
const verification = spawnSync(process.execPath, [join(root, 'tools/scripts/engine/fetch-engine.script.ts'), 'verify'], {
	cwd: root, encoding: 'utf8', timeout: 45_000,
});
assert.equal(verification.status, 0, verification.stderr || verification.error?.message);
const engine = JSON.parse(verification.stdout) as { ok?: boolean; version?: string; sha256?: string; path?: string };
assert.equal(engine.ok, true);
assert.equal(engine.version, chromeToolchain.version);
assert.equal(engine.sha256, pin.sha256);
assert.ok(engine.path, 'The verification receipt must identify its executable.');
assert.equal(realpathSync(engine.path), realpathSync(chromeTestPath(root)));

const scope = `managed-renderer-${process.pid}-${randomUUID()}`;
const enginePath = engine.path;
const ownedBrowserPids = process.platform === 'win32'
	? () => windowsProcessIdsForExecutable(enginePath)
	: () => orphanEnginePidsForScope(scope);
if (process.platform !== 'win32') {
	const fixture = createSyntheticEngineFixture(worker);
	const probe = Bun.spawn([fixture.executablePath, ...fixture.args], {
		env: { ...process.env, YAMPDF_TEST_ENGINE_SCOPE: scope },
		stdin: 'pipe',
		stdout: 'ignore',
		stderr: 'ignore',
	});
	try {
		assert.ok(orphanEnginePidsForScope(scope).includes(probe.pid), 'The process scan detects a live worker under the browser executable name.');
		assert.deepEqual(orphanEnginePidsForScope(`${scope}-other`), [], 'The process scan ignores a different scope.');
	} finally {
		probe.kill();
		await probe.exited;
		rmSync(fixture.directory, { recursive: true, force: true });
	}
	process.env.YAMPDF_TEST_ENGINE_SCOPE = scope;
}
assert.deepEqual(ownedBrowserPids(), [], 'The renderer browser must be idle before the smoke.');
const scratch = mkdtempSync(join(tmpdir(), 'yampdf-managed-renderer-'));
let dimensions: { readonly w: number; readonly h: number };
try {
	const pdf = join(scratch, 'result.pdf');
	writeFileSync(pdf, renderJob({ contractVersion: 0, operation: 'render', enginePolicy: 'offline',
		html: '<main>Managed engine smoke</main>', size: ['120mm', '60mm'] }));
	const geometry = inspect(pdf);
	assert.equal(geometry.pages, 1);
	assert.equal(geometry.encrypted, false);
	const page = geometry.boxesMm[0];
	assert.ok(page && Math.abs(page.w - 120) < 0.5 && Math.abs(page.h - 60) < 0.5, 'The rendered page has the requested physical dimensions.');
	dimensions = page;
} finally {
	rmSync(scratch, { recursive: true, force: true });
}
const ownedExit = process.platform === 'win32' ? null : await observeScopedEngineExit(scope);
if (process.platform === 'win32') assert.deepEqual(ownedBrowserPids(), []);
console.log(JSON.stringify({ revision: process.env.GITHUB_SHA ?? null, target: target.id, engineVersion: engine.version,
	workerSha256, pageMm: dimensions, ownedOrphans: 0, ...(ownedExit === null ? {} : { ownedExit }) }, null, 2));
