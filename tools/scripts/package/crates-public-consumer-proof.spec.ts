import { expect, test } from 'bun:test';
import { assertCrateCliInspection, assertCrateCliVersion, hasStandaloneCrateCli, verifyCratesCargoLock } from './crates-public-consumer-proof.script.ts';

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

test('the certified manifest determines whether standalone CLI evidence is required', () => {
	const old = '[package]\nname = "yampdf"\n[[bin]]\nname = "yampdf-worker"\n';
	expect(hasStandaloneCrateCli(old)).toBe(false);
	expect(hasStandaloneCrateCli(old + '[[bin]]\nname = "yampdf-engine"\n')).toBe(false);
	expect(hasStandaloneCrateCli(old + '[[bin]]\nname = "yampdf"\n')).toBe(true);
});

test('native CLI version and inspection output must identify the exact tested package and page count', () => {
	expect(() => assertCrateCliVersion('{"coreVersion":"0.15.0","contractVersion":0}', version, 0)).not.toThrow();
	expect(() => assertCrateCliInspection('{"pages":1}')).not.toThrow();
	for (const result of ['null', '{}', '{"coreVersion":"0.14.0","contractVersion":0}', '{"coreVersion":"0.15.0","contractVersion":"0"}', '{"coreVersion":"0.15.0","contractVersion":1}']) {
		expect(() => assertCrateCliVersion(result, version, 0)).toThrow('wrong package or contract version');
	}
	for (const result of ['null', '{}', '{"pages":"1"}', '{"pages":2}']) {
		expect(() => assertCrateCliInspection(result)).toThrow('did not report one page');
	}
});
