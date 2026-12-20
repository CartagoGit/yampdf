import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { cratePublishBody, crateSha256, inspectPublicCrate, publishCertifiedCrate } from './crates-publication.service.ts';

const dir = mkdtempSync(join(tmpdir(), 'yampdf-crates-protocol-'));
const name = 'yampdf-0.1.0';
mkdirSync(join(dir, name));
writeFileSync(join(dir, name, 'Cargo.toml'), `[package]
name = "yampdf"
version = "0.1.0"
license = "BSD-3-Clause"
description = "Fixture"
readme = "README.md"
[dependencies.foo]
version = "1"
package = "bar"
default-features = false
features = ["x"]
[target."cfg(unix)".dev-dependencies]
baz = "2"
`);
writeFileSync(join(dir, name, 'README.md'), 'fixture readme');
const archiveFile = join(dir, 'fixture.crate');
const tar = Bun.spawnSync(['tar', '-czf', archiveFile, '-C', dir, name]);
if (tar.exitCode !== 0) throw new Error('Cannot create crate protocol fixture');
const archive = readFileSync(archiveFile);
const digest = crateSha256(archive);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test('Cargo length framing keeps exact compressed bytes and dependencies', () => {
	const body = cratePublishBody(archive, '0.1.0', digest);
	const length = body.readUInt32LE(0);
	const metadata = JSON.parse(body.subarray(4, length + 4).toString());
	expect(metadata).toMatchObject({ name: 'yampdf', vers: '0.1.0', readme: 'fixture readme', deps: [
		{ name: 'bar', explicit_name_in_toml: 'foo', version_req: '1', default_features: false, features: ['x'], kind: 'normal', target: null },
		{ name: 'baz', version_req: '2', kind: 'dev', target: 'cfg(unix)' },
	] });
	expect(body.readUInt32LE(length + 4)).toBe(archive.length);
	expect(body.subarray(length + 8).equals(archive)).toBe(true);
	expect(() => cratePublishBody(archive, '0.1.0', '0'.repeat(64))).toThrow('bytes');
});

const index = (hash = digest) => new Response(JSON.stringify({ name: 'yampdf', vers: '0.1.0', cksum: hash, yanked: false }));
const reply = (responses: Response[]) => {
	const calls: { url: string; options?: RequestInit }[] = [];
	const request = (async (url: string, options?: RequestInit) => {
		calls.push({ url, options });
		const response = responses.shift();
		if (!response) throw new Error('Unexpected mocked request');
		return response;
	}) as typeof fetch;
	return { request, calls };
};
test('bootstrap sends exact bytes once and verifies public index/archive', async () => {
	const mock = reply([new Response('', { status: 404 }), Response.json({ warnings: {} }), index(), new Response(new Uint8Array(archive))]);
	expect(await publishCertifiedCrate(archive, '0.1.0', digest, 'bootstrap', 'fixture-token', mock.request, async () => {})).toMatchObject({ changed: true });
	expect(mock.calls.filter(call => call.options?.method === 'PUT')).toHaveLength(1);
	expect(Buffer.from(mock.calls[1]!.options!.body as Uint8Array).equals(cratePublishBody(archive, '0.1.0', digest))).toBe(true);
});
test('existing exact version is idempotent and conflicting bytes fail closed', async () => {
	const matching = reply([index(), new Response(new Uint8Array(archive))]);
	expect(await publishCertifiedCrate(archive, '0.1.0', digest, 'bootstrap', '', matching.request)).toMatchObject({ changed: false });
	expect(matching.calls.every(call => !call.options?.method)).toBe(true);
	const conflict = reply([index('0'.repeat(64))]);
	await expect(inspectPublicCrate('0.1.0', digest, conflict.request)).rejects.toThrow('conflicts');
	const missing = reply([new Response('', { status: 404 })]);
	await expect(publishCertifiedCrate(archive, '0.1.0', digest, 'oidc', 'fixture-token', missing.request)).rejects.toThrow('mode');
});
