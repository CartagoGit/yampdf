#!/usr/bin/env bun
import { chmod, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { productPaths } from '../../../libs/native/product-path.helper.ts';

const root = resolve(import.meta.dir, '../../..');
const packageRoot = productPaths(root).bindings.ts;
const cache = join(root, '.cache/yampdf');
const destination = join(packageRoot, 'dist');

async function writeDeclarations(directory: string): Promise<void> {
	for (const entry of await readdir(directory, { withFileTypes: true })) {
		const file = join(directory, entry.name);
		if (entry.isDirectory()) {
			await writeDeclarations(file);
		} else if (file.endsWith('.d.ts')) {
			const source = await readFile(file, 'utf8');
			const relativeImport = /(['"])(\.\.?\/[^'"]+)\.(?:ts|js)\1/g;
			await writeFile(file, source.replace(relativeImport, '$1$2.js$1'));
			await writeFile(file.replace(/\.d\.ts$/, '.d.cts'), source.replace(relativeImport, '$1$2.cjs$1'));
		}
	}
}

async function hoistPackageDeclarations(declarations: string): Promise<void> {
	const packageTypes = join(declarations, 'product/yampdf/bindings/ts/src');
	async function copyTypes(source: string, destination: string): Promise<void> {
		for (const entry of await readdir(source, { withFileTypes: true })) {
			const from = join(source, entry.name);
			const to = join(destination, entry.name);
			if (entry.isDirectory()) {
				await mkdir(to, { recursive: true });
				await copyTypes(from, to);
			} else {
				await writeFile(to, await readFile(from));
			}
		}
	}
	await copyTypes(packageTypes, declarations);
	await rm(join(declarations, 'product'), { recursive: true, force: true });
	await rm(join(declarations, 'libs'), { recursive: true, force: true });
}

await mkdir(cache, { recursive: true });
const staging = await mkdtemp(join(cache, 'ts-binding-'));
try {
	const outdir = join(staging, 'dist');
	await mkdir(outdir);
	for (const format of ['esm', 'cjs'] as const) {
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

	const installer = await Bun.build({
		entrypoints: [join(packageRoot, 'src/worker-provision.script.ts')],
		target: 'node',
		format: 'esm',
		packages: 'external',
		outdir,
		naming: 'worker-provision.js',
	});
	if (!installer.success) throw new Error('TypeScript worker installer build failed');
	const installerPath = join(outdir, 'worker-provision.js');
	await writeFile(installerPath, `#!/usr/bin/env node\n${await readFile(installerPath, 'utf8')}`);
	await chmod(installerPath, 0o755);

	const declarations = join(outdir, 'types');
	const tsc = spawnSync('bun', ['node_modules/typescript/bin/tsc', '--project',
		join(packageRoot, 'tsconfig.build.json'), '--outDir', declarations, '--rootDir', root, '--noEmitOnError'],
	{ cwd: root, stdio: 'inherit' });
	if (tsc.status !== 0) throw new Error(`declaration build failed (${tsc.status})`);
	await hoistPackageDeclarations(declarations);
	await writeDeclarations(declarations);

	await rm(destination, { recursive: true, force: true });
	await rename(outdir, destination);
} finally {
	await rm(staging, { recursive: true, force: true });
}
