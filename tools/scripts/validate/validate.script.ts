#!/usr/bin/env bun
// YamPdf local validation gate (documents stage, pre-alpha).
// Tools convention: tools/scripts/{purpose}/{name}.script.ts, TypeScript + Bun
// (PROJECT-POLICY §3.1). Checks, without network access:
//  1. Required planning/agent documents exist.
//  2. README references the real branding assets and every relative link resolves.
//  3. delendai.config.json (JSONC) parses and declares develop/main branches.
//  4. Every proposal markdown carries id/status frontmatter.
//  5. English-only rule stated in policy and agent files.
//  6. Tools convention: no .sh/.mjs tools outside documented necessity exceptions.
//  7. Repository layout: apps own manifests, libraries have no commands,
//     and app imports do not depend on repository tools.
// When product code lands, this gate grows real typecheck/test steps; until
// then it must never claim to test code that does not exist.
import { updateDirectory } from '../docs/sdk-directory.script.ts';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { loadRegistry, projectRootComposerManifest, type Registry } from '../release/engine/registry.helper.ts';
import { checkCompatibility } from '../release/engine/compatibility.service.ts';
import { phpAliasPackageFingerprint } from '../release/engine/composer-alias-qualification.service.ts';
import { managedWorkerAdoptionFromWorkingTree } from '../release/engine/php-worker-adoption.service.ts';
import { checkChangelogs } from '../release/engine/changelog_files.service.ts';
import { formatManifestVersion, parsePep440Version, parseVersion, tryParseVersion } from '../release/engine/version.helper.ts';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { productPaths } from '../../../libs/native/product-path.helper.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const product = productPaths(root);
const coreRel = relative(root, product.core).replaceAll('\\', '/');
const bindingRel = {
	ts: relative(root, product.bindings.ts).replaceAll('\\', '/'),
	python: relative(root, product.bindings.python).replaceAll('\\', '/'),
	php: relative(root, product.bindings.php).replaceAll('\\', '/'),
};
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const failures: string[] = [];
const ok = (label: string) => console.log(`  ok  ${label}`);
const fail = (label: string, why: string) => failures.push(`${label}: ${why}`);

const requiredDocs = [
	'README.md',
	'AGENTS.md',
	'CLAUDE.md',
	'.github/copilot-instructions.md',
	'docs/planning/PLAN.md',
	'docs/planning/ROADMAP.md',
	'docs/planning/RISK-ADR.md',
	'docs/planning/01-product.md',
	'docs/planning/support-matrix.json',
	'assets/branding/banner.png',
	'assets/branding/logo.png',
	'assets/branding/favicon.svg',
];

function checkStructure(): void {
	for (const rel of requiredDocs) {
		if (existsSync(join(root, rel))) ok(rel);
		else fail(rel, 'missing required file');
	}
}

function checkReadmeLinks(): void {
	const readmePath = join(root, 'README.md');
	if (!existsSync(readmePath)) { fail('README.md', 'missing'); return; }
	const text = readFileSync(readmePath, 'utf8');
	if (updateDirectory(text, root) !== text) fail('README', 'Refresh the SDK directory with bun tools/scripts/docs/sdk-directory.script.ts');
	for (const asset of ['assets/branding/banner.png']) {
		if (text.includes(asset)) ok(`README references ${asset}`);
		else fail('README', `does not reference ${asset}`);
	}
	const linkRe = /\]\(([^)#\s]+)(?:#[^)]*)?\)/gu;
	let m: RegExpExecArray | null;
	while ((m = linkRe.exec(text)) !== null) {
		const target = m[1]!;
		if (/^[a-z]+:/iu.test(target)) continue; // external URL, not checked offline
		if (!existsSync(join(root, target))) fail('README link', `${target} does not resolve`);
	}
	ok('README relative links resolve');
}

function stripJsonComments(text: string): string {
	let out = '';
	let inString = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i]!;
		if (inString) {
			out += c;
			if (c === '\\') out += text[++i] ?? '';
			else if (c === '"') inString = false;
		} else if (c === '"') {
			inString = true;
			out += c;
		} else if (c === '/' && text[i + 1] === '/') {
			while (i < text.length && text[i] !== '\n') i++;
			out += '\n';
		} else out += c;
	}
	return out;
}

function checkConfig(): void {
	const p = join(root, 'delendai.config.json');
	if (!existsSync(p)) { fail('delendai.config.json', 'missing'); return; }
	try {
		const cfg = JSON.parse(stripJsonComments(readFileSync(p, 'utf8')));
		const b = cfg.development?.branches;
		if (b?.integration === 'develop' && b?.release === 'main') ok('branches develop/main declared');
		else fail('delendai.config.json', 'development.branches must be integration=develop, release=main');
	} catch (e) {
		fail('delendai.config.json', `does not parse: ${(e as Error).message}`);
	}
}

function walkProposals(dir: string, acc: string[] = []): string[] {
	if (!existsSync(dir)) return acc;
	for (const name of readdirSync(dir)) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) walkProposals(p, acc);
		else if (name.endsWith('.md')) acc.push(p);
	}
	return acc;
}

function checkProposals(): void {
	const dir = join(root, 'docs/delendai/proposals');
	for (const p of walkProposals(dir)) {
		const text = readFileSync(p, 'utf8');
		if (/^---\r?\n[\s\S]*?\bid:\s*\S+/u.test(text) && /\bstatus:\s*\S+/u.test(text)) continue;
		fail(p.slice(root.length + 1), 'missing id/status frontmatter');
	}
	ok('proposal frontmatter');
}

function checkEnglishRule(): void {
	const carriers = [
		'docs/delendai/PROJECT-POLICY.md',
		'AGENTS.md',
		'CLAUDE.md',
		'.github/copilot-instructions.md',
	];
	for (const rel of carriers) {
		const p = join(root, rel);
		if (!existsSync(p)) { fail(rel, 'missing'); return; }
		const text = readFileSync(p, 'utf8');
		if (/english/iu.test(text)) ok(`English-only rule stated in ${rel}`);
		else fail(rel, 'does not state the English-only language rule');
	}
}

function walkFiles(dir: string, acc: string[] = []): string[] {
	if (!existsSync(dir)) return acc;
	for (const name of readdirSync(dir)) {
		if (['node_modules', 'target', 'dist'].includes(name) || name.startsWith('.')) continue;
		const path = join(dir, name);
		let isDirectory = false;
		try {
			isDirectory = statSync(path).isDirectory();
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
			throw error;
		}
		if (isDirectory) walkFiles(path, acc);
		else acc.push(path);
	}
	return acc;
}

function checkRepositoryLayout(): void {
	const startFailures = failures.length;
	const appsDir = join(root, 'apps');
	if (!existsSync(appsDir)) fail('apps/', 'application directory is missing');
	else {
		for (const app of readdirSync(appsDir).filter((name) => !name.startsWith('.'))) {
			const appRoot = join(appsDir, app);
			if (!statSync(appRoot).isDirectory()) continue;
			const label = `apps/${app}`;
			const manifestPath = join(appRoot, 'package.json');
			if (!existsSync(manifestPath)) {
				// Package managers can leave generated dependencies after an app moves.
				const [entry, ...otherEntries] = readdirSync(appRoot, { withFileTypes: true });
				if (otherEntries.length === 0 && entry?.name === 'node_modules' && (entry.isDirectory() || entry.isSymbolicLink())) continue;
				fail(label, 'missing package.json; every app must declare @yampdf/<name>');
				continue;
			}
			try {
				const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { name?: unknown };
				if (typeof manifest.name !== 'string' || !manifest.name.startsWith('@yampdf/')) {
					fail(label, `package.json name must start with @yampdf/ (found ${JSON.stringify(manifest.name)})`);
				}
			} catch (error) {
				fail(label, `package.json does not parse: ${(error as Error).message}`);
			}
			for (const path of walkFiles(appRoot)) {
				if (!/\.[cm]?[jt]sx?$/u.test(path)) continue;
				const source = readFileSync(path, 'utf8');
				const imports = /(?:\bfrom\s+|\bimport\s*(?:\(\s*)?|\brequire\(\s*)['"]([^'"]+)['"]/gu;
				for (const match of source.matchAll(imports)) {
					const specifier = match[1]!;
					const absolute = specifier.startsWith('.') ? join(dirname(path), specifier) : join(root, specifier);
					const target = absolute.slice(root.length + 1).replaceAll('\\', '/');
					if (!target.startsWith('tools/')) continue;
					fail(label, `${path.slice(root.length + 1)} imports ${target}; apps cannot import tool modules`);
				}
			}
		}
	}
	const librariesDir = join(root, 'libs');
	if (existsSync(librariesDir)) {
		for (const library of readdirSync(librariesDir).filter((name) => !name.startsWith('.'))) {
			const libraryRoot = join(librariesDir, library);
			if (!statSync(libraryRoot).isDirectory()) continue;
			for (const path of walkFiles(libraryRoot)) {
				if (!path.endsWith('.script.ts')) continue;
				fail(`libs/${library}`, `${path.slice(root.length + 1)} is a command; libraries cannot contain *.script.ts`);
			}
		}
	}
	if (failures.length === startFailures) ok('repository layout: apps, libraries and app imports follow the ownership rules');
}

function checkToolsConvention(): void {
	// PROJECT-POLICY §3.1: every source file is {name}.{type}.{ext}. Tools are
	// TypeScript+Bun under tools/; product sources (core/, bindings TS) carry
	// the same double extension. Exceptions: index.ts barrels, *.spec.ts tests.
	const policy = readFileSync(join(root, 'docs/delendai/PROJECT-POLICY.md'), 'utf8');
	if (!/tools\/scripts\/\{purpose\}\/\{name\}\.script\.ts/u.test(policy)) {
		fail('PROJECT-POLICY.md', 'does not state the tools convention (§3.1)');
		return;
	}
	if (!/Naming convention \(owner rule/u.test(policy)) {
		fail('PROJECT-POLICY.md', '§3.1 must state the repo-wide naming convention');
		return;
	}
	ok('tools convention stated in policy');
	const toolsDir = join(root, 'tools');
	if (!existsSync(toolsDir)) {
		fail('tools/', 'directory missing — tools must live under tools/');
		return;
	}
	const isBarrelOrTest = (base: string): boolean => base === 'index.ts' || base.endsWith('.spec.ts');
	const hasType = (rel: string): boolean => /\.[a-z-]+\.ts$/u.test(rel);
	for (const p of walkFiles(toolsDir)) {
		const rel = p.slice(root.length + 1);
		const base = rel.split('/').pop()!;
		if (/\.(sh|cjs)$/u.test(rel)) fail(rel, 'shell/JS tool violates §3.1 — migrate to {name}.{type}.ts');
		else if (/\.mjs$/u.test(rel)) {
			// Plain-Node smokes are a documented necessity exception: they prove
			// the transport works WITHOUT bun (version-agnostic requirement).
			const head = readFileSync(p, 'utf8').split('\n').slice(0, 12).join('\n');
			if (!/necessity|agnostic|plain Node/iu.test(head)) fail(rel, '.mjs tool lacks a necessity header (plain-Node proof)');
			else if (!/\.script\.mjs$/u.test(rel)) fail(rel, '.mjs tool must follow {name}.script.mjs');
		}
		else if (/\.ts$/u.test(rel) && !isBarrelOrTest(base) && !hasType(rel)) fail(rel, 'missing the {name}.{type}.ts double extension');
		else if (/\.(php|py)$/u.test(rel)) {
			const head = readFileSync(p, 'utf8').split('\n').slice(0, 12).join('\n');
			if (!/necessity|exercise|runtime|smoke/iu.test(head)) fail(rel, 'non-TS tool lacks a necessity header comment');
		}
	}
	// The core is Rust: core/ holds the crate (Cargo.toml, src/, tests/,
	// include/) plus the contract schema. A .ts implementation file under
	// core/src or core root fails the gate — there is no second core.
	if (!existsSync(join(product.core, 'Cargo.toml'))) fail(coreRel, `the Rust crate manifest ${coreRel}/Cargo.toml is missing`);
	for (const p of walkFiles(product.core)) {
		const rel = p.slice(root.length + 1);
		if (/\.ts$/u.test(p) && !rel.startsWith(`${coreRel}/contract/`)) fail(rel, 'TypeScript implementation under the Rust core — the core is Rust only');
	}
	ok(`${coreRel}/ is the Rust crate (no TS implementation)`);
	// Product sources: same rule (owner naming). Rust/PHP/Python bindings keep
	// their language formats per §3.1; the TS surface bindings/ts/src is audited.
	for (const productDir of [join(bindingRel.ts, 'src')]) {
		for (const p of walkFiles(join(root, productDir))) {
			const rel = p.slice(root.length + 1);
			const base = rel.split('/').pop()!;
			if (/\.ts$/u.test(rel) && !isBarrelOrTest(base) && !hasType(rel)) {
				fail(rel, 'product source missing the {name}.{type}.ts double extension (§3.1)');
			}
		}
	}
	// No stray tool scripts at the repo root legacy locations.
	for (const legacy of ['scripts', 'spike']) {
		const dir = join(root, legacy);
		if (!existsSync(dir)) continue;
		for (const p of walkFiles(dir)) {
			if (/\.(sh|mjs)$/u.test(p)) fail(p.slice(root.length + 1), `legacy tool location — migrate to tools/scripts/…`);
		}
	}
	ok('tools convention layout');
}

function checkCrossLanguagePaths(): void {
	// The ONLY worker is the native Rust binary. Every binding must reference
	// it (core/target/release/yampdf-worker); a bun/TS worker path fails this
	// gate — adapters never carry a second implementation.
	const tsBinding = join(bindingRel.ts, 'src/client.service.ts');
	const bindings = [
		tsBinding,
		join(bindingRel.python, 'src/yampdf/client.py'),
		join(bindingRel.php, 'src/Client.php'),
	];
	for (const file of bindings) {
		const p = join(root, file);
		if (!existsSync(p)) { fail(file, 'binding file missing'); continue; }
		const text = readFileSync(p, 'utf8');
		// Python uses pathlib joins — normalize separators before matching.
		const flat = text.replace(/["']\s*\/\s*["']/g, '/');
		const nativeReference = flat.includes('core/target/release/yampdf-worker')
			|| (file === tsBinding && /['"]core\/target\/release['"]\s*,\s*target\.binaryFilename/u.test(flat));
		if (!nativeReference)
			fail(file, 'binding must reference the native Rust worker under core/target/release');
		if (/worker\.service\.ts|standalone\.script\.ts/.test(text))
			fail(file, 'references a TS worker — the native worker is the only runtime');
		if (/'bun'|"bun"|\['bun'|spawn\('bun'/.test(text) && /worker/i.test(text) && file.endsWith('Client.php'))
			fail(file, 'PHP must not spawn bun for the worker');
	}
	ok('bindings reference the native Rust worker only (no TS-worker fallback)');
}

function checkDependabot(): void {
	// Libraries stay current (owner requirement): dependabot must watch the
	// Rust crate at /core and every adapter package ecosystem.
	const p = join(root, '.github/dependabot.yml');
	if (!existsSync(p)) { fail('.github/dependabot.yml', 'missing — dependency updates are not automated'); return; }
	const text = readFileSync(p, 'utf8');
	if (!/^version: 2$/mu.test(text)) fail('.github/dependabot.yml', 'must declare version: 2');
	for (const [eco, dir] of [['cargo', `/${coreRel}`], ['npm', '/'], ['pip', `/${bindingRel.python}`], ['composer', `/${bindingRel.php}`], ['github-actions', '/']] as const) {
		// Find the ecosystem entry, then require its directory line nearby.
		const i = text.indexOf(`package-ecosystem: "${eco}"`);
		if (i < 0) { fail('.github/dependabot.yml', `missing ${eco} ecosystem`); continue; }
		const block = text.slice(i, text.indexOf('package-ecosystem:', i + 1) > 0 ? text.indexOf('package-ecosystem:', i + 1) : text.length);
		if (!block.includes(`directory: "${dir}"`)) fail('.github/dependabot.yml', `missing ${eco} updates for ${dir}`);
	}
	ok('dependabot watches core/ (cargo) + npm/pip/composer/actions');
}

function checkRustNaming(): void {
	// Owner naming rule, Rust-pertinent format (policy §3.1): module
	// identifiers cannot contain points (compiler constraint), so every Rust
	// source is {name}_{type}.rs; lib.rs / main.rs / mod.rs are the resolver
	// barrels (same role as index.ts). Domain folders group responsibilities.
	const crateDir = join(product.core, 'src');
	if (!existsSync(crateDir)) { fail(`${coreRel}/src`, 'Rust crate sources missing'); return; }
	const allowed = /^(lib|main|mod)\.rs$/u;
	const typed = /^[a-z0-9]+(_[a-z0-9]+)*_[a-z]+\.rs$/u;
	let n = 0;
	for (const p of walkFiles(crateDir)) {
		const base = p.split('/').pop()!;
		if (!base.endsWith('.rs')) continue;
		n++;
		if (!allowed.test(base) && !typed.test(base)) fail(p.slice(root.length + 1), 'Rust source must be {name}_{type}.rs (points are illegal in module names) or lib/main/mod.rs');
	}
	// Architectural domains: each responsibility owns a folder with a barrel.
	for (const domain of ['contract', 'engine', 'render', 'pdf', 'io', 'styles', 'transport', 'abi']) {
		if (!existsSync(join(crateDir, domain, 'mod.rs'))) fail(`core/src/${domain}`, 'domain folder missing its mod.rs barrel');
	}
	ok(`Rust naming audited (${n} files, {name}_{type}.rs) + 8 domain folders`);
}

function checkTrackedArtifactsAndLegacyWording(): void {
	// Tests regenerate local outputs. The index tells us what a checkout
	// would deliver, including a symlink at the build directory itself.
	const r = spawnSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' });
	const tracked = (r.stdout ?? '').split('\0');
	const bytecode = tracked.filter((file) => /__pycache__|\.pyc$/u.test(file));
	if (bytecode.length > 0) fail('git index', `tracked bytecode: ${bytecode.slice(0, 3).join(', ')} — remove from version control`);
	else ok('no tracked bytecode (__pycache__/.pyc)');
	const cargoTarget = `${coreRel}/target`;
	const cargoOutput = tracked.filter((file) => file === cargoTarget || file.startsWith(`${cargoTarget}/`));
	if (cargoOutput.length > 0) fail('git index', `tracked Rust build output: ${cargoOutput.slice(0, 3).join(', ')} — remove from version control`);
	else ok('no tracked Rust build output');
	// No legacy wording ANYWHERE in product surfaces: the project reads as
	// designed from scratch (honest status: 'pre-alpha, contract v0'). Recursive
	// sweep — a hardcoded list missed bindings/ts/README.md once (reviewer
	// finding); the gate now walks every product file, not a fixed set.
	const productDirs = [relative(root, join(product.bindings.ts, '..')).replaceAll('\\', '/'), coreRel, 'apps', 'tools'];
	const productFiles = ['README.md', 'docs/packaging.md', 'docs/engine-management.md', 'docs/quality.md'];
	const offenders: string[] = [];
	const self = join(root, 'tools/scripts/validate/validate.script.ts');
	const sweep = (p: string): void => {
		if (p === self) return; // the auditor necessarily contains the literal it searches
		if (/\.(ts|py|php|json|md|toml|rs)$/u.test(p) && /PROVISIONAL/u.test(readFileSync(p, 'utf8'))) offenders.push(p.slice(root.length + 1));
	};
	for (const d of productDirs) for (const p of walkFiles(join(root, d))) sweep(p);
	for (const f of productFiles) { const p = join(root, f); if (existsSync(p)) sweep(p); }
	if (offenders.length > 0) fail('legacy wording', `PROVISIONAL in: ${offenders.slice(0, 5).join(', ')} — use pre-alpha, contract v0`);
	else ok('no legacy PROVISIONAL wording (recursive product sweep)');
}

function checkPreviewApp(): void {
	const appRoot = join(root, 'apps/preview');
	for (const path of ['package.json', 'public/index.html', 'src/client/app.ui.tsx', 'src/client/styles/style.scss', 'src/server/preview.script.ts', 'tests/preview.spec.ts']) {
		if (!existsSync(join(appRoot, path))) fail('apps/preview', `missing ${path}`);
	}
	const tracked = spawnSync('git', ['ls-files', 'apps/preview'], { cwd: root, encoding: 'utf8' });
	const generated = (tracked.stdout ?? '').split('\n').filter((path) => /\.(?:js|css|map)$/u.test(path));
	if (generated.length > 0) fail('apps/preview', `generated artifacts must not be committed: ${generated.join(', ')}`);
	else ok('apps/preview app workspace has SCSS/TSX sources and no committed generated artifacts');
}

function checkPreviewDesign(): void {
	const tests = ['apps/preview/tests/design-tokens.spec.ts', 'libs/app-shell/tests/language-icons.spec.ts'];
	// Bun treats test paths as filters and succeeds if just one file matches.
	const missing = tests.filter(path => !existsSync(join(root, path)));
	if (missing.length) {
		fail('Preview design', `missing ${missing.join(', ')}`);
		return;
	}
	const result = spawnSync(process.execPath, ['test', '--bail', ...tests], { cwd: root, encoding: 'utf8' });
	if (result.status !== 0) {
		// A mismatched selector can print the entire stylesheet. Keep the failing assertion and its location.
		const diagnostic = (result.stderr || result.error?.message || 'could not check Preview design')
			.split('\n').map(line => line.slice(0, 240)).join('\n').trim().slice(-2400);
		fail('Preview design', diagnostic);
		return;
	}
	ok('Preview theme tokens and original language artwork');
}

function checkBuildOutputExclusions(): void {
	const tsconfigPath = join(root, 'tsconfig.json');
	const settingsPath = join(root, '.vscode/settings.json');
	try {
		const tsconfig = JSON.parse(readFileSync(tsconfigPath, 'utf8')) as { exclude?: unknown };
		const excluded = new Set(Array.isArray(tsconfig.exclude) ? tsconfig.exclude.filter((path): path is string => typeof path === 'string') : []);
		for (const path of ['node_modules', '**/node_modules', 'dist', '.cache', 'core/target', '**/target']) {
			if (!excluded.has(path)) fail('build output exclusions', `tsconfig.json is missing ${path}`);
		}
	} catch (error) {
		fail('build output exclusions', `tsconfig.json does not parse: ${(error as Error).message}`);
	}
	try {
		const settings = JSON.parse(readFileSync(settingsPath, 'utf8')) as {
			'files.watcherExclude'?: Record<string, unknown>;
			'search.exclude'?: Record<string, unknown>;
		};
		for (const section of ['files.watcherExclude', 'search.exclude'] as const) {
			const excluded = settings[section] ?? {};
			for (const path of ['core/target/**', `${coreRel}/target/**`, 'dist/**']) {
				if (excluded[path] !== true) fail('build output exclusions', `.vscode/settings.json ${section} is missing ${path}`);
			}
		}
	} catch (error) {
		fail('build output exclusions', `.vscode/settings.json does not parse: ${(error as Error).message}`);
	}
	if (!failures.some((failure) => failure.startsWith('build output exclusions: '))) {
		ok('build output is excluded from the TypeScript project and the editor');
	}
}

function checkShortcuts(): void {
	// Owner ergonomics (explicit request): bun run preview and the other
	// owner-facing commands are package.json shortcuts to real tool paths.
	const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts?: Record<string, string> };
	const scripts = pkg.scripts ?? {};
	const previewPkg = JSON.parse(readFileSync(join(root, 'apps/preview/package.json'), 'utf8')) as {
		scripts?: Record<string, string>;
		dependencies?: Record<string, string>;
		devDependencies?: Record<string, string>;
	};
	const previewScripts = previewPkg.scripts ?? {};
	if (!previewPkg.dependencies?.sass || previewPkg.devDependencies?.sass) {
		fail('apps/preview/package.json', 'sass must be an app runtime dependency');
	}
	const delegated: Record<string, { command: string; script: string; target: string; path: string }> = {
		preview: {
			command: 'bun install --frozen-lockfile && bun run --cwd apps/preview dev',
			script: 'dev',
			target: 'src/server/preview.script.ts',
			path: 'apps/preview/src/server/preview.script.ts',
		},
		'test:preview': {
			command: 'bun install --frozen-lockfile && bun run --cwd apps/preview test',
			script: 'test',
			target: 'tests/*.spec.ts',
			path: 'apps/preview/tests',
		},
	};
	for (const [name, expected] of Object.entries(delegated)) {
		const cmd = scripts[name];
		if (cmd !== expected.command) fail('package.json', `shortcut ${name} must delegate with: ${expected.command}`);
		const workspaceCmd = previewScripts[expected.script];
		if (!workspaceCmd) fail('apps/preview/package.json', `missing workspace shortcut: ${expected.script}`);
		else if (!workspaceCmd.includes(expected.target)) fail('apps/preview/package.json', `shortcut ${expected.script} does not point at ${expected.target}`);
		else if (!existsSync(join(root, expected.path))) fail('apps/preview/package.json', `shortcut ${expected.script} target missing: ${expected.path}`);
	}
	const required: Record<string, string> = {
		build: 'tools/scripts/rust/build.script.ts',
		validate: 'tools/scripts/validate/validate.script.ts',
		test: 'tools/scripts/rust/fixtures.script.ts',
		'test:pdf': 'tools/scripts/rust/pdf-parity.script.ts',
		'test:engine': 'tools/scripts/rust/engine-parity.script.ts',
		'test:worker': 'tools/scripts/rust/worker-parity.script.ts',
		package: 'tools/scripts/package/build-package.script.ts',
		'release:plan': 'tools/scripts/release/engine/plan.script.ts',
		smoke: 'tools/scripts/package/smoke-install.script.ts',
	};
	for (const [name, target] of Object.entries(required)) {
		const cmd = scripts[name];
		if (!cmd) { fail('package.json', `missing shortcut: bun run ${name}`); continue; }
		if (!cmd.includes(target)) fail('package.json', `shortcut ${name} does not point at ${target}`);
		else if (!existsSync(join(root, target))) fail('package.json', `shortcut ${name} target missing: ${target}`);
	}
	ok('owner shortcuts present (preview/build/validate/test/test:*/package/smoke/release:plan)');
}

function checkWorkflows(): void {
	// S12 tiered CI: every workflow parses as YAML (structural sanity without
	// a YAML dep: balanced indentation + required keys) and the design audit
	// runs as its own tool (tools/scripts/ci/workflows.script.ts).
	const wfDir = join(root, '.github/workflows');
	if (!existsSync(wfDir)) { fail('.github/workflows', 'missing'); return; }
	const names = readdirSync(wfDir).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'));
	for (const required of ['pr.yml', 'nightly.yml', 'release.yml']) {
		if (!names.includes(required)) fail('.github/workflows', `missing tiered workflow ${required}`);
	}
	if (names.includes('validate.yml')) fail('.github/workflows', 'monolithic validate.yml must be retired (tiered CI replaces it)');
	for (const n of names) {
		const text = readFileSync(join(wfDir, n), 'utf8');
		if (!/^name: /mu.test(text)) fail(n, 'workflow missing name:');
		if (!/^on:/mu.test(text) && !/^"on":/mu.test(text) && !/^true:/mu.test(text)) fail(n, 'workflow missing trigger (on:)');
		if (!/^jobs:/mu.test(text)) fail(n, 'workflow missing jobs:');
		if (/\t/u.test(text)) fail(n, 'YAML must not contain tabs');
	}
	const prWorkflow = readFileSync(join(wfDir, 'pr.yml'), 'utf8');
	if (!prWorkflow.includes(`cargo check --locked --all-targets --manifest-path ${coreRel}/Cargo.toml`)) {
		fail('.github/workflows/pr.yml', 'core-suite missing all-target Rust compilation');
	}
	ok(`tiered workflows present (${names.join(', ')}) with name/on/jobs and all-target Rust compilation`);
}

/**
 * Every state-changing route of the preview server must be GUARDED.
 *
 * The preview binds 127.0.0.1 and exposes routes that render a document,
 * run a projection and write a file. The guard is the only thing that
 * keeps a page in the user's browser — or a rebound name on the network —
 * from reaching them, and the origin check used to cover two routes out
 * of seven.
 *
 * A rule that is only written down is a rule that decays: the next route
 * someone adds would be unguarded and nothing would say so. This check
 * compares the two declarations the server itself uses — the routes it
 * handles with a state-changing method, and the set it declares as
 * guarded — and fails when one is missing from the other.
 */
function checkPreviewGuardedRoutes(): void {
	const serverPath = join(root, 'apps/preview/src/server/preview.script.ts');
	if (!existsSync(serverPath)) { fail('preview guard', 'the preview server source is missing'); return; }
	const source = readFileSync(serverPath, 'utf8');

	// The routes the server handles with a state-changing method.
	const postRoutes = new Set<string>();
	for (const match of source.matchAll(/url\.pathname === '(\/api\/[^']+)' && req\.method === 'POST'/g)) {
		postRoutes.add(match[1]!);
	}

	// The set the server declares as guarded.
	const guarded = new Set<string>();
	const declaration = /const STATE_CHANGING_ROUTES = new Map<string, string>\(\[([\s\S]*?)\]\);/.exec(source);
	if (!declaration) {
		fail('preview guard', 'the preview server declares no STATE_CHANGING_ROUTES set — the guarded routes are not declared at all');
		return;
	}
	for (const match of declaration[1]!.matchAll(/\['(\/api\/[^']+)',\s*'[^']*'\]/g)) {
		guarded.add(match[1]!);
	}

	// A check that finds nothing proves nothing: if the scan finds no
	// POST route, the server was restructured and this check is blind.
	if (postRoutes.size === 0) {
		fail('preview guard', 'no state-changing route was found in the preview server — this check cannot prove anything');
		return;
	}
	if (guarded.size === 0) {
		fail('preview guard', 'the preview server declares an empty guarded set');
		return;
	}
	const unguarded = [...postRoutes].filter((route) => !guarded.has(route)).sort();
	if (unguarded.length > 0) {
		fail('preview guard', `these state-changing routes are not guarded: ${unguarded.join(', ')} — add them to STATE_CHANGING_ROUTES`);
		return;
	}
	ok(`every state-changing route of the preview server is guarded (${postRoutes.size} routes)`);
}

/**
 * The network option must be declared, READ and APPLIED.
 *
 * The threat model (docs/planning/05-runtime-security.md) says the network
 * is disabled unless a job authorizes it. The option is the kind of thing
 * that is added to one layer and forgotten in another: declared in the
 * schema but never read, or read but never applied — and then the promise
 * is a sentence in a document rather than a behaviour.
 *
 * The three layers are checked against each other, and the check names the
 * one that dropped it.
 */
function checkNetworkOption(): void {
	const schemaPath = join(product.core, 'contract/job.schema.json');
	const contractPath = join(product.core, 'src/contract/job_contract.rs');
	const rendererPath = join(product.core, 'src/render/render_service.rs');
	for (const p of [schemaPath, contractPath, rendererPath]) {
		if (!existsSync(p)) { fail('network option', `missing ${p.slice(root.length + 1)}`); return; }
	}
	const schema = readFileSync(schemaPath, 'utf8');
	const contract = readFileSync(contractPath, 'utf8');
	const renderer = readFileSync(rendererPath, 'utf8');

	// 1. Declared: the neutral schema names the field, and it is off.
	if (!/"network"\s*:\s*\{[^}]*"default"\s*:\s*false/.test(schema)) {
		fail('network option', 'the neutral schema does not declare "network" with default false');
		return;
	}
	// 2. Read: the contract validates the field and takes it from the job.
	if (!/typed_field\(j,\s*"network"/.test(contract)) {
		fail('network option', 'the job contract does not validate the "network" field');
		return;
	}
	if (!/network:\s*j\.get\("network"\)/.test(contract)) {
		fail('network option', 'the job contract does not read the "network" field from the job');
		return;
	}
	// 3. Applied: the renderer blocks the network unless it is authorized.
	// The command name is matched EXACTLY: a substring match would still
	// accept a renamed command, and the check would pass on a renderer
	// that blocks nothing.
	if (!/"Network\.setBlockedURLs"/.test(renderer)) {
		fail('network option', 'the renderer does not block the network — the promise is not kept');
		return;
	}
	if (!/if\s*!\s*opts\.network\s*\{/.test(renderer)) {
		fail('network option', 'the renderer does not gate the blocking on the option');
		return;
	}
	ok('the network option is declared in the schema, read by the contract and applied by the renderer');
}

function checkInlinePdfContract(): void {
	const schema = JSON.parse(readFileSync(join(product.core, 'contract/job.schema.json'), 'utf8'));
	const limits = schema['x-yampdf-inline-pdf-limits'];
	const fields = ['decodedPdfBytes', 'aggregateDecodedBytes', 'requestBytes', 'pages', 'objectIds', 'estimatedGraphBytes'];
	if (!limits || fields.some((field) => !Number.isSafeInteger(limits[field]) || limits[field] <= 0)) {
		fail('inline PDF contract', 'the job schema must declare positive transport and graph limits');
		return;
	}
	const inputs = schema.properties?.inputsBase64;
	const definition = schema.definitions?.inlinePdf;
	if (inputs?.minItems !== 1 || !Number.isSafeInteger(inputs?.maxItems) || inputs.maxItems < 1
		|| definition?.type !== 'string' || definition.contentEncoding !== 'base64'
		|| inputs?.items?.$ref !== '#/definitions/inlinePdf'
		|| schema.properties?.bytesBase64?.$ref !== '#/definitions/inlinePdf') {
		fail('inline PDF contract', 'merge and inspect must share the declared base64 PDF shape');
		return;
	}
	const inlineOperations = [
		['merge', 'inputsBase64'],
		['inspect', 'bytesBase64'],
		['verifySignatures', 'bytesBase64'],
	] as const;
	for (const [operation, field] of inlineOperations) {
		const rule = schema.allOf?.find((candidate: { if?: { properties?: { operation?: { const?: string; enum?: string[] } } } }) => {
			const selector = candidate.if?.properties?.operation;
			return selector?.const === operation || selector?.enum?.includes(operation);
		});
		const alternatives = rule?.then?.oneOf;
		const hasExclusive = (required: string, forbidden: string) =>
			alternatives?.some((choice: { required?: string[]; not?: { required?: string[] } }) =>
				choice.required?.includes(required) && choice.not?.required?.includes(forbidden));
		if (!hasExclusive('inputs', field) || !hasExclusive(field, 'inputs')
			|| !rule.else?.not?.required?.includes(field)) {
			fail('inline PDF contract', `${operation} must accept exactly one of inputs or ${field}`);
			return;
		}
	}
	const generatedLimits = join(root, 'tools/scripts/bindings/inline-pdf-limits.script.ts');
	const result = spawnSync(process.execPath, [generatedLimits, '--check'], { cwd: root, encoding: 'utf8' });
	if (result.status !== 0) {
		fail('inline PDF contract', (result.stderr || result.error?.message || 'could not check generated adapter limits').trim());
		return;
	}
	ok('inline PDF forms and transport limits are declared in the neutral job schema');
}

/**
 * Release Engine consistency (owner rule: versions are NEVER edited by
 * hand). The registry declares every component; the ledger declares what
 * is actually published; the manifests carry the versions. They must agree,
 * using the engine's canonical release identity and the package format's
 * manifest spelling. A manually edited version fails this gate.
 */
function checkReleaseEngine(): void {
	const registryPath = join(root, 'releases/components.json');
	const ledgerPath = join(root, 'releases/state.json');
	const policyPath = join(root, 'releases/policy.json');
	for (const p of [registryPath, ledgerPath, policyPath]) {
		if (!existsSync(p)) { fail('releases', `missing ${p.replace(`${root}/`, '')}`); return; }
	}
	let componentRegistry: Registry;
	let ledgerVersions: Record<string, string>;
	let ledgerPublished: Record<string, string>;
	try {
		componentRegistry = loadRegistry(root);
		const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8')) as { versions: Record<string, string>; published: Record<string, string> };
		ledgerVersions = ledger.versions;
		ledgerPublished = ledger.published;
	} catch (e) {
		fail('releases', `registry/ledger not valid: ${(e as Error).message}`);
		return;
	}
	const distribution = JSON.parse(readFileSync(join(root, 'releases/distribution.json'), 'utf8')) as {
		candidateFormats: Record<string, { format: string; plannedRegistry?: string }>;
		publishers: Record<string, { packageManifest?: string }>;
		stagedPublishers?: Record<string, { format?: string; packageManifest?: string; registry?: string; registryWriteAuthorized?: boolean }>;
	};
	for (const [id, c] of Object.entries(componentRegistry.components)) {
		if (c.versionSource === 'ledger') {
			const version = ledgerVersions[id];
			if ((version !== undefined && (!tryParseVersion(version) || version === '0.0.0')) || (c.publishable && !version)) {
				fail('releases', `${id}: invalid staged release ledger version ${version}`);
			}
			const format = distribution.candidateFormats[id];
			const staged = distribution.stagedPublishers?.[id];
			const admittedStaging = staged?.registryWriteAuthorized === false && (!c.publishable || staged.registry === c.registry)
				? staged : undefined;
			const packageManifest = distribution.publishers[id]?.packageManifest ?? admittedStaging?.packageManifest;
			if (!(format?.format ?? admittedStaging?.format) || !packageManifest || !packageManifest.startsWith(`${c.path}/`)
				|| packageManifest.includes('\\') || packageManifest.includes(':') || packageManifest.includes('\0')
				|| packageManifest.split('/').some(part => !part || part === '.' || part === '..') || !existsSync(join(root, packageManifest))) {
				fail('releases', `${id}: ledger-versioned SDK requires a declared candidate format and package manifest`);
			}
			const plannedRegistry = format?.plannedRegistry ?? admittedStaging?.registry;
			if (c.publishable && (!plannedRegistry || c.registry !== plannedRegistry
				|| !c.workerManifest || !existsSync(join(root, c.workerManifest)))) {
				fail('releases', `${id}: publishable staged SDK requires its planned registry and embedded worker manifest`);
			}
			if (c.workerManifest && existsSync(join(root, c.workerManifest))) {
				try { managedWorkerAdoptionFromWorkingTree(id, c, root, true); }
				catch (error) { fail('releases', `${id}: ${error instanceof Error ? error.message : String(error)}`); }
			}
			const published = ledgerPublished[id];
			if (published !== undefined && (!c.publishable || !tryParseVersion(published))) fail('releases', `${id}: invalid staged registry publication ${published}`);
			continue;
		}
		if (!c.publishable) {
			const version = ledgerVersions[id];
			if (version !== undefined && (!c.tagPrefix || !tryParseVersion(version) || version === '0.0.0')) {
				fail('releases', `${id}: invalid Git release version ${version}`);
			}
			if (ledgerPublished[id] !== undefined) fail('releases', `${id}: registry publication is not configured`);
			continue;
		}
		if (!c.manifest || !c.versionField) { fail('releases', `${id}: publishable without manifest/versionField`); continue; }
		const manifestPath = join(root, c.manifest);
		if (!existsSync(manifestPath)) { fail('releases', `${id}: manifest missing: ${c.manifest}`); continue; }
		const raw = readFileSync(manifestPath, 'utf8');
		const m = /^version\s*=\s*"([^"]+)"/m.exec(raw) ?? /"version"\s*:\s*"([^"]+)"/.exec(raw);
		if (!m) { fail('releases', `${id}: no version field in ${c.manifest}`); continue; }
		const manifestVersion = m[1]!;
		try {
			const identity = c.kind === 'python' ? parsePep440Version(manifestVersion) : parseVersion(manifestVersion);
			if (formatManifestVersion(identity, c.kind) !== manifestVersion) {
				fail('releases', `${id}: invalid manifest version spelling ${manifestVersion}`);
			}
		} catch {
			fail('releases', `${id}: invalid manifest release version ${manifestVersion}`);
		}
		const declared = ledgerVersions[id];
		const declaredIdentity = declared === undefined ? null : tryParseVersion(declared);
		if (declared !== undefined && !declaredIdentity) fail('releases', `${id}: invalid ledger release version ${declared}`);
		// Compare in the manifest's spelling, including Python's PEP 440 projection.
		if (declaredIdentity && formatManifestVersion(declaredIdentity, c.kind) !== manifestVersion) {
			fail('releases', `${id}: manifest version ${manifestVersion} differs from the ledger ${declared} — versions are decided by the Release Engine, never by hand`);
		}
		const published = ledgerPublished[id];
		if (published !== undefined && !tryParseVersion(published)) fail('releases', `${id}: invalid published release version ${published}`);
	}
	for (const [id, c] of Object.entries(componentRegistry.components)) {
		for (const dep of c.dependsOn) {
			if (!componentRegistry.components[dep]) fail('releases', `${id}: unknown dependency ${dep}`);
		}
		if (c.publishable && !ledgerVersions[id]) fail('releases', `${id}: publishable component missing from the release ledger`);
	}
	if (componentRegistry.components.php?.composerVersionAlias) {
		if (componentRegistry.components.php.composerAliasQualification !== 'installed-default-render-v1') fail('releases', 'current PHP aliases require installed default-render qualification');
		const php = componentRegistry.components.php;
		const adapter = readFileSync(join(root, 'composer.json'), 'utf8');
		const manifest = readFileSync(join(root, php.manifest!), 'utf8');
		if (adapter !== projectRootComposerManifest(manifest, php.path, ledgerVersions.php!)) fail('releases', 'root Composer metadata must be generated from the PHP component');
	}
	if (!failures.some((f) => f.startsWith('releases: '))) ok('release engine registry, policy and ledger agree (versions are engine-decided)');
	checkPhpRuntimeSupport(ledgerPath);

	// The compatibility manifest and the per-component changelogs are
	// GENERATED: they must describe the repository as it is, never as it
	// was remembered. Both drift checks name the component at fault.
	const drift = checkCompatibility(componentRegistry, ledgerVersions, root, 'releases/compatibility.json');
	for (const d of drift) fail('releases', `${d.component}: ${d.problem}`);
	if (!drift.length) ok('compatibility manifest matches the repository (no drift)');

	const changelogProblems = checkChangelogs(componentRegistry, ledgerVersions, root);
	for (const c of changelogProblems) fail('releases', `${c.component}: ${c.problem}`);
	if (!changelogProblems.length) ok('every released component has its own changelog');
}

function checkPhpRuntimeSupport(ledgerPath: string): void {
	const manifest = JSON.parse(readFileSync(join(root, bindingRel.php, 'composer.json'), 'utf8'));
	const support = JSON.parse(readFileSync(join(root, 'docs/planning/support-matrix.json'), 'utf8')).runtimeVersions?.php;
	const floor = /^>=(\d+\.\d+)$/u.exec(manifest.require?.php ?? '')?.[1];
	if (!floor || support?.minimum !== floor) {
		fail('support matrix', 'PHP runtime minimum must match the canonical Composer requirement');
		return;
	}
	const evidence = support.matrixEvidence;
	const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8'));
	const receipt = ledger.publicationHistory?.php?.[evidence?.publicReceiptVersion];
	const qualification = ledger.composerAliasQualifications?.php?.versions?.[evidence?.publicReceiptVersion];
	const lanes = Object.keys(evidence?.lanes ?? {});
	const sha256 = /^[a-f0-9]{64}$/u;
	const commit = /^[a-f0-9]{40}$/u;
	if (receipt?.kind !== 'verified-composer-p2-publication' || receipt.version !== evidence.phpVersion
		|| receipt.publicDefaultConsumer?.version !== receipt.version || receipt.publicDefaultConsumer?.commit !== receipt.commit
		|| !sha256.test(receipt.publicDefaultConsumer?.sha256 ?? '') || !commit.test(receipt.commit)
		|| !sha256.test(evidence.packageFingerprint ?? '') || qualification?.packageFingerprint !== evidence.packageFingerprint
		|| qualification.version !== receipt.version || !commit.test(qualification.sourceCommit)
		|| !Number.isSafeInteger(evidence.run) || evidence.run <= 0 || !commit.test(evidence.sourceCommit)
		|| !Array.isArray(support.tested) || !lanes.some(lane => lane.startsWith(`${floor}.`))
		|| lanes.length !== support.tested.length || lanes.some(lane => !support.tested.includes(lane))
		|| Object.entries(evidence.lanes).some(([label, value]) => {
			const lane = value as { job: number; artifact: string; receiptSha256: string; receipt?: { schemaVersion: number; kind: string; runtime: string; platform: string; composerSourceRevision: string; warmOffline: boolean; warmIsolation: string; workerTransport: string; engine: string } };
			const artifactIdentity = typeof lane.artifact === 'string' ? /^php-runtime-(.+)-(\d+\.\d+)-(\d+)$/u.exec(lane.artifact) : null;
			return !artifactIdentity || artifactIdentity[3] !== String(evidence.run) || !Number.isSafeInteger(lane.job) || lane.job <= 0
				|| lane.receipt?.schemaVersion !== 1 || lane.receipt.kind !== 'php-runtime-matrix' || lane.receipt.composerSourceRevision !== evidence.sourceCommit
				|| !lane.receipt.runtime?.startsWith(`${artifactIdentity[2]}.`) || label !== `${lane.receipt.runtime} (${artifactIdentity[1]}, ${lane.receipt.platform})`
				|| lane.receipt.workerTransport !== 'managed-manifest-default' || lane.receipt.engine !== 'managed-manifest-default' || lane.receipt.warmOffline !== true
				|| lane.receipt.warmIsolation !== 'offline-policy-and-managed-cache-reuse; host network isolation not independently asserted'
				|| createHash('sha256').update(JSON.stringify(lane.receipt, null, 2)).digest('hex') !== lane.receiptSha256;
		})) {
		fail('support matrix', 'PHP runtime evidence must link tested lanes, exact source and historical public consumer receipt');
		return;
	}
	// Full local histories independently recompute the same package fingerprint.
	// The release workflow can use a shallow checkout; its immutable qualification
	// ledger still binds the recorded fingerprint without a network fetch.
	const git = (args: string[]) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
	const shallow = git(['rev-parse', '--is-shallow-repository']).stdout?.trim() === 'true';
	const missing: string[] = [];
	for (const revision of [evidence.sourceCommit, receipt.commit, qualification.sourceCommit]) {
		if (git(['cat-file', '-e', `${revision}^{commit}`]).status !== 0) {
			if (shallow) { missing.push(revision); continue; }
			fail('support matrix', `PHP runtime evidence commit ${revision} is absent from the local history`);
			return;
		}
		try {
			if (phpAliasPackageFingerprint(revision, root) !== evidence.packageFingerprint) throw new Error('PHP package fingerprint differs');
		} catch (error) {
			fail('support matrix', `PHP package evidence mismatch at ${revision}: ${(error as Error).message}`);
			return;
		}
	}
	ok(`PHP runtime support matches the Composer floor, exact receipts and package fingerprint${missing.length ? ` (${missing.length} historical commits use the ledger in this shallow checkout)` : ' (local history verified)'}`);
}

function checkWorkerEnvironment(): void {
	const result = spawnSync(process.execPath, ['tools/scripts/bindings/worker-environment.script.ts', '--check'], { cwd: root, encoding: 'utf8' });
	if (result.status !== 0) {
		fail('worker environment', (result.stderr || result.error?.message || 'could not check generated adapter environments').trim());
		return;
	}
	ok('generated worker environment projections match the core policy');
}

const steps: Record<string, () => void> = {
	structure: checkStructure,
	readme: checkReadmeLinks,
	language: checkEnglishRule,
	config: checkConfig,
	proposals: checkProposals,
	layout: checkRepositoryLayout,
	tools: checkToolsConvention,
	bindingPaths: checkCrossLanguagePaths,
	dependabot: checkDependabot,
	rustNaming: checkRustNaming,
	bytecode: checkTrackedArtifactsAndLegacyWording,
	apps: checkPreviewApp,
	previewDesign: checkPreviewDesign,
	buildExclusions: checkBuildOutputExclusions,
	previewGuard: checkPreviewGuardedRoutes,
	networkOption: checkNetworkOption,
	inlinePdfContract: checkInlinePdfContract,
	workerEnvironment: checkWorkerEnvironment,
	shortcuts: checkShortcuts,
	workflows: checkWorkflows,
	releaseEngine: checkReleaseEngine,
};

console.log('yampdf validate (documents stage)');
for (const [name, fn] of Object.entries(steps)) {
	if (only && name !== only) continue;
	fn();
}
if (failures.length > 0) {
	console.error(`\nFAILED (${failures.length}):`);
	for (const f of failures) console.error(`  - ${f}`);
	process.exit(1);
}
console.log('\nvalidate: PASS');
