import { expect, test } from 'bun:test';
import { parseRubyProofArgs } from './ruby-default-proof.script.ts';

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
