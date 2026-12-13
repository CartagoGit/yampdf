import { expect, test } from 'bun:test';
import { assertSdkVersionsMatchLedger } from './release-metadata.service.ts';

test('manifestless Go, .NET and Java packages match Release Engine ledger versions', () => {
	assertSdkVersionsMatchLedger({ go: { version: '0.1.1' }, dotnet: { version: '0.2.0' }, java: { version: '0.1.0' } }, {
		go: '0.1.1', dotnet: '0.2.0',
		java: '0.1.0',
	});
	assertSdkVersionsMatchLedger({ go: { version: '0.0.0' }, dotnet: { version: '0.0.0' }, java: { version: '0.0.0' } }, {});
	expect(() => assertSdkVersionsMatchLedger({ go: { version: '0.1.0' } }, { go: '0.2.0' }))
		.toThrow('go package metadata is 0.1.0; release ledger says 0.2.0');
	expect(() => assertSdkVersionsMatchLedger({ go: { version: '0.0.0' }, java: { version: '0.0.0' } }, { dotnet: '1.0.0' }))
		.toThrow('dotnet package metadata is (missing); release ledger says 1.0.0');
	expect(() => assertSdkVersionsMatchLedger({ go: { version: '0.0.0' }, dotnet: { version: '0.0.0' }, java: { version: '0.1.0' } }, {}))
		.toThrow('java package metadata is 0.1.0; release ledger says 0.0.0');
});
