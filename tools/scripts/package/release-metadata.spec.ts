import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { assertSdkVersionsMatchLedger, requireArchiveReleaseVersion, slimArchiveSdkMetadata } from './release-metadata.service.ts';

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

test('slim archive metadata uses staged runtime ranges and only lists included SDKs', () => {
	const stage = mkdtempSync(join(tmpdir(), 'yampdf-slim-metadata-'));
	const write = (member: string, contents: string) => {
		const path = join(stage, 'bindings', member);
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, contents);
	};
	try {
		write('ts/package.json', JSON.stringify({ engines: { node: '>=18' } }));
		write('python/pyproject.toml', '[project]\nrequires-python = ">=3.8"\n');
		write('php/composer.json', JSON.stringify({ require: { php: '>=7.4' } }));
		expect(slimArchiveSdkMetadata(stage, null)).toEqual({
			node: '>=18', python: '>=3.8', php: '>=7.4', optionalBindings: [],
		});

		write('ts/package.json', JSON.stringify({ engines: { node: '^20 || >=22' } }));
		write('python/pyproject.toml', '[project]\nrequires-python = ">=3.9,<4"\n');
		write('php/composer.json', JSON.stringify({ require: { php: '^8.1' } }));
		write('go/go.mod', 'module example.invalid/yampdf\n');
		write('dotnet/src/YamPdf.csproj', '<Project />');
		expect(() => slimArchiveSdkMetadata(stage, '0.3.8')).toThrow('requires the staged YamPdf JAR');
		write('java/lib/yampdf-java.jar', 'fixture');
		expect(slimArchiveSdkMetadata(stage, '0.3.8')).toEqual({
			node: '^20 || >=22', python: '>=3.9,<4', php: '^8.1',
			optionalBindings: [
				'- bindings/go       Go worker SDK source',
				'- bindings/dotnet   .NET worker SDK source',
				'- bindings/java     Java worker SDK source and offline JAR (archive version 0.3.8)',
			],
		});

		write('php/composer.json', JSON.stringify({ require: {} }));
		expect(() => slimArchiveSdkMetadata(stage, null)).toThrow('PHP runtime constraint');
		write('php/composer.json', JSON.stringify({ require: { php: '>=7.4\n# Fake heading' } }));
		expect(() => slimArchiveSdkMetadata(stage, null)).toThrow('PHP runtime constraint');
	} finally {
		rmSync(stage, { recursive: true, force: true });
	}
});
