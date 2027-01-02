import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { git } from '../release/engine/git.helper.ts';
import { verifyCurrentPublicNpmReceipt } from './provenance.service.ts';

test('resolves the published SDK and core from their exact tags after a newer Git release', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-public-receipt-'));
	try {
		git(['init', '-q'], root);
		git(['config', 'user.email', 'test@example.invalid'], root);
		git(['config', 'user.name', 'YamPdf test'], root);
		mkdirSync(join(root, 'releases'));
		const commit = (core: string, ts: string) => {
			writeFileSync(join(root, 'releases/state.json'), JSON.stringify({ versions: { core, ts } }));
			git(['add', 'releases/state.json'], root);
			git(['commit', '-qm', `Release ${ts}`], root);
			return git(['rev-parse', 'HEAD'], root).trim();
		};
		const publishedCommit = commit('0.10.3', '0.11.6');
		git(['tag', '-a', 'v0.23.0', '-m', 'Project release'], root);
		git(['tag', '-a', 'ts/v0.11.6', '-m', 'TypeScript release'], root);
		const newer = commit('0.11.0', '0.11.7');
		git(['tag', '-a', 'v0.24.0', '-m', 'New project release'], root);
		git(['update-ref', 'refs/remotes/origin/main', newer], root);
		const receipt = {
			registry: 'npm', package: 'yampdf', version: '0.11.6', commit: publishedCommit,
			projectTag: 'v0.23.0', componentTag: 'ts/v0.11.6', file: 'yampdf-0.11.6.tgz',
			sha256: 'a'.repeat(64), integrity: 'sha512-abc=', bytes: 42,
			tarball: 'https://registry.npmjs.org/yampdf/-/yampdf-0.11.6.tgz',
			workflow: {
				repository: 'CartagoGit/yampdf', path: '.github/workflows/publish-npm.yml',
				run: 10, attempt: 1, artifactDigest: `sha256:${'b'.repeat(64)}`,
			},
		};
		const ledger = {
			published: { ts: '0.11.6' },
			components: { ts: { publishedVersion: '0.11.6', releasedVersion: '0.11.7', releasedCommit: newer } },
			lastRelease: { tag: 'v0.24.0', revision: newer },
			publicationReceipts: { ts: receipt },
		};
		expect(verifyCurrentPublicNpmReceipt(root, ledger)).toEqual({ receipt, coreVersion: '0.10.3' });
		expect(() => verifyCurrentPublicNpmReceipt(root, { ...ledger, published: { ts: '0.11.7' } })).toThrow('current certified npm publication');
		const validate = (change: Partial<typeof receipt>) => verifyCurrentPublicNpmReceipt(root, {
			...ledger, publicationReceipts: { ts: { ...receipt, ...change } },
		});
		expect(() => validate({ projectTag: 'v0.24.0' })).toThrow('point to their certified publication commit');
		expect(() => validate({ commit: newer })).toThrow('point to their certified publication commit');
		expect(() => validate({ componentTag: 'ts/v0.11.7' })).toThrow('current certified npm publication');
		expect(() => validate({ workflow: { ...receipt.workflow, repository: 'other/yampdf' } })).toThrow('current certified npm publication');

		git(['tag', '-d', 'ts/v0.11.6'], root);
		git(['tag', 'ts/v0.11.6', publishedCommit], root);
		expect(() => validate({})).toThrow('must be annotated');
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
