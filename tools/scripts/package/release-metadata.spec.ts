import { expect, test } from 'bun:test';
import { assertSdkVersionsMatchLedger, requireArchiveReleaseVersion } from './release-metadata.service.ts';

test('slim archive metadata uses the exact Release Engine version', () => {
	for (const version of ['0.20.0', '0.1.8-alpha.1', '0.10.2-beta.2']) {
		expect(requireArchiveReleaseVersion(version, 'Archive')).toBe(version);
	}
	for (const value of [
		undefined, 1, '01.2.3', '1.2.3-SNAPSHOT', '1.2.3-alpha.01', '1.2.3-beta.1\n',
		'1.2.3-rc.1', '1.2.3+build', '9007199254740992.0.0',
	]) {
		expect(() => requireArchiveReleaseVersion(value, 'Archive')).toThrow('Archive requires a canonical Release Engine version');
	}
});

test('manifestless Go, .NET and Java packages match Release Engine ledger versions', () => {
	assertSdkVersionsMatchLedger({ go: { version: '0.1.1' }, dotnet: { version: '0.2.0' }, java: { version: '0.1.0' } }, {
		go: '0.1.1', dotnet: '0.2.0',
		java: '0.1.0',
	});
	assertSdkVersionsMatchLedger({ go: { version: '0.0.0' }, dotnet: { version: '0.0.0' }, java: { version: '0.0.0' } }, {});
	assertSdkVersionsMatchLedger({ go: { version: '0.0.0' }, dotnet: { version: '0.0.0' }, java: { version: '0.1.8-alpha.1' } }, { java: '0.1.8-alpha.1' });
	expect(() => assertSdkVersionsMatchLedger({ go: { version: '0.0.0' }, dotnet: { version: '0.0.0' }, java: { version: '0.1.8-beta.1' } }, { java: '0.1.8-alpha.1' }))
		.toThrow('java package metadata is 0.1.8-beta.1; release ledger says 0.1.8-alpha.1');
	expect(() => assertSdkVersionsMatchLedger({ go: { version: '0.1.0' } }, { go: '0.2.0' }))
		.toThrow('go package metadata is 0.1.0; release ledger says 0.2.0');
	expect(() => assertSdkVersionsMatchLedger({ go: { version: '0.0.0' }, java: { version: '0.0.0' } }, { dotnet: '1.0.0' }))
		.toThrow('dotnet package metadata is (missing); release ledger says 1.0.0');
	expect(() => assertSdkVersionsMatchLedger({ go: { version: '0.0.0' }, dotnet: { version: '0.0.0' }, java: { version: '0.1.0' } }, {}))
		.toThrow('java package metadata is 0.1.0; release ledger says 0.0.0');
});
