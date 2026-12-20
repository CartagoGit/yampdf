#!/usr/bin/env bun
// C++ is required here to exercise the shipped C ABI with its real consumer compiler.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { statSync, mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync, realpathSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join, resolve, posix } from 'node:path';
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


// Validate the complete bounded TAR before allowing tar to write anything.
export function inspectCppCandidateTar(archive: string, expectedRoot: string): void {
 assert.ok(statSync(archive).size <= 64 * 1024 * 1024, 'Compressed archive exceeds 64 MiB');
 const bytes = gunzipSync(readFileSync(archive), { maxOutputLength: 256 * 1024 * 1024 });
 const members = new Map<string, { type: string; link: string }>();
 let longName = '', longLink = '';
 const field = (block: Buffer, offset: number, length: number) => block.subarray(offset, offset + length).toString('utf8').replace(/\0.*$/s, '');
 const safe = (name: string) => {
  assert.ok(name && !name.startsWith('/') && !name.includes('\\') && !/[\r\n\0]/.test(name), 'Unsafe TAR path');
  const normalized = posix.normalize(name).replace(/\/$/, '');
  assert.ok(!name.split('/').includes('..') && (normalized === expectedRoot || normalized.startsWith(`${expectedRoot}/`)), 'TAR escapes expected root');
  return normalized;
 };
 let offset = 0;
 for (; offset + 512 <= bytes.length; ) {
  const block = bytes.subarray(offset, offset + 512);
  if (block.every(byte => byte === 0)) break;
  const sizeText = field(block, 124, 12).trim();
  assert.match(sizeText, /^[0-7]+$/);
  const size = Number.parseInt(sizeText, 8);
  assert.ok(Number.isSafeInteger(size) && size >= 0 && offset + 512 + size <= bytes.length, 'Truncated TAR');
  const expected = Number.parseInt(field(block, 148, 8).trim(), 8);
  const actual = block.reduce((sum, byte, index) => sum + (index >= 148 && index < 156 ? 32 : byte), 0);
  assert.equal(actual, expected, 'TAR header checksum');
  const type = field(block, 156, 1) || '0';
  const payload = bytes.subarray(offset + 512, offset + 512 + size);
  offset += 512 + Math.ceil(size / 512) * 512;
  if (type === 'L' || type === 'K') {
   assert.ok(size <= 4096, 'Oversized GNU TAR path');
   if (type === 'L') longName = payload.toString('utf8').replace(/\0.*$/s, '');
   else longLink = payload.toString('utf8').replace(/\0.*$/s, '');
   continue;
  }
  assert.ok(['0', '5', '2'].includes(type), `Unsupported TAR member type ${type}`);
  const prefix = field(block, 345, 155);
  const name = safe(longName || [prefix, field(block, 0, 100)].filter(Boolean).join('/'));
  const link = longLink || field(block, 157, 100);
  longName = ''; longLink = '';
  assert.ok(!members.has(name), 'Duplicate TAR member');
  if (type === '2') {
   assert.ok(!posix.isAbsolute(link) && !link.includes('\\') && !/[\r\n\0]/.test(link), 'Unsafe TAR symlink');
   safe(posix.join(posix.dirname(name), link));
  }
  members.set(name, { type, link });
 }
 assert.ok(offset + 1024 <= bytes.length && bytes.subarray(offset).every(byte => byte === 0), 'TAR must terminate cleanly');
 assert.ok(!longName && !longLink, 'Dangling TAR metadata');
 for (const [name, member] of members) {
  let parent = posix.dirname(name);
  while (parent !== '.') {
   assert.notEqual(members.get(parent)?.type, '2', 'TAR member traverses symlink');
   parent = posix.dirname(parent);
  }
  if (member.type === '2') assert.notEqual(members.get(posix.normalize(posix.join(posix.dirname(name), member.link)))?.type, '2', 'Chained TAR symlink');
 }
 for (const path of ['libyampdf.so', 'include/yampdf.h', 'core/contract/compatibility.json', 'SHA256SUMS']) {
  assert.equal(members.get(`${expectedRoot}/${path}`)?.type, '0', `Missing regular archive file ${path}`);
 }
}

if (import.meta.main) {
 const args = new Map(process.argv.slice(2).map(argument => {
  const index = argument.indexOf('=');
  assert.ok(index > 2, 'Use --archive=PATH --sha256=HEX --receipt=PATH');
  return [argument.slice(0, index), argument.slice(index + 1)];
 }));
 assert.equal(args.size, 3);
 const archive = resolve(args.get('--archive') ?? '');
 const expected = args.get('--sha256') ?? '';
 assert.match(expected, /^[a-f0-9]{64}$/);
 assert.ok(statSync(archive).size <= 64 * 1024 * 1024, 'Compressed archive exceeds 64 MiB');
 assert.equal(createHash('sha256').update(readFileSync(archive)).digest('hex'), expected, 'Explicit outer archive SHA256');
 const receipt = JSON.parse(readFileSync(resolve(args.get('--receipt') ?? ''), 'utf8')) as { distribution: string; archiveSha256: string; projectVersion: string; sourceCommit: string };
 assert.equal(receipt.distribution, 'local-candidate');
 assert.equal(receipt.archiveSha256, expected);
 assert.match(receipt.projectVersion, /^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/);
 assert.match(receipt.sourceCommit, /^[a-f0-9]{40}$/);
 const root = resolve(import.meta.dir, '../../..');
 const git = (args: string[]) => {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', timeout: 10_000 });
  assert.equal(result.status, 0, result.stderr); return result.stdout;
 };
 git(['merge-base', '--is-ancestor', receipt.sourceCommit, 'HEAD']);
 const sourcePackage = JSON.parse(git(['show', `${receipt.sourceCommit}:package.json`]));
 assert.equal(sourcePackage.version, receipt.projectVersion);
 // The candidate's core, header, generator and compatibility must match its recorded source.
 assert.equal(git(['diff', receipt.sourceCommit, '--', 'product/yampdf/core', 'releases/compatibility.json', 'libs/capabilities/sdk-c-source.service.ts']), '');
 const name = `yampdf-linux-x64-${receipt.projectVersion}-slim`;
 inspectCppCandidateTar(archive, name);
 const temp = mkdtempSync(join(tmpdir(), 'yampdf-cpp-archive-'));
 try {
  const extraction = spawnSync('tar', ['-xzf', archive, '--no-same-owner', '-C', temp], { encoding: 'utf8', timeout: 30_000 });
  assert.equal(extraction.status, 0, extraction.stderr);
  const packageRoot = join(temp, name);
  for (const entry of readFileSync(join(packageRoot, 'SHA256SUMS'), 'utf8').trim().split('\n')) {
   const match = /^([a-f0-9]{64})  (.+)$/.exec(entry);
   assert.ok(match, 'Malformed SHA256SUMS');
   const path = match[2]!;
   assert.ok(!posix.isAbsolute(path) && !path.split('/').includes('..') && !path.includes('\\'));
   const file = join(packageRoot, path);
   assert.ok(realpathSync(file).startsWith(`${realpathSync(packageRoot)}/`), 'Checksum target escapes archive');
   assert.ok(statSync(file).isFile(), 'Checksums must resolve to regular files');
   assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), match[1]);
  }
  const archived = readFileSync(join(packageRoot, 'core/contract/compatibility.json'), 'utf8');
  assert.equal(archived, git(['show', `${receipt.sourceCommit}:releases/compatibility.json`]));
  await smokeCppArchive(packageRoot, archive);
  const proofPath = join(root, '.cache/tmp/cpp-sdk-smoke-receipt.json');
  const proof = JSON.parse(readFileSync(proofPath, 'utf8'));
  writeFileSync(proofPath, JSON.stringify({ ...proof, sourceReceipt: receipt, invocation: process.argv.slice(2) }, null, 2));
 } finally { rmSync(temp, { recursive: true, force: true }); }
}
