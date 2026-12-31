import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/** Build the same Node entry point for npm and the offline SDK gallery. */
export async function buildNodeBundle(packageRoot: string, outdir: string, format: 'esm' | 'cjs'): Promise<void> {
	const name = format === 'esm' ? 'index.js' : 'index.cjs';
	const build = await Bun.build({
		entrypoints: [join(packageRoot, 'src/index.ts')],
		target: 'node',
		format,
		packages: 'external',
		outdir,
		naming: name,
		external: ['bun:ffi'],
		plugins: format === 'cjs' ? [{
			name: 'cjs-module-location',
			setup(builder) {
				builder.onLoad({ filter: /[\\/]client\.service\.ts$/ }, async ({ path }) => ({
					// CommonJS already receives a require bound to this bundle.
					contents: (await Bun.file(path).text()).replace('createRequire(import.meta.url)', 'require'),
					loader: 'ts',
					resolveDir: dirname(path),
				}));
			},
		}] : [],
	});
	if (!build.success) {
		for (const log of build.logs) console.error(log);
		throw new Error(`TypeScript ${format} build failed`);
	}
	const output = join(outdir, name);
	const source = await readFile(output, 'utf8');
	await writeFile(output, source.replace(/^\/\/ .*\.ts$/gm, ''));
}
