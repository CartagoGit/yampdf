import { expect, test } from 'bun:test';
import { verifyCratesCargoLock } from './crates-public-consumer-proof.script.ts';

const digest = 'a'.repeat(64);
const source = 'registry+https://github.com/rust-lang/crates.io-index';
const version = '0.15.0';
const row = `[[package]]\nname = "yampdf"\nversion = "${version}"\nsource = "${source}"\nchecksum = "${digest}"\n`;

test('only the exact ordinary crates.io archive is admitted by Cargo lock proof', () => {
	expect(() => verifyCratesCargoLock(row, version, digest)).not.toThrow();
	for (const lock of [row + row, row.replace(source, 'registry+https://mirror.invalid'),
		row.replace(`source = "${source}"`, ''), row.replace(digest, 'b'.repeat(64)), row.replace(version, '0.14.0')]) {
		expect(() => verifyCratesCargoLock(lock, version, digest)).toThrow('exact crates.io archive');
	}
});
