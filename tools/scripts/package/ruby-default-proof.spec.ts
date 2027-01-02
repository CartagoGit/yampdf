import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { inspectPublicRubyGem, observePublicRubyGem, parseRubyProofArgs } from './ruby-default-proof.script.ts';

const args = ['--version=0.1.0', `--commit=${'a'.repeat(40)}`, `--sha256=${'b'.repeat(64)}`, '--output=/checkpoint/ruby.json'];

test('requires exact source and artifact identity in both Ruby proof modes', () => {
	expect(parseRubyProofArgs(args)).toMatchObject({ version: '0.1.0', candidate: undefined });
	expect(parseRubyProofArgs([...args, '--candidate=/checkpoint/yampdf-0.1.0.gem']))
		.toMatchObject({ candidate: '/checkpoint/yampdf-0.1.0.gem' });
	for (const missing of args) expect(() => parseRubyProofArgs(args.filter(arg => arg !== missing))).toThrow();
	for (const option of ['--candidate=relative.gem', '--publish', '--version=0.2.0']) {
		expect(() => parseRubyProofArgs([...args, option])).toThrow();
	}
});

test('requires exact unyanked RubyGems metadata before fetching a public gem', async () => {
	const version = '0.1.0';
	const sha = 'a'.repeat(64);
	const source_code_uri = 'https://github.com/CartagoGit/yampdf/tree/commit/product/yampdf/bindings/ruby';
	const metadata = { name: 'yampdf', platform: 'ruby', yanked: false, version, sha, source_code_uri };
	const request = (response: Response) => async () => response;
	const observe = (response: Response) => inspectPublicRubyGem(version, sha, source_code_uri, request(response));
	await expect(observe(Response.json(metadata))).resolves.toMatchObject({ sha256: sha, source: source_code_uri });
	for (const changed of [{ yanked: true }, { platform: 'java' }, { sha: 'b'.repeat(64) }, { source_code_uri: '' }]) {
		await expect(observe(Response.json({ ...metadata, ...changed }))).rejects.toThrow('differs from the admitted package');
	}
	await expect(observe(new Response(null, { status: 404 }))).rejects.toThrow('HTTP 404');
	await expect(observe(new Response(' '.repeat(64 * 1024 + 1)))).rejects.toThrow('size limit');
});


test('public Ruby observation requires both exact immutable bytes and registry metadata', async () => {
	const version = '0.1.0';
	const bytes = 'certified gem bytes';
	const sha = createHash('sha256').update(bytes).digest('hex');
	const archive = { sha256: sha, bytes: bytes.length };
	const source = 'https://github.com/CartagoGit/yampdf/tree/commit/product/yampdf/bindings/ruby';
	const metadata = { name: 'yampdf', platform: 'ruby', yanked: false, version, sha, source_code_uri: source };
	const observe = (meta: Response, gem: Response) => observePublicRubyGem(version, archive, source, async (url, options) => {
		expect(options.credentials).toBe('omit');
		expect(options.redirect).toBe('error');
		if (url.startsWith('https://rubygems.org/api/v2/')) return meta;
		expect(url).toBe('https://rubygems.org/gems/yampdf-0.1.0.gem');
		return gem;
	});
	const unavailable = (status: number) => new Response(null, { status });
	await expect(observe(Response.json(metadata), new Response(bytes))).resolves.toMatchObject({ status: 'verified', archive });
	await expect(observe(unavailable(404), unavailable(404))).resolves.toEqual({ status: 'missing', archiveHttpStatus: 404, metadataHttpStatus: 404 });
	await expect(observe(unavailable(404), unavailable(403))).resolves.toEqual({ status: 'unconfirmed', archiveHttpStatus: 403, metadataHttpStatus: 404 });
	await expect(observe(Response.json(metadata), unavailable(404))).resolves.toMatchObject({ status: 'unconfirmed' });
	await expect(observe(unavailable(404), new Response(bytes))).resolves.toMatchObject({ status: 'unconfirmed' });
	await expect(observe(Response.json(metadata), new Response('false gem bytes     '.slice(0, bytes.length)))).rejects.toThrow('archive differs');
	await expect(observe(Response.json(metadata), new Response(bytes + '.'))).rejects.toThrow('exceeds the admitted size');
	await expect(observe(Response.json({ ...metadata, yanked: true }), new Response(bytes))).rejects.toThrow('metadata differs');
	await expect(observe(Response.json(metadata), unavailable(503))).rejects.toThrow('HTTP 503');
});
