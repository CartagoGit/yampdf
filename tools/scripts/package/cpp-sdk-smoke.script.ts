#!/usr/bin/env bun
// C++ is required here to exercise the shipped C ABI with its real consumer compiler.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { observeScopedEngineExit } from '../rust/engine-process.helper.ts';
import { buildCSource } from '../../../libs/capabilities/sdk-c-source.service.ts';

/** Called only after the install smoke has verified the extracted archive checksums. */
export async function smokeCppArchive(packageRoot: string, archive: string): Promise<void> {
 assert.equal(process.platform, 'linux');
 assert.equal(process.arch, 'x64');
 const root = resolve(import.meta.dir, '../../..');
 const scope = `cpp-consumer-${process.pid}-${Date.now()}`;
 const consumer = mkdtempSync(join(tmpdir(), 'yampdf-cpp-'));
 const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  !key.startsWith('YAMPDF_') && !['LD_PRELOAD', 'LD_LIBRARY_PATH', 'LIBRARY_PATH', 'CPATH', 'CPLUS_INCLUDE_PATH', 'C_INCLUDE_PATH'].includes(key)));
 mkdirSync(join(consumer, 'home')); mkdirSync(join(consumer, 'tmp'));
 Object.assign(env, { HOME: join(consumer, 'home'), TMPDIR: join(consumer, 'tmp') });
 const run = (command: string, args: string[], extra: Record<string, string> = {}) => {
  const result = spawnSync(command, args, { cwd: consumer, env: { ...env, ...extra }, encoding: 'utf8', timeout: 90_000 });
  assert.equal(result.status, 0, `${command}: ${result.error?.message ?? result.stderr}`);
  return result.stdout;
 };
 const hash = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
 try {
  const verification = run(process.execPath, [join(root, 'tools/scripts/engine/fetch-engine.script.ts'), 'verify']);
  const engine = JSON.parse(verification) as { ok: boolean; path: string; version: string; sha256: string };
  assert.equal(engine.ok, true);
  const source = buildCSource({ contractVersion: 0, operation: 'render', html: '<main>YamPdf C++ ABI smoke</main>', size: 'A5', enginePolicy: 'offline', js: false, network: false });
  writeFileSync(join(consumer, 'main.cpp'), source);
  writeFileSync(join(consumer, 'probe.cpp'), '#include <yampdf.h>\n#include <cstdio>\nint main() { std::puts(yampdf_version()); }\n');
  const library = realpathSync(join(packageRoot, 'libyampdf.so'));
  const compiler = run('/usr/bin/c++', ['--version']);
  const flags = ['-std=c++17', '-Wall', '-Wextra', '-Werror', '-pedantic-errors', `-I${join(packageRoot, 'include')}`];
  for (const name of ['main', 'probe']) run('/usr/bin/c++', [...flags, join(consumer, `${name}.cpp`), library, `-Wl,-rpath,${packageRoot}`, '-o', join(consumer, name)]);
  const loader = run('/usr/bin/ldd', [join(consumer, 'main')]);
  assert.ok(loader.includes(library), 'loader must resolve the extracted library');
  const version = run(join(consumer, 'probe'), []).trim();
  const compatibility = JSON.parse(readFileSync(join(packageRoot, 'core/contract/compatibility.json'), 'utf8'));
  assert.equal(version, compatibility.components.core.version);
  run(join(consumer, 'main'), [], { YAMPDF_ENGINE: realpathSync(engine.path), YAMPDF_HOME: packageRoot, YAMPDF_OFFLINE: '1', YAMPDF_TEST_ENGINE_SCOPE: scope });
  const pdf = join(consumer, 'output.pdf');
  assert.equal(readFileSync(pdf).subarray(0, 5).toString(), '%PDF-');
  const info = run('/usr/bin/pdfinfo', [pdf]);
  assert.match(info, /Pages:\s+1\b/); assert.match(info, /Encrypted:\s+no/);
  const geometry = /Page size:\s+([\d.]+) x ([\d.]+) pts/.exec(info);
  assert.ok(geometry);
  assert.ok(Math.abs(Number(geometry[1]) * 25.4 / 72 - 148) <= 0.5);
  assert.ok(Math.abs(Number(geometry[2]) * 25.4 / 72 - 210) <= 0.5);
  assert.match(run('/usr/bin/pdftotext', [pdf, '-']), /YamPdf C\+\+ ABI smoke/);
  const cleanup = await observeScopedEngineExit(scope);
  assert.deepEqual(cleanup.finalPids, []);
  const receipt = { cleanup, status: 'passed', distribution: 'local-candidate', archive: resolve(archive), archiveSha256: hash(archive), headerSha256: hash(join(packageRoot, 'include/yampdf.h')), librarySha256: hash(library), sourceSha256: hash(join(consumer, 'main.cpp')), compiler, flags, loader, version, engine, pdfinfo: info };
  mkdirSync(join(root, '.cache/tmp'), { recursive: true });
  writeFileSync(join(root, '.cache/tmp/cpp-sdk-smoke-receipt.json'), JSON.stringify(receipt, null, 2));
  console.log(`C++17 extracted ABI receipt: ${JSON.stringify(receipt)}`);
 } finally { rmSync(consumer, { recursive: true, force: true }); }
}
