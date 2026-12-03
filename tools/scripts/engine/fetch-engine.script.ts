#!/usr/bin/env bun
// Fetch the pinned Chrome-for-Testing headless-shell engine into .cache/yampdf/engine.
// Policy: verified provenance + SHA-256 before use (docs/planning/05-runtime-security.md).
// NEVER use the host's desktop Chrome under WSL: it pops keyring/password dialogs.
// Headless shell has no UI. Bump the pin deliberately and record in S0-RESULTS.md.
// Tools convention §3.1 (TS + Bun). Replaces scripts/fetch-engine.sh.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, createWriteStream, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const VERSION = process.env.YAMPDF_CFT_VERSION ?? '158.0.8127.107';
const SHA256 = process.env.YAMPDF_CFT_SHA256 ?? 'a471489f6d63a8bf235009d2a74f4465e9adff3c79eb8620602775a284b999af';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const DEST = join(ROOT, '.cache/yampdf/engine');
const BIN = join(DEST, 'chrome-headless-shell-linux64/chrome-headless-shell');
const URL = `https://storage.googleapis.com/chrome-for-testing-public/${VERSION}/linux64/chrome-headless-shell-linux64.zip`;

mkdirSync(DEST, { recursive: true });
if (existsSync(BIN)) {
	const v = spawnSync(BIN, ['--version'], { encoding: 'utf8' });
	console.log(`engine already present: ${v.stdout?.trim()}`);
	process.exit(0);
}

console.log(`downloading ${URL}`);
const res = await fetch(URL);
if (!res.ok || !res.body) { console.error(`download failed: ${res.status}`); process.exit(1); }
const zip = join(DEST, 'chs.zip');
await pipeline(Readable.fromWeb(res.body as never), createWriteStream(zip));

const { createReadStream } = await import('node:fs');
const hash = createHash('sha256');
for await (const chunk of createReadStream(zip)) hash.update(chunk);
const digest = hash.digest('hex');
if (digest !== SHA256) {
	console.error(`CHECKSUM MISMATCH: expected ${SHA256}, got ${digest}`);
	unlinkSync(zip);
	process.exit(1);
}
console.log(`${digest}  chs.zip: OK`);
const u = spawnSync('unzip', ['-q', '-o', zip, '-d', DEST], { stdio: 'inherit' });
if (u.status !== 0) process.exit(u.status ?? 1);
unlinkSync(zip);
const v = spawnSync(BIN, ['--version'], { encoding: 'utf8' });
console.log(v.stdout?.trim());