#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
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
	.concat(['WorkerEnvironmentConstant'])
	.map((name) => join(SOURCE, 'src/main/java/io/yampdf', `${name}.java`));
const consumerSource = join(SOURCE, 'src/test/java/io/yampdf/YamPdfClientTest.java');
const compilerOptions = ['--release', '17', '-proc:none'];
const consumerClass = 'io.yampdf.YamPdfClientTest';

function run(command: string, args: string[], label: string, env = process.env): void {
	const result = spawnSync(command, args, {
		cwd: scratch, env, encoding: 'utf8', timeout: 180_000, maxBuffer: 1024 * 1024,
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
		IMAGE,
	];
	const docker = (args: string[], label: string) => run('/usr/bin/docker', [...container, ...args], label);
	const jackson = '/opt/yampdf/java/jackson-core.jar';
	docker(['java', '-version'], 'pinned toolbox Java runtime');
	docker(['javac', '-version'], 'pinned toolbox Java compiler');
	docker(['javac', ...compilerOptions, '-cp', jackson, '-d', sdkClasses, ...sdkSources], 'Java 17-compatible source compile');
	docker(['jar', '--create', '--file', sdkJar, '-C', sdkClasses, '.'], 'package Java SDK JAR with generated worker environment');
	docker(['javac', ...compilerOptions, '-cp', [sdkJar, jackson].join(':'), '-d', classes, consumerSource], 'Java external consumer compile against packaged JAR');
	const fixtureWorker = process.env.YAMPDF_ENV_FIXTURE_WORKER;
	docker(['java', '-ea', '-cp', [classes, sdkJar, jackson].join(':'), consumerClass, '--environment', output,
		...(fixtureWorker ? [resolve(fixtureWorker)] : [])], 'Java packaged worker environment fixture');
	if (environmentOnly) return;
	docker(['java', '-ea', '-cp', [classes, sdkJar, jackson].join(':'), consumerClass, output], 'offline native worker contract test');
	console.log('Java worker source smoke: ALL PASS (network disabled)');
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
