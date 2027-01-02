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
		const state = ledger as unknown as {
			published: { java: string };
			components: { java: { releasedCommit: string; adoptedCoreVersion: string } };
			publicationReceipts: { java: { version: string; commit: string; archives: Array<{ name: string; sha256: string }> } };
		};
		const receipt = state.publicationReceipts.java;
		const jar = receipt.archives.find(({ name }) => name === `yampdf-java-${receipt.version}.jar`)!;
		const pom = receipt.archives.find(({ name }) => name === `yampdf-java-${receipt.version}.pom`)!;
		expect(admitted).toMatchObject({
			version: state.published.java,
			commit: state.components.java.releasedCommit,
			coreVersion: state.components.java.adoptedCoreVersion,
			sdkFilename: jar.name,
			sdkSha256: jar.sha256,
			pomFilename: pom.name,
			pomSha256: pom.sha256,
		});
		expect(admitted.workerTag).toMatch(/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u);
		expect(admitted.workerCommit).toMatch(/^[a-f0-9]{40}$/u);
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
