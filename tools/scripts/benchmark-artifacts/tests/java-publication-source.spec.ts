import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import ledger from '../../../../releases/state.json';
import { verifyPublicJavaSource } from '../provenance.service.ts';

const lockPath = join(import.meta.dir, '../../benchmark/java-pdfbox-dependencies.lock.json');

describe('Java/PDFBox public provenance', () => {
	test('admits only the current Java publication receipt and exact offline PDFBox closure', async () => {
		const lock = JSON.parse(await readFile(lockPath, 'utf8')) as unknown;
		const admitted = verifyPublicJavaSource(ledger, lock);
		expect(admitted).toMatchObject({
			version: '0.3.8',
			commit: '930c0c8aa6f037129e071fd9f27c6decbb91e5e1',
			coreVersion: '0.15.0',
			workerTag: 'v0.37.0',
			workerCommit: 'b72554881b4195fcd31a447a7d772cb56bccf6d9',
			sdkFilename: 'yampdf-java-0.3.8.jar',
			sdkSha256: '800a62d3d76cfec25d259bfd8e75c673f953e17ee50a273ad310fbabbc7fcc77',
			pomFilename: 'yampdf-java-0.3.8.pom',
			pomSha256: '02ed5196c16d931039dc5509f4dd14c6a91d15d8c11e341ed0e5d4c21fd0ca55',
		});
		expect(admitted.lock.packages.map(({ artifactId, version }) => `${artifactId}@${version}`)).toEqual([
			'pdfbox@3.0.8', 'fontbox@3.0.8', 'pdfbox-io@3.0.8', 'commons-logging@1.3.5',
		]);
	});

	test('rejects stale Java publication metadata and mutated comparator pins', async () => {
		const lock = JSON.parse(await readFile(lockPath, 'utf8')) as Record<string, unknown>;
		const staleLedger = structuredClone(ledger) as typeof ledger;
		(staleLedger.published as Record<string, unknown>).java = '0.3.7';
		expect(() => verifyPublicJavaSource(staleLedger, lock)).toThrow('Java publication receipt');
		const mutableLock = structuredClone(lock) as { packages: Array<Record<string, unknown>> };
		mutableLock.packages[0]!.url = 'https://example.invalid/pdfbox-3.0.8.jar';
		expect(() => verifyPublicJavaSource(ledger, mutableLock)).toThrow('Java publication receipt');
	});
});
