#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, delimiter, dirname, join, resolve } from 'node:path';
import { chromeTestPath } from '../../../libs/native/chrome-toolchain.helper.ts';
import { parseJavaToolchainPin } from '../../../libs/native/java-toolchain.helper.ts';

const ROOT = resolve(import.meta.dir, '../../..');
const IMAGE = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
const SOURCE = join(ROOT, 'product/yampdf/bindings/java');
const WORKER_FILENAME = process.platform === 'win32' ? 'yampdf-worker.exe' : 'yampdf-worker';
const worker = resolve(process.env.YAMPDF_WORKER ?? join(ROOT, 'product/yampdf/core/target/release', WORKER_FILENAME));
const mode = process.argv[2];
if (process.argv.length !== 3 || (mode !== '--source' && mode !== '--installed' && mode !== '--environment' && mode !== '--installed-environment')) {
	console.error('usage: bun tools/scripts/package/java-sdk-smoke.script.ts --source|--installed|--environment|--installed-environment');
	process.exit(2);
}

const scratch = mkdtempSync(join(tmpdir(), 'yampdf-java-sdk-'));
const classes = join(scratch, 'classes');
const sdkClasses = join(scratch, 'sdk-classes');
const sdkJar = join(scratch, 'yampdf-java.jar');
const output = join(scratch, 'worker-smoke');
const sdkSources = ['InlinePdfLimitsConstant', 'YamPdfException', 'WorkerTransportService', 'YamPdfClient']
	.concat(['WorkerEnvironmentConstant', 'WorkerProvisionService'])
	.map((name) => join(SOURCE, 'src/main/java/io/yampdf', `${name}.java`));
const sdkResources = join(SOURCE, 'src/main/resources');
const consumerSource = join(SOURCE, 'src/test/java/io/yampdf/YamPdfClientTest.java');
const compilerOptions = ['--release', '17', '-proc:none'];
const consumerClass = 'io.yampdf.YamPdfClientTest';

function run(command: string, args: string[], label: string, env = process.env, timeoutMs = 180_000): void {
	const result = spawnSync(command, args, {
		cwd: scratch, env, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 1024 * 1024,
	});
	const report = `${result.stdout ?? ''}${result.stderr ?? ''}`;
	if (report.trim()) process.stdout.write(report);
	if (result.status !== 0) throw new Error(`${label} failed: ${result.error ?? `exit ${result.status}`}`);
}

function runSourceSmoke(environmentOnly = false): void {
	if (process.platform !== 'linux') throw new Error('Java worker source smoke runs in the Linux toolbox');
	const container = [
		'run', '--rm', '--network=none', '--user', `${process.getuid!()}:${process.getgid!()}`,
		'-v', `${ROOT}:${ROOT}:ro`, '-v', `${scratch}:${scratch}`, '-w', scratch,
		'-e', `HOME=${scratch}`, '-e', `TMPDIR=${scratch}`, '-e', `TMP=${process.env.TMP ?? scratch}`,
		'-e', `TEMP=${process.env.TEMP ?? scratch}`, '-e', `YAMPDF_WORKER=${worker}`,
		'-e', `YAMPDF_HOME=${process.env.YAMPDF_HOME ?? scratch}`,
		'-e', `YAMPDF_OFFLINE=${process.env.YAMPDF_OFFLINE ?? '1'}`, '-e', 'YAMPDF_SIGNER_CONFIG=synthetic-signer-secret',
		'-e', 'YAMPDF_UNRELATED_TEST_MARKER=synthetic-unrelated-secret',
	];
	const docker = (args: string[], label: string, extra: string[] = []) => run('/usr/bin/docker', [...container, ...extra, IMAGE, ...args], label);
	const jackson = '/opt/yampdf/java/jackson-core.jar';
	docker(['java', '-version'], 'pinned toolbox Java runtime');
	docker(['javac', '-version'], 'pinned toolbox Java compiler');
	docker(['javac', ...compilerOptions, '-cp', jackson, '-d', sdkClasses, ...sdkSources], 'Java 17-compatible source compile');
	cpSync(sdkResources, sdkClasses, { recursive: true });
	docker(['jar', '--create', '--file', sdkJar, '-C', sdkClasses, '.'], 'package Java SDK JAR with generated worker environment');
	docker(['javac', ...compilerOptions, '-cp', [sdkJar, jackson].join(':'), '-d', classes, consumerSource], 'Java external consumer compile against packaged JAR');
	const fixtureWorker = process.env.YAMPDF_ENV_FIXTURE_WORKER;
	docker(['java', '-ea', '-cp', [classes, sdkJar, jackson].join(':'), consumerClass, '--environment', output,
		...(fixtureWorker ? [resolve(fixtureWorker)] : [])], 'Java packaged worker environment fixture');
	if (environmentOnly) return;
	docker(['env', '-u', 'YAMPDF_WORKER', '-u', 'YAMPDF_HOME', `YAMPDF_WORKER_CACHE=${join(scratch, 'inert-cache')}`,
		'java', '-ea', '-cp', [classes, sdkJar, jackson].join(':'), consumerClass, '--managed-worker', join(scratch, 'managed-worker')],
		'offline managed Java worker activation fixtures');
	docker(['java', '-ea', '-cp', [classes, sdkJar, jackson].join(':'), consumerClass, output], 'offline native worker contract test');
	const pinEnv: NodeJS.ProcessEnv = { ...process.env, YAMPDF_HOME: ROOT };
	delete pinEnv.YAMPDF_ENGINE;
	delete pinEnv.YAMPDF_CHROME;
	const browser = chromeTestPath(ROOT, pinEnv);
	const engineTool = join(ROOT, 'tools/scripts/engine/fetch-engine.script.ts');
	if (!existsSync(browser)) run(process.execPath, [engineTool], 'provision the pinned browser', pinEnv, 300_000);
	run(process.execPath, [engineTool, 'verify'], 'verify the pinned render browser', pinEnv);
	const executable = realpathSync(browser);
	const renderOutput = join(output, 'render');
	docker(['java', '-ea', '-cp', [classes, sdkJar, jackson].join(':'), consumerClass, '--render', renderOutput],
		'offline native render, batch and repeat in the external Java consumer', [
			'-v', `${dirname(executable)}:/yampdf-render-engine:ro`,
			'-e', `YAMPDF_ENGINE=/yampdf-render-engine/${basename(executable)}`,
			'-e', 'YAMPDF_NO_SANDBOX=1',
		]);
	const expected = {
		render: ['JAVA_RENDER_A5'],
		neutral: ['JAVA_RENDER_A5'],
		batch: ['JAVA_RENDER_A5', 'JAVA_BATCH_A4'],
		repeat: ['JAVA_REPEAT_PAGE', 'JAVA_REPEAT_PAGE', 'JAVA_REPEAT_PAGE'],
	};
	for (const [name, markers] of Object.entries(expected)) {
		const text = join(renderOutput, `${name}.txt`);
		docker(['pdftotext', '-layout', join(renderOutput, `${name}.pdf`), text], `independently extract ${name} page markers`);
		const pages = readFileSync(text, 'utf8').split('\f').map((page) => page.trim()).filter(Boolean);
		if (pages.length !== markers.length || pages.some((page, index) => !page.includes(markers[index]!))) {
			throw new Error(`Java ${name} output did not contain the expected ordered page markers`);
		}
	}
	console.log('Java worker source smoke: ALL PASS (network disabled, independent rendered page markers verified)');
}

function runInstalledSmoke(environmentOnly = false): void {
	const jacksonPath = process.env.YAMPDF_JACKSON_CORE;
	if (!jacksonPath) throw new Error('Set YAMPDF_JACKSON_CORE to the pinned local Jackson Core JAR');
	const jackson = resolve(jacksonPath);
	const pin = parseJavaToolchainPin(readFileSync(join(SOURCE, 'pom.xml'), 'utf8'));
	const observed = createHash('sha256').update(readFileSync(jackson)).digest('hex');
	if (observed !== pin.jacksonCoreSha256) throw new Error('Local Jackson Core JAR does not match the POM checksum');

	const artifact = join(scratch, 'sdk');
	const consumerClasses = join(scratch, 'consumer');
	const workerHome = join(scratch, 'worker');
	for (const directory of [artifact, consumerClasses, workerHome]) mkdirSync(directory);
	const jar = join(artifact, 'yampdf-java.jar');
	const adjacent = join(artifact, WORKER_FILENAME);
	run('javac', [...compilerOptions, '-cp', jackson, '-d', classes, ...sdkSources], 'compile installed Java SDK');
	cpSync(sdkResources, classes, { recursive: true });
	run('jar', ['--create', '--file', jar, '-C', classes, '.'], 'pack installed Java SDK');
	run('javac', [...compilerOptions, '-cp', [jar, jackson].join(delimiter), '-d', consumerClasses, consumerSource], 'compile separate consumer');
	const java = ['-ea', '-cp', [consumerClasses, jar, jackson].join(delimiter)];
	if (environmentOnly) {
		const fixtureWorker = process.env.YAMPDF_ENV_FIXTURE_WORKER;
		if (!fixtureWorker) throw new Error('Set YAMPDF_ENV_FIXTURE_WORKER to the shared synthetic worker executable');
		const environment = { ...process.env };
		delete environment.YAMPDF_WORKER;
		run('java', [...java, consumerClass, '--environment', join(output, 'environment'), resolve(fixtureWorker)],
			'packaged Java SDK worker environment fixture', environment);
		return;
	}
	copyFileSync(worker, adjacent);
	const env = { ...process.env };
	delete env.YAMPDF_WORKER;
	delete env.YAMPDF_HOME;
	run('java', [...java, consumerClass, '--installed', join(output, 'adjacent')], 'adjacent installed worker lookup', env);
	const homeWorker = join(workerHome, WORKER_FILENAME);
	renameSync(adjacent, homeWorker);
	run('java', [...java, consumerClass, '--installed', join(output, 'home')], 'YAMPDF_HOME installed worker lookup', { ...env, YAMPDF_HOME: workerHome });
	run('java', [...java, consumerClass, '--installed', join(output, 'override')], 'explicit worker takes precedence over YAMPDF_HOME', {
		...env, YAMPDF_WORKER: homeWorker, YAMPDF_HOME: join(scratch, 'missing'),
	});
	console.log('Java installed worker smoke: ALL PASS');
}

try {
	mkdirSync(classes);
	mkdirSync(sdkClasses);
	if (mode === '--source') runSourceSmoke();
	else if (mode === '--environment') runSourceSmoke(true);
	else if (mode === '--installed-environment') runInstalledSmoke(true);
	else runInstalledSmoke();
} finally {
	rmSync(scratch, { recursive: true, force: true });
}
