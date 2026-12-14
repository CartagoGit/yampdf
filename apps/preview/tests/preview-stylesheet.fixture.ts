import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';

export const previewStylesheetRevision = '--preview-test-stylesheet-revision';

export function capturePreviewStylesheet() {
	const root = join(import.meta.dir, '../../..');
	const sourceClientRoot = join(import.meta.dir, '../src/client');
	const sourceStylesRoot = join(sourceClientRoot, 'styles');
	const sourceStylesheet = join(sourceStylesRoot, 'style.scss');
	const original = readFileSync(sourceStylesheet);
	let copiedStylesheetSource: Buffer;
	const cacheRoot = join(root, '.cache/yampdf');
	mkdirSync(cacheRoot, { recursive: true });
	const fixtureRoot = mkdtempSync(join(cacheRoot, 'preview-stylesheet-'));
	const copiedStylesRoot = join(fixtureRoot, 'styles');
	const copiedStylesheet = join(copiedStylesRoot, 'style.scss');
	const sourceSharedStylesRoot = join(root, 'libs/app-shell');
	const servers: PreviewServer[] = [];
	const pendingCreations = new Set<Promise<PreviewServer>>();
	let cleaned = false;
	let cleanupPromise: Promise<void> | null = null;

	function copiedSassPath(source: string): string {
		const stylePath = relative(sourceStylesRoot, source);
		if (stylePath !== '..' && !stylePath.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`)) return join(fixtureRoot, 'styles', stylePath);
		const sharedPath = relative(sourceSharedStylesRoot, source);
		if (sharedPath !== '..' && !sharedPath.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`)) return join(fixtureRoot, 'libs/app-shell', sharedPath);
		throw new Error(`Preview Sass fixture does not allow source module ${source}`);
	}

	function sassModulePath(from: string, specifier: string): string {
		if (specifier.startsWith('sass:')) throw new Error(`Built-in Sass module does not need fixture copying: ${specifier}`);
		const base = resolve(dirname(from), specifier);
		const candidates = [
			`${base}.scss`,
			join(dirname(base), `_${basename(base)}.scss`),
			join(base, 'index.scss'),
			join(base, '_index.scss'),
		];
		const match = candidates.find((candidate) => existsSync(candidate));
		if (!match) throw new Error(`Preview Sass fixture cannot resolve local module ${specifier} from ${from}`);
		return match;
	}

	function copySassModule(source: string, copied = new Map<string, string>()): string {
		const existing = copied.get(source);
		if (existing) return existing;
		const destination = copiedSassPath(source);
		copied.set(source, destination);
		const originalSource = readFileSync(source, 'utf8');
		const rewritten = originalSource.replace(/(@use\s+)(['"])([^'"]+)\2/gu, (_match, directive: string, quote: string, specifier: string) => {
			const copiedDependency = copySassModule(sassModulePath(source, specifier), copied);
			const reference = relative(dirname(destination), copiedDependency).replaceAll('\\', '/').replace(/(^|\/)_(?=[^/]+$)/u, '$1').replace(/\.scss$/u, '');
			return `${directive}${quote}${reference}${quote}`;
		});
		mkdirSync(dirname(destination), { recursive: true });
		writeFileSync(destination, rewritten);
		return destination;
	}

	try {
		copySassModule(join(sourceStylesRoot, 'style.scss'));
		copiedStylesheetSource = readFileSync(copiedStylesheet);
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
			writeFileSync(copiedStylesheet, Buffer.concat([copiedStylesheetSource, rule]));
			return revision;
		},
		assertSourceStylesheetUnchanged,
		cleanup,
	};
}
