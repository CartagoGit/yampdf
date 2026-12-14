import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';

export const previewStylesheetRevision = '--preview-test-stylesheet-revision';

export function capturePreviewStylesheet() {
	const root = join(import.meta.dir, '../../..');
	const sourceClientRoot = join(import.meta.dir, '../src/client');
	const sourceStylesRoot = join(sourceClientRoot, 'styles');
	const sourceStylesheet = join(sourceStylesRoot, 'style.scss');
	const original = readFileSync(sourceStylesheet);
	const cacheRoot = join(root, '.cache/yampdf');
	mkdirSync(cacheRoot, { recursive: true });
	const fixtureRoot = mkdtempSync(join(cacheRoot, 'preview-stylesheet-'));
	const copiedStylesRoot = join(fixtureRoot, 'styles');
	const copiedStylesheet = join(copiedStylesRoot, 'style.scss');
	const copiedBrand = join(fixtureRoot, 'libs/app-shell/_brand.scss');
	const servers: PreviewServer[] = [];
	const pendingCreations = new Set<Promise<PreviewServer>>();
	let cleaned = false;
	let cleanupPromise: Promise<void> | null = null;

	function copyScssTree(source: string, destination: string): void {
		mkdirSync(destination, { recursive: true });
		for (const entry of readdirSync(source, { withFileTypes: true })) {
			const from = join(source, entry.name);
			const to = join(destination, entry.name);
			if (entry.isDirectory()) copyScssTree(from, to);
			else if (entry.isFile() && entry.name.endsWith('.scss')) copyFileSync(from, to);
		}
	}

	try {
		copyScssTree(sourceStylesRoot, copiedStylesRoot);
		mkdirSync(join(fixtureRoot, 'libs/app-shell'), { recursive: true });
		copyFileSync(join(root, 'libs/app-shell/_brand.scss'), copiedBrand);
		const foundationPath = join(copiedStylesRoot, '_foundation.scss');
		const foundation = readFileSync(foundationPath, 'utf8');
		const originalBrandImport = "@use '../../../../../libs/app-shell/brand';";
		if (!foundation.includes(originalBrandImport)) throw new Error('Preview Sass foundation no longer imports the canonical brand Sass source');
		writeFileSync(foundationPath, foundation.replace(originalBrandImport, "@use '../libs/app-shell/brand';"));
		writeFileSync(join(fixtureRoot, 'app.ui.tsx'), `import ${JSON.stringify(join(sourceClientRoot, 'app.ui.tsx'))};\n`);
	} catch (error) {
		rmSync(fixtureRoot, { recursive: true, force: true });
		throw error;
	}

	const assertSourceStylesheetUnchanged = (): void => {
		if (!readFileSync(sourceStylesheet).equals(original)) {
			throw new Error('The stylesheet test modified the tracked Preview Sass source');
		}
	};
	const cleanup = (): Promise<void> => {
		if (cleanupPromise) return cleanupPromise;
		cleaned = true;
		cleanupPromise = (async () => {
			try {
				await Promise.allSettled([...pendingCreations]);
				for (const server of servers.splice(0).reverse()) await server.stopAndWaitForClientBuild();
			} finally {
				try { assertSourceStylesheetUnchanged(); }
				finally { rmSync(fixtureRoot, { recursive: true, force: true }); }
			}
		})();
		return cleanupPromise;
	};

	return {
		clientSourceRoot: fixtureRoot,
		async createServer(options: Parameters<typeof createPreviewServer>[0] = {}): Promise<PreviewServer> {
			if (cleaned) throw new Error('The Preview Sass fixture has already been cleaned up');
			const creating = (async (): Promise<PreviewServer> => {
				const server = await createPreviewServer({ ...options, clientSourceRoot: fixtureRoot });
				if (cleaned) {
					await server.stopAndWaitForClientBuild();
					throw new Error('The Preview Sass fixture was cleaned up while its server was starting');
				}
				servers.push(server);
				return server;
			})();
			pendingCreations.add(creating);
			try {
				return await creating;
			} catch (error) {
				pendingCreations.delete(creating);
				if (!cleaned) await cleanup();
				throw error;
			} finally {
				pendingCreations.delete(creating);
			}
		},
		change(): string {
			this.assertSourceStylesheetUnchanged();
			const revision = `test-${crypto.randomUUID()}`;
			const rule = Buffer.from(`\n:root { ${previewStylesheetRevision}: ${revision}; }\n`);
			writeFileSync(copiedStylesheet, Buffer.concat([original, rule]));
			return revision;
		},
		assertSourceStylesheetUnchanged,
		cleanup,
	};
}
