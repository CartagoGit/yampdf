import { openRepositoryFixture } from '../../../libs/repository-cache/repository-cache.service.ts';
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { createHash, randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { decodeNativeImageEvidenceResult, nativeImageEvidenceMetadataLimit, nativeInspect } from '../../../libs/native/native.helper.ts';
import { createPreviewServer, publishImageEvidence, type PreviewServer } from '../src/server/preview.script.ts';
import { createPublicationIdentity } from '../src/client/publication-identity.model.ts';
import { imageEvidenceForPublication } from '../src/domain/image-evidence.model.ts';
import {
	projectionRuntimeForSdk,
	resolveBrowserProjection,
	resolveJobOnlyProjection,
	validateProjectionDraft,
	type ProjectionDocument,
} from '../src/client/projection-adapter.ui.ts';
import {
	PROJECTION_BOUNDARY_POLICY,
	PROJECTION_ENVIRONMENT_ALLOWLIST,
	PROJECTION_SERVER_RUNTIMES,
	createProjectionDeadline,
} from '../src/server/projection-boundary.model.ts';
import {
	buildProjectionContainerPlan,
	runProjectionProcess,
	withProjectionRunDirectory,
} from '../src/server/projection-resource.service.ts';
import {
	executeServerProjection,
	validateServerProjectionSource,
	type ServerProjectionRequest,
} from '../src/server/projection-runtime.service.ts';

const baseDocument = {
	styles: [{ type: 'css', content: 'pre{font:12pt monospace}' }],
	size: 'A4',
};
const IMAGE_EVIDENCE_FIXTURE_SOURCE = readFileSync(join(import.meta.dir, '../../../product/yampdf/core/tests/render_image_evidence_spec.rs'), 'utf8');
const IMAGE_EVIDENCE_PNG = /^const PNG_720X480_LOW_DENSITY: &str = "([^"]+)";/m.exec(IMAGE_EVIDENCE_FIXTURE_SOURCE)?.[1];
if (!IMAGE_EVIDENCE_PNG) throw new Error('The shared 720x480 image evidence fixture is missing');

function projectionRunDirectories(): Set<string> {
	return new Set(readdirSync(tmpdir(), { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && entry.name.startsWith('yampdf-projection-'))
		.map((entry) => entry.name));
}

function projectionContainerStarting(): boolean {
	return [...projectionRunDirectories()].some((directory) => readdirSync(join(tmpdir(), directory))
		.some((name) => name.startsWith(`container-yampdf-projection-${process.pid}-`) && name.endsWith('.id')));
}

async function waitForProjectionContainer(timeoutMs: number): Promise<void> {
	const expiresAt = performance.now() + timeoutMs;
	while (performance.now() < expiresAt) {
		if (projectionContainerStarting()) return;
		await new Promise((resolve) => setTimeout(resolve, 5));
	}
	throw new Error('Projection container did not start before its test deadline');
}

async function waitForOwnedProjectionContainer(beforeRuns: Set<string>, timeoutMs: number): Promise<{ runDirectory: string; containerName: string }> {
	const expiresAt = performance.now() + timeoutMs;
	while (performance.now() < expiresAt) {
		for (const runDirectory of projectionRunDirectories()) {
			if (beforeRuns.has(runDirectory)) continue;
			const cidFile = readdirSync(join(tmpdir(), runDirectory))
				.find((name) => name.startsWith(`container-yampdf-projection-${process.pid}-`) && name.endsWith('.id'));
			if (!cidFile) continue;
			const containerId = readFileSync(join(tmpdir(), runDirectory, cidFile), 'utf8').trim();
			if (containerId) {
				return {
					runDirectory,
					containerName: cidFile.slice('container-'.length, -'.id'.length),
				};
			}
		}
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
	throw new Error('Owned projection container did not start before its test deadline');
}

async function waitForProjectionDescendantProcess(containerName: string, marker: string, timeoutMs: number): Promise<void> {
	const expiresAt = performance.now() + timeoutMs;
	while (performance.now() < expiresAt) {
		const child = Bun.spawn(['/usr/bin/docker', 'top', containerName, '-eo', 'pid,args'], {
			stdin: 'ignore',
			stdout: 'pipe',
			stderr: 'ignore',
		});
		const output = await new Response(child.stdout).text();
		const exitCode = await child.exited;
		if (exitCode === 0 && output.includes(marker)) return;
		await new Promise((resolve) => setTimeout(resolve, 100));
	}
	throw new Error('Owned projection descendant did not report readiness before its test deadline');
}

async function waitForProjectionCleanup(beforeRuns: Set<string>, timeoutMs: number): Promise<void> {
	const expiresAt = performance.now() + timeoutMs;
	while (performance.now() < expiresAt) {
		if ([...projectionRunDirectories()].every((directory) => beforeRuns.has(directory))) return;
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
	throw new Error('Projection run directory cleanup did not finish before its test deadline');
}

async function projectionContainers(): Promise<Set<string>> {
	const child = Bun.spawn(['/usr/bin/docker', 'ps', '-a', '--filter', `name=yampdf-projection-${process.pid}-`, '--format', '{{.Names}}'], {
		stdin: 'ignore',
		stdout: 'pipe',
		stderr: 'ignore',
	});
	const reader = child.stdout.getReader();
	const chunks: Uint8Array[] = [];
	let byteLength = 0;
	while (true) {
		const item = await reader.read();
		if (item.done) break;
		byteLength += item.value.byteLength;
		if (byteLength > PROJECTION_BOUNDARY_POLICY.limits.stderrBytes) throw new Error('Projection container listing exceeded its test bound');
		chunks.push(item.value);
	}
	const exitCode = await child.exited;
	if (exitCode !== 0) throw new Error(`Docker container listing exited ${exitCode}`);
	const names = new TextDecoder().decode(Buffer.concat(chunks)).trim();
	return new Set(names ? names.split(/\s+/u) : []);
}

function restoreEnvironment(name: string, value: string | undefined): void {
	if (value === undefined) delete process.env[name];
	else process.env[name] = value;
}

// These positive fixtures perform real container and native rendering work
// on a shared test host. The dedicated cancellation server keeps its 200 ms budget.
const POSITIVE_PROJECTION_BUDGET_MS = 30_000;
let projectionServer: PreviewServer;
beforeAll(async () => {
	projectionServer = await createPreviewServer({ port: 0, projectionTimeoutMs: POSITIVE_PROJECTION_BUDGET_MS });
}, 120_000);
afterAll(() => projectionServer?.stopAndWaitForClientBuild());

describe('projection adapter', () => {

	test('rejects a symlinked TMPDIR that resolves inside the repository', async () => {
		const root = join(import.meta.dir, '../../..');
		const cache = join(root, '.cache/yampdf');
		mkdirSync(cache, { recursive: true });
		const target = mkdtempSync(join(cache, 'projection-tmpdir-target-'));
		const aliasRoot = mkdtempSync(join(tmpdir(), 'yampdf-projection-tmpdir-alias-'));
		const alias = join(aliasRoot, 'repository-temp');
		const originalTmpdir = process.env.TMPDIR;
		let canonicalRunDirectory: string | undefined;
		try {
			symlinkSync(target, alias, 'dir');
			process.env.TMPDIR = alias;
			await expect(withProjectionRunDirectory(root, async (runDirectory) => {
				canonicalRunDirectory = realpathSync(runDirectory);
			})).rejects.toMatchObject({ diagnostic: { code: 'IO_ERROR' } });
			expect(canonicalRunDirectory).toBeUndefined();
			expect(readdirSync(target).filter((name) => name.startsWith('yampdf-projection-'))).toEqual([]);
		} finally {
			restoreEnvironment('TMPDIR', originalTmpdir);
			rmSync(aliasRoot, { recursive: true, force: true });
			rmSync(target, { recursive: true, force: true });
		}
	});

	test('uses the canonical nearest outside TMPDIR ancestor and cleans the secured directory', async () => {
		const root = join(import.meta.dir, '../../..');
		const outsideRoot = mkdtempSync(join(tmpdir(), 'yampdf-projection-outside-root-'));
		const canonicalOutsideRoot = realpathSync(outsideRoot);
		const originalTmpdir = process.env.TMPDIR;
		let runDirectory: string | undefined;
		try {
			process.env.TMPDIR = join(outsideRoot, 'missing', 'child');
			await expect(withProjectionRunDirectory(root, async (createdDirectory) => {
				runDirectory = createdDirectory;
				expect(realpathSync(createdDirectory)).toBe(createdDirectory);
				expect(createdDirectory.startsWith(`${canonicalOutsideRoot}/`)).toBe(true);
				expect(statSync(createdDirectory).mode & 0o777).toBe(PROJECTION_BOUNDARY_POLICY.filesystem.runDirectoryMode);
			})).resolves.toBeUndefined();
			expect(runDirectory).toBeDefined();
			expect(existsSync(runDirectory!)).toBe(false);
		} finally {
			restoreEnvironment('TMPDIR', originalTmpdir);
			rmSync(outsideRoot, { recursive: true, force: true });
		}
	});

	test('plans every server runtime with exact read-only host files and bounded tmpfs scratch', async () => {
		const root = join(import.meta.dir, '../../..');
		await withProjectionRunDirectory(root, async (runDirectory) => {
			expect(runDirectory.startsWith(`${root}/`)).toBe(false);
			expect(statSync(runDirectory).mode & 0o777).toBe(PROJECTION_BOUNDARY_POLICY.filesystem.runDirectoryMode);
			const inputFile = join(runDirectory, 'input.json');
			const workerPath = join(productPaths(root).core, 'target/release/yampdf-worker');
			const enginePath = realpathSync(join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell'));
			writeFileSync(inputFile, '{}');
			for (const runtime of PROJECTION_SERVER_RUNTIMES) {
				const scriptPath = join(runDirectory, runtime === 'server-php' ? 'projection.php' : runtime === 'server-python' ? 'projection.py' : 'projection.js');
				writeFileSync(scriptPath, 'canonical source fixture');
				const input = {
					runtime,
					repositoryPath: root,
					workerPath,
					enginePath,
					runDirectory,
					scriptPath,
					containerName: `projection-plan-${runtime}`,
					environment: {
						YAMPDF_WORKER: '/untranslated/worker',
						YAMPDF_CHROME: '/untranslated/engine',
						YAMPDF_TOOLBOX_IMAGE: 'yampdf-toolbox:policy-test',
						LANG: 'en_US.UTF-8',
						LC_ALL: 'C',
						LC_CTYPE: 'C.UTF-8',
						TZ: 'UTC',
						PATH: '/usr/local/bin:/usr/bin:/bin',
						YAMPDF_ENGINE: '/host-only/engine',
						YAMPDF_NO_SANDBOX: '1',
						AWS_SECRET_ACCESS_KEY: 'synthetic-secret',
					},
					uid: 1000,
					gid: 1000,
				};
				const plan = buildProjectionContainerPlan(input);
				const args = plan.args.join('\n');
				const mounts = plan.args.filter((arg) => arg.startsWith('type=bind,'));
				expect(plan.command).toBe('/usr/bin/docker');
				expect(plan.args.at(-3)).toBe('yampdf-toolbox:policy-test');
				expect(args).toContain(`--network\n${PROJECTION_BOUNDARY_POLICY.limits.network.mode}`);
				expect(args).toContain('--read-only');
				expect(args).toContain(`--cpus\n${PROJECTION_BOUNDARY_POLICY.limits.cpuCount}`);
				expect(args).toContain(`--memory\n${PROJECTION_BOUNDARY_POLICY.limits.memoryBytes}`);
				expect(args).toContain(`--memory-swap\n${PROJECTION_BOUNDARY_POLICY.limits.memoryBytes}`);
				expect(args).toContain(`--pids-limit\n${PROJECTION_BOUNDARY_POLICY.limits.processCount}`);
				expect(args).toContain(`size=${PROJECTION_BOUNDARY_POLICY.limits.memoryBytes}`);
				expect(mounts).toEqual([
					`type=bind,source=${realpathSync(workerPath)},target=/runtime/yampdf-worker,readonly`,
					`type=bind,source=${realpathSync(enginePath)},target=/runtime/chrome-headless-shell,readonly`,
					`type=bind,source=${scriptPath},target=/projection/source,readonly`,
					`type=bind,source=${inputFile},target=/projection/data,readonly`,
				]);
				expect(args).toContain(`--tmpfs\n/tmp:rw,noexec,nosuid,nodev,size=${PROJECTION_BOUNDARY_POLICY.limits.memoryBytes}`);
				expect(args).toContain('--workdir\n/tmp');
				expect(args).not.toContain('/projection/scratch');
				expect(() => buildProjectionContainerPlan({ ...input, scriptPath: join(root, 'README.md') })).toThrow();
				expect(Object.keys(plan.environment)).toEqual([...PROJECTION_ENVIRONMENT_ALLOWLIST]);
				expect(JSON.stringify(plan.environment)).not.toContain('synthetic-secret');
				expect(plan.environment).not.toHaveProperty('YAMPDF_ENGINE');
				expect(plan.environment).not.toHaveProperty('YAMPDF_NO_SANDBOX');
				expect(plan.environment.LANG).toBe('en_US.UTF-8');
				expect(plan.environment.YAMPDF_TOOLBOX_IMAGE).toBe('yampdf-toolbox:policy-test');
				const engineBundlePath = dirname(enginePath);
				const bundled = buildProjectionContainerPlan({ ...input, enginePath: engineBundlePath, engineBundle: true });
				const bundledMount = bundled.args.find((arg) => arg.includes('target=/runtime/chrome-headless-shell,readonly'));
				expect(bundledMount).toBe(`type=bind,source=${realpathSync(engineBundlePath)},target=/runtime/chrome-headless-shell,readonly`);
				expect(bundled.environment.YAMPDF_CHROME).toBe('/runtime/chrome-headless-shell/chrome-headless-shell');
				expect(bundled.args).not.toContain(`type=bind,source=${root},target=/repository`);
			}
		});
	});

	test('charges owned run-directory cleanup to the shared deadline', async () => {
		const root = join(import.meta.dir, '../../..');
		let now = 0;
		const created = createProjectionDeadline(100, () => now);
		expect(created.ok).toBe(true);
		if (!created.ok) return;
		let runDirectory: string | undefined;
		await expect(withProjectionRunDirectory(root, async (path) => {
			runDirectory = path;
			now = 100;
		}, created.deadline)).rejects.toMatchObject({ diagnostic: { code: 'RUNTIME_TIMEOUT', message: expect.stringContaining('run directory cleanup') } });
		expect(runDirectory).toBeDefined();
		expect(existsSync(runDirectory!)).toBe(false);
	});

	test('maps browser, server and C SDK modes to distinct honest runtimes', () => {
		expect(projectionRuntimeForSdk('web-ts')).toBe('browser-ts');
		expect(projectionRuntimeForSdk('ts')).toBe('server-ts');
		expect(projectionRuntimeForSdk('js')).toBe('server-js');
		expect(projectionRuntimeForSdk('php')).toBe('server-php');
		expect(projectionRuntimeForSdk('python')).toBe('server-python');
		expect(projectionRuntimeForSdk('c')).toBe('c-job');
	});

	test('debounced draft validation separates bad JSON from bad projection source', () => {
		const valid = validateProjectionDraft('browser-ts', '[{"name":"Ada"}]', 'return { html: `<p>${item.name}</p>` };');
		expect(valid.ok).toBe(true);
		if (valid.ok) expect(valid.data).toEqual([{ name: 'Ada' }]);

		const badData = validateProjectionDraft('browser-ts', '{"name":"Ada"}', 'return { html: item.name };');
		expect(badData).toMatchObject({ ok: false, reason: 'invalid-data' });

		const badSource = validateProjectionDraft('browser-js', '[{"name":"Ada"}]', 'return { html: ;');
		expect(badSource).toMatchObject({ ok: false, reason: 'invalid-projection' });
	});

	test('browser projection runs only in browser runtimes and emits one neutral render job', () => {
		const job = resolveBrowserProjection('browser-ts', {
			data: [{ name: 'Ada', size: ['100mm', '50mm'] }],
			code: 'return { html: `<main>${item.name}</main><img src="${asset(\'logo\')}">`, size: item.size };',
			asset: (reference) => reference === 'logo' ? 'data:image/png;base64,AA==' : reference,
			baseDocument,
			repeatOrder: 'interleaved',
		});
		expect(job.repeatOrder).toBe('interleaved');
		expect(job.operation).toBe('renderBatch');
		expect(job.documents).toHaveLength(1);
		expect(job.documents[0]).toMatchObject({
			operation: 'render',
			html: '<main>Ada</main><img src="data:image/png;base64,AA==">',
			size: ['100mm', '50mm'],
			styles: baseDocument.styles,
		});
		expect(() => resolveBrowserProjection('server-php', { data: [], code: 'return { html: "x" };', baseDocument })).toThrow(/browser runtime/i);
	});

	test('C job mode never executes callback source and returns resolved renderBatch documents', () => {
		const job = resolveJobOnlyProjection({
			data: [{ name: '<unsafe>' }],
			code: 'throw new Error("callback must never run")',
			baseDocument,
			repeatOrder: 'interleaved',
		});
		expect(job.repeatOrder).toBe('interleaved');
		expect(job.operation).toBe('renderBatch');
		expect(job.documents).toHaveLength(1);
		expect(JSON.stringify(job)).not.toContain('callback');
		expect(JSON.stringify(job)).not.toContain('template');
		const document = job.documents[0] as ProjectionDocument;
		expect(document.html).toContain('&lt;unsafe&gt;');
		expect(document.styles).toEqual(baseDocument.styles);
	});

	test('browser and Bun server projections receive the equivalent base document snapshot', async () => {
		const editedBase = {
			html: '<main><h1>{{title}}</h1></main>',
			styles: [{ type: 'css', content: 'main{color:#0A1E5E}' }],
			size: 'A4' as const,
		};
		const data = [{ title: 'Portable studio', size: '100x50' }];
		const code = 'return { html: base.html.replace("{{title}}", item.title), styles: base.styles };';
		const browserJob = resolveBrowserProjection('browser-ts', {
			data,
			code,
			baseDocument: editedBase,
		});
		const serverResult = await executeServerProjection({
			runtime: 'server-ts',
			data,
			code: 'const { title }: { title: string } = item; return { html: base.html.replace("{{title}}", title), styles: base.styles };',
			assets: {},
			baseDocument: editedBase,
		});
		expect(serverResult.job).toEqual(browserJob);
		expect(serverResult.job.documents[0]).toMatchObject({
			html: '<main><h1>Portable studio</h1></main>',
			styles: editedBase.styles,
			size: ['100mm', '50mm'],
		});
	}, 30_000);

	test('native projection reports an unavailable explicitly configured renderer', async () => {
		const previousEngine = process.env.YAMPDF_ENGINE;
		const owned = mkdtempSync(join(tmpdir(), 'yampdf-projection-engine-test-'));
		try {
			process.env.YAMPDF_ENGINE = join(owned, 'missing-renderer');
			await expect(executeServerProjection({
				runtime: 'server-ts',
				data: [{}],
				code: 'return { html: "<p>Example</p>" };',
				assets: {},
				baseDocument,
			})).rejects.toMatchObject({ diagnostic: { code: 'ENGINE_UNAVAILABLE' } });
		} finally {
			restoreEnvironment('YAMPDF_ENGINE', previousEngine);
			rmSync(owned, { recursive: true, force: true });
		}
	}, 30_000);

	test('server projection renders with an external copy selected through either approved engine variable', async () => {
		const root = join(import.meta.dir, '../../..');
		const managedEngine = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
		const copiedRoot = mkdtempSync(join(tmpdir(), 'yampdf-projection-external-engine-'));
		const copiedBundle = join(copiedRoot, 'selected-bundle');
		const copiedEngine = join(copiedBundle, 'chrome-headless-shell');
		const previousEngine = process.env.YAMPDF_ENGINE;
		const previousChrome = process.env.YAMPDF_CHROME;
		try {
			cpSync(dirname(managedEngine), copiedBundle, { recursive: true });
			expect(realpathSync(copiedEngine)).not.toBe(realpathSync(managedEngine));
			expect(statSync(copiedEngine).ino).not.toBe(statSync(managedEngine).ino);
			for (const variable of ['YAMPDF_ENGINE', 'YAMPDF_CHROME'] as const) {
				if (variable === 'YAMPDF_ENGINE') {
					process.env.YAMPDF_ENGINE = copiedEngine;
					delete process.env.YAMPDF_CHROME;
				} else {
					delete process.env.YAMPDF_ENGINE;
					process.env.YAMPDF_CHROME = copiedEngine;
				}
				const result = await executeServerProjection({
					runtime: 'server-ts',
					data: [{}],
					code: 'return { html: "<main>external renderer</main>" };',
					assets: {},
					baseDocument,
				}, { timeoutMs: 30_000 });
				expect(result.info.pages).toBe(1);
				expect(result.job.documents[0]?.html).toContain('external renderer');
				expect(Buffer.from(result.pdfBase64, 'base64').subarray(0, 5).toString()).toBe('%PDF-');
			}
		} finally {
			restoreEnvironment('YAMPDF_ENGINE', previousEngine);
			restoreEnvironment('YAMPDF_CHROME', previousChrome);
			rmSync(copiedRoot, { recursive: true, force: true });
		}
	}, 45_000);

	test('denied callback path fields stop before the contained render worker starts', async () => {
		const beforeContainers = await projectionContainers();
		const beforeRuns = projectionRunDirectories();
		await expect(executeServerProjection({
			runtime: 'server-js',
			code: 'return { html: "<main>safe</main>", htmlFile: "/host/should-not-be-mounted.html" };',
			data: [{}],
			baseDocument,
		}, { timeoutMs: 30_000 })).rejects.toMatchObject({
			diagnostic: { code: 'IO_ERROR', message: expect.stringContaining('authorized') },
		});
		expect(await projectionContainers()).toEqual(beforeContainers);
		expect(projectionRunDirectories()).toEqual(beforeRuns);
	});

	test('server TS, JS, Python and PHP runtimes match the browser base snapshot and normalized job', async () => {
		const cases: Array<[ServerProjectionRequest['runtime'], string]> = [
			['server-ts', 'return { html: base.html.replace("{{title}}", item.name), styles: base.styles, imageOptimization: { mode: "none" } };'],
			['server-js', 'return { html: base.html.replace("{{title}}", item.name), styles: base.styles, imageOptimization: { mode: "none" } };'],
			['server-python', "return {'html': base['html'].replace('{{title}}', item['name']), 'styles': base['styles'], 'imageOptimization': {'mode': 'none'}}"],
			['server-php', "return ['html' => str_replace('{{title}}', $item['name'], $base['html']), 'styles' => $base['styles'], 'imageOptimization' => ['mode' => 'none']];"],
		];
		const sharedBase = {
			html: '<main><h1>{{title}}</h1></main>',
			styles: [{ type: 'css', content: 'main{font:12pt sans-serif}' }],
			size: 'A4',
			imageOptimization: { mode: 'lossy', qualityPercent: 50 } as const,
		};
		const data = [{ name: 'Same document', size: '100x50' }];
		const browser = resolveBrowserProjection('browser-ts', {
			data,
			code: cases[0]![1],
			baseDocument: sharedBase,
		});
		for (const [runtime, code] of cases) {
			const result = await executeServerProjection({ runtime, code, data, assets: {}, baseDocument: sharedBase }, { timeoutMs: 30_000 });
			expect(result.runtime).toBe(runtime);
			expect(result.job).toEqual(browser);
			expect(result.job.documents[0]).toMatchObject({
				html: '<main><h1>Same document</h1></main>',
				styles: sharedBase.styles,
				imageOptimization: sharedBase.imageOptimization,
				size: ['100mm', '50mm'],
				operation: 'render',
			});
			expect(result.pdfBase64.startsWith('JVBERi')).toBe(true);
		}
		expect(sharedBase.html).toContain('{{title}}');
	}, 60_000);

	test('JS, Python and PHP projections render selected media supplied as bounded data URLs', async () => {
		const logo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=';
		const cases: Array<[ServerProjectionRequest['runtime'], string]> = [
			['server-js', 'return { html: `<main><img src="${asset("logo")}"></main>` };'],
			['server-python', "return {'html': '<main><img src=\"' + asset('logo') + '\"></main>'}"],
			['server-php', "return ['html' => '<main><img src=\"' . $asset('logo') . '\"></main>'];"],
		];
		for (const [runtime, code] of cases) {
			const result = await executeServerProjection({
				runtime,
				code,
				data: [{}],
				assets: { logo },
				baseDocument: { imageOptimization: { mode: 'none' } },
			}, { timeoutMs: 30_000 });
			expect(result.job.documents[0]?.html).toContain(logo);
			expect(result.info.pages).toBe(1);
			expect(result.pdfBase64.startsWith('JVBERi')).toBe(true);
		}
	}, 90_000);

	test('all child runtimes receive only allowlisted variables and closed stdin', async () => {
		const secretKey = 'YAMPDF_SYNTHETIC_SECRET';
		const imageKey = 'YAMPDF_TOOLBOX_IMAGE';
		const localeKey = 'LANG';
		const original = {
			secret: process.env[secretKey],
			image: process.env[imageKey],
			locale: process.env[localeKey],
		};
		process.env[secretKey] = 'synthetic-secret-must-not-cross';
		process.env[imageKey] = 'yampdf-toolbox';
		process.env[localeKey] = 'C.UTF-8';
		const cases: Array<[ServerProjectionRequest['runtime'], string, string]> = [
			['server-ts', "return { html: [process.env.YAMPDF_SYNTHETIC_SECRET ?? 'absent', process.env.YAMPDF_TOOLBOX_IMAGE, process.env.LANG, process.getBuiltinModule('node:fs').readFileSync(0, 'utf8')].join('|') };", 'absent|yampdf-toolbox|C.UTF-8|'],
			['server-js', "return { html: [process.env.YAMPDF_SYNTHETIC_SECRET ?? 'absent', process.env.YAMPDF_TOOLBOX_IMAGE, process.env.LANG, process.getBuiltinModule('node:fs').readFileSync(0, 'utf8')].join('|') };", 'absent|yampdf-toolbox|C.UTF-8|'],
			['server-python', "import os, sys\nreturn {'html': '|'.join([os.environ.get('YAMPDF_SYNTHETIC_SECRET', 'absent'), os.environ.get('YAMPDF_TOOLBOX_IMAGE', 'missing'), os.environ.get('LANG', 'missing'), sys.stdin.read()])}", 'absent|yampdf-toolbox|C.UTF-8|'],
			['server-php', "$secret = getenv('YAMPDF_SYNTHETIC_SECRET'); return ['html' => implode('|', [$secret === false ? 'absent' : 'present', getenv('YAMPDF_TOOLBOX_IMAGE'), getenv('LANG'), stream_get_contents(STDIN)])];", 'absent|yampdf-toolbox|C.UTF-8|'],
		];
		try {
			for (const [runtime, code, expected] of cases) {
				const result = await executeServerProjection(
					{ runtime, code, data: [{}], baseDocument },
					{ timeoutMs: 30_000 },
				);
				expect(result.job.documents[0]?.html).toBe(expected);
				expect(result.job.documents[0]?.html).not.toContain('synthetic-secret-must-not-cross');
			}
		} finally {
			restoreEnvironment(secretKey, original.secret);
			restoreEnvironment(imageKey, original.image);
			restoreEnvironment(localeKey, original.locale);
		}
	}, 120_000);

	test('known over-limit stdin is rejected before the child process starts', async () => {
		const root = join(import.meta.dir, '../../..');
		const beforeRuns = projectionRunDirectories();
		const beforeContainers = await projectionContainers();
		await withProjectionRunDirectory(root, async (runDirectory) => {
			const marker = join(runDirectory, 'stdin-child-started');
			const stdinSecret = 'projection-stdin-must-not-leak';
			const stdin = Buffer.alloc(PROJECTION_BOUNDARY_POLICY.limits.inputBytes + 1, 120);
			stdin.set(Buffer.from(stdinSecret));
			const command = [
				"const fs = require('node:fs');",
				`fs.writeFileSync(${JSON.stringify(marker)}, fs.readFileSync(0));`,
				'process.stdout.write(fs.readFileSync(0));',
			].join('');
			const rejection = await runProjectionProcess(process.execPath, ['-e', command, marker], {
				environment: {},
				timeoutMs: 1_000,
				stdin,
			}).then(
				() => { throw new Error('Expected known over-limit stdin to be rejected'); },
				(error: unknown) => error,
			);
			expect(rejection).toMatchObject({
				diagnostic: {
					code: 'INVALID_INPUT',
					message: `inputBytes exceeds the projection boundary limit of ${PROJECTION_BOUNDARY_POLICY.limits.inputBytes}`,
				},
			});
			expect(String(rejection)).not.toContain(stdinSecret);
			expect(existsSync(marker)).toBe(false);
			const processCheck = Bun.spawn(['/usr/bin/pgrep', '-f', marker], {
				stdin: 'ignore',
				stdout: 'ignore',
				stderr: 'ignore',
			});
			expect(await processCheck.exited).toBe(1);
		});
		expect(projectionRunDirectories()).toEqual(beforeRuns);
		expect(await projectionContainers()).toEqual(beforeContainers);
	}, 10_000);

	test('bounded stdin is written in chunks and closed before child exit', async () => {
		const stdin = Buffer.alloc((3 * 64 * 1024) + 17);
		for (let index = 0; index < stdin.byteLength; index += 1) stdin[index] = index % 251;
		const expectedHash = createHash('sha256').update(stdin).digest('hex');
		const result = await runProjectionProcess(process.execPath, ['-e', [
			"const fs = require('node:fs');",
			"const crypto = require('node:crypto');",
			'const input = fs.readFileSync(0);',
			"process.stdout.write(`${input.length}:${crypto.createHash('sha256').update(input).digest('hex')}`);",
		].join('')], {
			environment: {},
			timeoutMs: 5_000,
			stdin,
		});
		expect(result).toEqual({ exitCode: 0, stdout: `${stdin.byteLength}:${expectedHash}`, stderr: '' });
	}, 10_000);

	test('missing toolbox image denies every runtime and validation path without host fallback', async () => {
		const imageKey = 'YAMPDF_TOOLBOX_IMAGE';
		const original = process.env[imageKey];
		const beforeRuns = projectionRunDirectories();
		process.env[imageKey] = 'yampdf-toolbox:projection-image-missing';
		const cases: Array<[ServerProjectionRequest['runtime'], string]> = [
			['server-ts', 'return { html: item.html };'],
			['server-js', 'return { html: item.html };'],
			['server-python', "return {'html': item['html']}"],
			['server-php', "return ['html' => $item['html']];"],
		];
		try {
			for (const [runtime, code] of cases) {
				await expect(executeServerProjection({ runtime, code, data: [{ html: 'x' }], baseDocument }))
					.rejects.toMatchObject({ diagnostic: { code: 'RUNTIME_UNAVAILABLE' } });
				await expect(validateServerProjectionSource(runtime, code))
					.rejects.toMatchObject({ diagnostic: { code: 'RUNTIME_UNAVAILABLE' } });
			}
			expect(projectionRunDirectories()).toEqual(beforeRuns);
		} finally {
			restoreEnvironment(imageKey, original);
		}
	}, 60_000);

	test('projection base snapshots stay immutable and equivalent across runtimes', async () => {
		const sharedBase = {
			html: '<main>base</main>',
			styles: [{ type: 'css', content: 'main{font:12pt sans-serif}' }],
			size: 'Letter',
		};
		const data = [
			{ value: '1', size: 'javascript:' },
			{ value: '2', size: ['0mm', '52mm'] },
			{ value: '3', size: '100x50' },
			{ value: '4' },
		];
		const js = 'base.html += item.value; base.styles[0].content = "changed"; item.size = "A3"; return { html: base.html, styles: base.styles };';
		const browser = resolveBrowserProjection('browser-ts', {
			data,
			code: js,
			baseDocument: sharedBase,
		});
		expect(browser.documents.map(({ html }) => html)).toEqual(data.map(() => sharedBase.html));
		expect(browser.documents.map(({ styles }) => styles)).toEqual(data.map(() => sharedBase.styles));
		expect(browser.documents.map(({ size }) => size)).toEqual([
			'Letter',
			'Letter',
			['100mm', '50mm'],
			'Letter',
		]);
		const serverCases: Array<[ServerProjectionRequest['runtime'], string]> = [
			['server-ts', js],
			['server-js', js],
			['server-python', "base['html'] += item['value']\nbase['styles'][0]['content'] = 'changed'\nitem['size'] = 'A3'\nreturn {'html': base['html'], 'styles': base['styles']}"],
			['server-php', "$base['html'] .= $item['value']; $base['styles'][0]['content'] = 'changed'; $item['size'] = 'A3'; return ['html' => $base['html'], 'styles' => $base['styles']];"],
		];
		for (const [runtime, code] of serverCases) {
			const result = await executeServerProjection({ runtime, code, data, assets: {}, baseDocument: sharedBase }, { timeoutMs: 30_000 });
			expect(result.job).toEqual(browser);
		}
		expect(sharedBase.html).toBe('<main>base</main>');
		expect(sharedBase.styles[0]?.content).toBe('main{font:12pt sans-serif}');
	}, 90_000);

	test('server projections preserve interleaved multi-page physical order in the real PDF', async () => {
		const result = await executeServerProjection({
			runtime: 'server-ts',
			code: 'return { html: `<style>@page{margin:0}.page{break-after:page}.page:last-child{break-after:auto}</style><section class="page">${item.label}1</section><section class="page">${item.label}2</section>`, size: item.size };',
			data: [
				{ label: 'A', size: ['100mm', '50mm'] },
				{ label: 'B', size: ['150mm', '50mm'] },
			],
			baseDocument: { styles: [{ type: 'css', content: '*{box-sizing:border-box}' }] },
			repeatOrder: 'interleaved',
		}, { timeoutMs: 30_000 });
		const workspace = openRepositoryFixture(join(import.meta.dir, '../../..'));
		try {
			const path = join(workspace.path, 'projection.pdf');
			writeFileSync(path, Buffer.from(result.pdfBase64, 'base64'));
			const info = nativeInspect(path);
			expect(info.pages).toBe(4);
			const widths = info.boxesMm.map((box) => box.w);
			expect(Math.round(widths[0]!)).toBe(100);
			expect(Math.round(widths[1]!)).toBe(150);
			expect(Math.round(widths[2]!)).toBe(100);
			expect(Math.round(widths[3]!)).toBe(150);
			expect(result.job.repeatOrder).toBe('interleaved');
		} finally {
			workspace.dispose();
		}
	}, 45_000);

	test('server syntax validation shares callback arguments and keeps TypeScript and JavaScript syntax distinct', async () => {
		const typed = 'const html: string = base.html; return { html, size: item.size };';
		await validateServerProjectionSource('server-ts', typed);
		await validateServerProjectionSource('server-ts', 'const message: string = "must not run during validation"; throw new Error(message);');
		await validateServerProjectionSource('server-js', 'return { html: base.html, size: item.size };');
		await validateServerProjectionSource('server-python', "return {'html': base['html'], 'size': item['size']}");
		await validateServerProjectionSource('server-php', "return ['html' => $base['html'], 'size' => $item['size']];");
		await expect(validateServerProjectionSource('server-ts', 'const html = base.html;\nconst invalid: = html;')).rejects.toMatchObject({
			diagnostic: { code: 'INVALID_INPUT', message: expect.stringMatching(/line 2, column \d+/u) },
		});
		await expect(validateServerProjectionSource('server-js', typed)).rejects.toMatchObject({
			diagnostic: { code: 'INVALID_INPUT' },
		});
		await expect(validateServerProjectionSource('server-js', 'return { html: ;')).rejects.toThrow();
		await expect(validateServerProjectionSource('server-python', 'if')).rejects.toThrow();
		await expect(validateServerProjectionSource('server-php', "return ['html' => ;];")).rejects.toThrow();
	}, 30_000);

	test('stdout, stderr and decoded job output terminate at their independent limits', async () => {
		const cases: Array<[string, string]> = [
			[`process.getBuiltinModule('node:fs').writeSync(1, Buffer.alloc(${PROJECTION_BOUNDARY_POLICY.limits.stdoutBytes + 1}, 115)); while (true) {}`, 'Projection stdout exceeded the finite byte limit'],
			[`process.getBuiltinModule('node:fs').writeSync(2, Buffer.alloc(${PROJECTION_BOUNDARY_POLICY.limits.stderrBytes + 1}, 101)); while (true) {}`, 'Projection stderr exceeded the finite byte limit'],
			[`return { html: 'd'.repeat(${PROJECTION_BOUNDARY_POLICY.limits.decodedOutputBytes + 1}) };`, `decodedOutputBytes exceeds the projection boundary limit of ${PROJECTION_BOUNDARY_POLICY.limits.decodedOutputBytes}`],
		];
		const beforeRuns = projectionRunDirectories();
		const beforeContainers = await projectionContainers();
		for (const [code, message] of cases) {
			const promise = executeServerProjection({ runtime: 'server-ts', code, data: [{}], baseDocument }, { timeoutMs: 10_000 });
			await expect(promise).rejects.toMatchObject({ diagnostic: { code: 'RUNTIME_OUTPUT_LIMIT', message } });
		}
		expect(projectionRunDirectories()).toEqual(beforeRuns);
		expect(await projectionContainers()).toEqual(beforeContainers);
	}, 45_000);

	test('server projection deadlines kill the runtime and remove temporary state', async () => {
		const beforeRuns = projectionRunDirectories();
		const beforeContainers = await projectionContainers();
		await expect(executeServerProjection({
			runtime: 'server-python',
			code: 'while True:\n    pass',
			data: [{}],
			assets: {},
			baseDocument,
		}, { timeoutMs: 3_000 })).rejects.toMatchObject({
			diagnostic: {
				code: 'RUNTIME_TIMEOUT',
				message: expect.stringMatching(/^Projection deadline expired during projection callback after \d+ ms$/u),
			},
		});
		expect(projectionRunDirectories()).toEqual(beforeRuns);
		expect(await projectionContainers()).toEqual(beforeContainers);
	});

	test('projection HTTP body intake consumes the deadline before any work can commit', async () => {
		const server = await createPreviewServer({ port: 0, projectionTimeoutMs: 200 });
		const encoder = new TextEncoder();
		try {
			for (const endpoint of ['/api/projection', '/api/projection/validate']) {
				const body = new ReadableStream<Uint8Array>({
					start(controller) {
						controller.enqueue(encoder.encode('{"runtime":"server-ts","code":"return {}"'));
					},
				});
				const response = await fetch(`${server.url}${endpoint}`, {
					method: 'POST',
					headers: { 'content-type': 'application/json', origin: server.url },
					body,
					duplex: 'half',
				} as RequestInit & { duplex: 'half' });
				expect(response.status).toBe(504);
				expect(await response.json()).toMatchObject({ ok: false, code: 'RUNTIME_TIMEOUT', operation: 'projection' });
			}
			expect(await fetch(`${server.url}/api/session`).then((result) => result.json())).toMatchObject({ hasPdf: false, revision: 0 });
		} finally {
			await server.stopAndWaitForClientBuild();
		}
	}, 10_000);

	test('client cancellation during projection source execution kills the owned runtime and cannot publish', async () => {
		const beforeRuns = projectionRunDirectories();
		const beforeContainers = await projectionContainers();
		const controller = new AbortController();
		const request: ServerProjectionRequest & { final: true } = {
			runtime: 'server-ts',
			code: "Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000); return { html: '<main>done</main>' };",
			data: [{}],
			baseDocument,
			final: true,
		};
		const response = fetch(`${projectionServer.url}/api/projection`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: projectionServer.url },
			body: JSON.stringify(request),
			signal: controller.signal,
		}).catch((error: unknown) => error);
		try {
			await waitForProjectionContainer(10_000);
			await new Promise((resolve) => setTimeout(resolve, 200));
			controller.abort();
			const result = await response;
			expect(result).toBeInstanceOf(Error);
			await waitForProjectionCleanup(beforeRuns, 5_000);
			expect(projectionRunDirectories()).toEqual(beforeRuns);
			expect(await projectionContainers()).toEqual(beforeContainers);
			expect(await fetch(`${projectionServer.url}/api/session`).then((response) => response.json())).toMatchObject({ hasPdf: false, revision: 0 });
		} finally {
			controller.abort();
		}
	}, 20_000);

	test('cancellation kills container descendants that retain inherited pipes', async () => {
		const beforeRuns = projectionRunDirectories();
		const beforeContainers = await projectionContainers();
		const controller = new AbortController();
		const descendantMarker = `projection-descendant-ready:${randomUUID()}`;
		const execution = executeServerProjection({
			runtime: 'server-js',
			code: `process.getBuiltinModule('node:child_process').spawn('/usr/local/bin/node', ['-e', 'setInterval(() => {}, 1000)', ${JSON.stringify(descendantMarker)}], { detached: true, stdio: 'inherit' }); while (true) {}`,
			data: [{}],
			baseDocument,
		}, { signal: controller.signal }).then(
			() => ({ kind: 'resolved' as const }),
			(error: unknown) => ({ kind: 'rejected' as const, error }),
		);
		let ownedContainer: Awaited<ReturnType<typeof waitForOwnedProjectionContainer>> | undefined;
		try {
			ownedContainer = await waitForOwnedProjectionContainer(beforeRuns, 10_000);
			await waitForProjectionDescendantProcess(ownedContainer.containerName, descendantMarker, 10_000);
			expect(await projectionContainers()).toContain(ownedContainer.containerName);
			controller.abort();
			const outcome = await execution;
			expect(outcome.kind).toBe('rejected');
			if (outcome.kind === 'rejected') {
				expect(outcome.error).toMatchObject({ diagnostic: { code: 'RUNTIME_CANCELLED' } });
			}
		} finally {
			controller.abort();
			await execution;
		}
		const afterRuns = projectionRunDirectories();
		expect([...afterRuns].filter((runDirectory) => !beforeRuns.has(runDirectory))).toEqual([]);
		const afterContainers = await projectionContainers();
		expect([...afterContainers].filter((containerName) => !beforeContainers.has(containerName))).toEqual([]);
		if (ownedContainer) {
			expect(afterRuns).not.toContain(ownedContainer.runDirectory);
			expect(afterContainers).not.toContain(ownedContainer.containerName);
		}
	}, 30_000);

	test('browser TypeScript validation compiles annotated callbacks without executing them on the host', async () => {
		const compile = (code: string) => fetch(`${projectionServer.url}/api/projection/validate`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: projectionServer.url },
			body: JSON.stringify({ runtime: 'browser-ts', code }),
		});
		const annotated = 'const heading: string = item.name; return { html: "<h1>" + heading + "</h1>" };';
		const result = await compile(annotated);
		expect(result.status).toBe(200);
		const body = await result.json() as { ok: boolean; runtime: string; javascript: string };
		expect(body).toMatchObject({ ok: true, runtime: 'browser-ts' });
		expect(body.javascript).not.toContain(': string');
		const job = resolveBrowserProjection('browser-ts', {
			data: [{ name: 'Ada' }, { name: 'Grace' }], code: body.javascript, baseDocument,
		});
		expect(job.documents.map(({ html }) => html)).toEqual(['<h1>Ada</h1>', '<h1>Grace</h1>']);

		const onlyCompile = await compile('const message: string = "compile only"; throw new Error(message);');
		expect(onlyCompile.status).toBe(200);
		const invalid = await compile('const heading: = item.name; return { html: heading };');
		expect(invalid.status).toBe(400);
		expect(await invalid.json()).toMatchObject({ code: 'INVALID_INPUT' });
	});

	test('loopback projection endpoint validates origin and keeps draft execution separate from the final session', async () => {
		const validation = await fetch(`${projectionServer.url}/api/projection/validate`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: projectionServer.url },
			body: JSON.stringify({ runtime: 'server-ts', code: 'return { html: `<main>${item.name}</main>` };' }),
		});
		expect(validation.status).toBe(200);
		const foreignOrigin = await fetch(`${projectionServer.url}/api/projection/validate`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: ['https:', '//example.invalid'].join('') },
			body: JSON.stringify({ runtime: 'server-ts', code: 'return { html: item.name };' }),
		});
		expect(foreignOrigin.status).toBe(403);

		const request: ServerProjectionRequest & { final: boolean } = {
			runtime: 'server-ts',
			code: `return { html: ${JSON.stringify(`<style>@page{size:720pt 480pt;margin:0}html,body{margin:0;width:960px;height:640px}img{display:block;width:960px;height:640px}</style><img alt="Synthetic evidence" src="data:image/png;base64,${IMAGE_EVIDENCE_PNG}">`)} };`,
			data: [{ name: 'Loopback' }],
			assets: {},
			baseDocument: { size: ['720pt', '480pt'] },
			final: false,
		};
		const draft = await fetch(`${projectionServer.url}/api/projection`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: projectionServer.url },
			body: JSON.stringify({ ...request, includeImageEvidence: true }),
		});
		expect(draft.status).toBe(200);
		const draftResult = await draft.json() as { ok: boolean; final: boolean; job: { operation: string }; pdfBase64: string; imageEvidence: unknown };
		expect(draftResult).toMatchObject({ ok: true, final: false, job: { operation: 'renderBatch' } });
		expect(draftResult.pdfBase64.startsWith('JVBERi')).toBe(true);
		expect(draftResult.imageEvidence).toBeNull();
		const afterDraft = await fetch(`${projectionServer.url}/api/session`).then((response) => response.json());
		expect(afterDraft.hasPdf).toBe(false);

		request.final = true;
		const final = await fetch(`${projectionServer.url}/api/projection`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: projectionServer.url },
			body: JSON.stringify({ ...request, includeImageEvidence: false }),
		});
		expect(final.status).toBe(200);
		const finalResult = await final.json() as { final: boolean; revision: number; info: { pages: number }; imageEvidence: unknown };
		expect(finalResult.final).toBe(true);
		expect(finalResult.revision).toBe(1);
		expect(finalResult.info.pages).toBe(1);
		const afterFinal = await fetch(`${projectionServer.url}/api/session`).then((response) => response.json()) as { ok: boolean; revision: number; hasPdf: boolean; generation: { publicationId: string }; imageEvidence: unknown };
		expect(afterFinal).toMatchObject({ ok: true, revision: 1, hasPdf: true });
		const finalEvidence = imageEvidenceForPublication(finalResult.imageEvidence, afterFinal.generation.publicationId);
		expect(finalEvidence?.documents[0]?.evidence?.placements[0]).toMatchObject({
			pageIndex: 0,
			natural: { widthPx: 720, heightPx: 480 },
			embedded: { status: 'exact-pixels', widthPx: 720, heightPx: 480 },
			publicationId: afterFinal.generation.publicationId,
		});
	}, 75_000);

	test('staged server projections publish bounded image evidence against the committed publication', async () => {
		const server = await createPreviewServer({ port: 0, projectionTimeoutMs: POSITIVE_PROJECTION_BUDGET_MS });
		const imageHtml = `<style>@page{size:720pt 480pt;margin:0}html,body{margin:0;width:960px;height:640px}img{display:block;width:960px;height:640px}</style><img alt="Synthetic evidence" src="data:image/png;base64,${IMAGE_EVIDENCE_PNG}">`;
		const requestBody = {
			runtime: 'server-ts',
			code: `return { html: ${JSON.stringify(imageHtml)} };`,
			data: [{}],
			assets: {},
			baseDocument: { size: ['720pt', '480pt'] },
			stageFinal: true,
			publicationIdentity: createPublicationIdentity('projection-image-evidence', 'projection-image-evidence-intent', 'projection-image-evidence-token'),
		};
		const headers = { 'content-type': 'application/json', origin: server.url };
		try {
			const stagedResponse = await fetch(`${server.url}/api/projection`, {
				method: 'POST', headers, body: JSON.stringify(requestBody),
			});
			expect(stagedResponse.status).toBe(200);
			const staged = await stagedResponse.json() as { stagedToken: string; imageEvidence: unknown; pdfBase64: string };
			expect(staged.pdfBase64.startsWith('JVBERi')).toBe(true);
			const stagedSessionResponse = await fetch(`${server.url}/api/session/stage?token=${encodeURIComponent(staged.stagedToken)}`);
			expect(stagedSessionResponse.status).toBe(200);
			const stagedSession = await stagedSessionResponse.json() as { publicationId: string; imageEvidence: unknown };
			expect(staged.imageEvidence).toEqual(stagedSession.imageEvidence);
			const stagedEvidence = imageEvidenceForPublication(stagedSession.imageEvidence, stagedSession.publicationId);
			expect(stagedEvidence).not.toBeNull();
			expect(Buffer.byteLength(JSON.stringify(stagedEvidence), 'utf8')).toBeLessThanOrEqual(nativeImageEvidenceMetadataLimit());
			const stagedPlacement = stagedEvidence!.documents[0]?.evidence?.placements[0];
			expect(stagedPlacement).toMatchObject({
				pageIndex: 0,
				natural: { widthPx: 720, heightPx: 480 },
				embedded: { status: 'exact-pixels', widthPx: 720, heightPx: 480 },
				publicationId: stagedSession.publicationId,
				sourceId: `0:${stagedPlacement?.placementId}`,
			});
			const sourceDescriptor = stagedEvidence!.sourceDescriptors.find((item) => item.id === stagedPlacement?.sourceDescriptorId);
			expect(sourceDescriptor).toMatchObject({ widthPx: 720, heightPx: 480, mime: 'image/png' });

			const commitResponse = await fetch(`${server.url}/api/session/commit`, {
				method: 'POST', headers, body: JSON.stringify({ token: staged.stagedToken, publicationIdentity: requestBody.publicationIdentity }),
			});
			expect(commitResponse.status).toBe(200);
			const committed = await commitResponse.json() as { generation: { publicationId: string; templateId: string | null; applicationIntentId: string | null; publicationIndependentToken: string }; imageEvidence: unknown };
			expect(committed.generation).toMatchObject(requestBody.publicationIdentity);
			const committedEvidence = imageEvidenceForPublication(committed.imageEvidence, committed.generation.publicationId);
			expect(committedEvidence).not.toBeNull();
			expect(committedEvidence?.documents[0]?.evidence?.placements[0]?.publicationId).toBe(committed.generation.publicationId);
			const committedSession = await fetch(`${server.url}/api/session`).then((response) => response.json()) as { generation: { publicationId: string }; imageEvidence: unknown };
			expect(imageEvidenceForPublication(committedSession.imageEvidence, committedSession.generation.publicationId)).toEqual(committedEvidence);

			const pdfResponse = await fetch(`${server.url}/api/pdf`, { cache: 'no-store' });
			expect(pdfResponse.headers.get('cache-control')).toBe('no-store');
			const workspace = openRepositoryFixture(join(import.meta.dir, '../../..'));
			try {
				const pdfPath = join(workspace.path, 'final.pdf');
				writeFileSync(pdfPath, Buffer.from(await pdfResponse.arrayBuffer()));
				expect(nativeInspect(pdfPath).pages).toBe(1);
			} finally {
				workspace.dispose();
			}
		} finally {
			await server.stopAndWaitForClientBuild();
		}
	}, 90_000);

	test('projection evidence decoder rejects an omitted metadata frame and publication bounds typed metadata', () => {
		const payload = Buffer.from('%PDF-1.7');
		const header = Buffer.from(JSON.stringify({ ok: true, kind: 'pdf', payloadLength: payload.byteLength }));
		const frame = Buffer.alloc(4 + header.byteLength + payload.byteLength);
		frame.writeUInt32BE(header.byteLength, 0);
		header.copy(frame, 4);
		payload.copy(frame, 4 + header.byteLength);
		expect(() => decodeNativeImageEvidenceResult(frame)).toThrow();

		const oversized = publishImageEvidence({
			schemaVersion: 1,
			documents: [{ sourceOrdinal: 0, evidence: {
				schemaVersion: 1,
				complete: true,
				truncated: false,
				omittedPlacementCount: 0,
				placements: Array.from({ length: 600 }, (_, index) => ({
					placementId: `${index}-${'x'.repeat(300)}`,
					pageIndex: 0,
					source: { kind: 'unknown', mime: null, sha256: null, pixelSha256: null, byteLength: null },
					natural: { widthPx: null, heightPx: null },
					printed: { cssWidthPx: null, cssHeightPx: null, widthPt: null, heightPt: null },
					embedded: { status: 'unmatched', widthPx: null, heightPx: null, colorComponents: null, retainedPixelRatio: null, psnrDb: null },
				})),
			} }],
		}, 'projection-evidence-limit');
		expect(oversized).toMatchObject({ available: false, reason: 'metadataLimit', documents: [], sourceDescriptors: [] });
	});

	test('projection callbacks cannot provide the host-only image evidence flag', async () => {
		await expect(executeServerProjection({
			runtime: 'server-ts',
			code: 'return { html: "<main>callback</main>", includeImageEvidence: true };',
			data: [{}],
			baseDocument,
		}, { includeImageEvidence: true })).rejects.toMatchObject({ diagnostic: { code: 'IO_ERROR' } });
	}, 30_000);
});
