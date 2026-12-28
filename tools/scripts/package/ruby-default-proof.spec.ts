import { expect, test } from 'bun:test';
import { inspectPublicRubyGem, parseRubyProofArgs } from './ruby-default-proof.script.ts';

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
