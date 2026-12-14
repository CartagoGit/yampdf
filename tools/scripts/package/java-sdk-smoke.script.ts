#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { parseJavaToolchainPin } from '../../../libs/native/java-toolchain.helper.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';

const ROOT = resolve(import.meta.dir, '../../..');
const IMAGE = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
const product = productPaths(ROOT);
const SOURCE = product.bindings.java;
if (!SOURCE) throw new Error('Java SDK path missing from the release registry');
const WORKER_FILENAME = process.platform === 'win32' ? 'yampdf-worker.exe' : 'yampdf-worker';
const core = product.core;
const worker = resolve(process.env.YAMPDF_WORKER ?? join(core, 'target/release', WORKER_FILENAME));
const mode = process.argv[2];
if (process.argv.length !== 3 || (mode !== '--source' && mode !== '--installed')) {
	console.error('usage: bun tools/scripts/package/java-sdk-smoke.script.ts --source|--installed');
	process.exit(2);
}

const scratch = mkdtempSync(join(tmpdir(), 'yampdf-java-sdk-'));
const output = join(scratch, 'worker-smoke');
const sdkSources = ['InlinePdfLimitsConstant', 'YamPdfException', 'WorkerEnvironmentConstant', 'WorkerTransportService', 'YamPdfClient']
	.map((name) => join(SOURCE, 'src/main/java/io/yampdf', `${name}.java`));
const consumerSource = join(SOURCE, 'src/test/java/io/yampdf/YamPdfClientTest.java');
const compilerOptions = ['--release', '17', '-proc:none'];
const consumerClass = 'io.yampdf.YamPdfClientTest';

type Runner = (command: string, args: string[], label: string, env?: NodeJS.ProcessEnv) => void;

function run(command: string, args: string[], label: string, env = process.env): void {
	const result = spawnSync(command, args, {
		cwd: scratch, env, encoding: 'utf8', timeout: 180_000, maxBuffer: 1024 * 1024,
	});
	const report = `${result.stdout ?? ''}${result.stderr ?? ''}`;
	if (report.trim()) process.stdout.write(report);
	if (result.status !== 0) throw new Error(`${label} failed: ${result.error ?? `exit ${result.status}`}`);
}

function runSourceSmoke(): void {
	if (process.platform !== 'linux') throw new Error('Java worker source smoke runs in the Linux toolbox');
	if (process.env.YAMPDF_WORKER === undefined && !existsSync(worker)) {
		run('cargo', [
			'build', '--locked', '--offline', '--release', '--manifest-path', join(core, 'Cargo.toml'),
			'--target-dir', join(core, 'target'), '--bin', 'yampdf-worker',
		], 'build the local source-smoke worker');
	}
	const container = [
		'run', '--rm', '--network=none', '--user', `${process.getuid!()}:${process.getgid!()}`,
		'-v', `${ROOT}:${ROOT}:ro`, '-v', `${scratch}:${scratch}`, '-w', scratch,
		'-e', `HOME=${scratch}`, '-e', `TMPDIR=${scratch}`,
	];
	const docker: Runner = (command, args, label, env = {}) => {
		const workerEnv = Object.entries(env).flatMap(([name, value]) => ['-e', `${name}=${value}`]);
		run('/usr/bin/docker', [...container, ...workerEnv, IMAGE, command, ...args], label);
	};
	const jackson = '/opt/yampdf/java/jackson-core.jar';
	docker('java', ['-version'], 'pinned toolbox Java runtime');
	docker('javac', ['-version'], 'pinned toolbox Java compiler');
	runInstalledCases(docker, jackson, ':', {}, true);
	console.log('Java worker source smoke: ALL PASS (network disabled)');
}

function runInstalledSmoke(source: string): void {
	const jacksonPath = process.env.YAMPDF_JACKSON_CORE;
	if (!jacksonPath) throw new Error('Set YAMPDF_JACKSON_CORE to the pinned local Jackson Core JAR');
	const jackson = resolve(jacksonPath);
	const pin = parseJavaToolchainPin(readFileSync(join(source, 'pom.xml'), 'utf8'));
	const observed = createHash('sha256').update(readFileSync(jackson)).digest('hex');
	if (observed !== pin.jacksonCoreSha256) throw new Error('Local Jackson Core JAR does not match the POM checksum');
	const env = { ...process.env };
	delete env.YAMPDF_WORKER;
	delete env.YAMPDF_HOME;
	runInstalledCases(run, jackson, delimiter, env);
}

function runInstalledCases(
	execute: Runner, jackson: string, separator: string, env: NodeJS.ProcessEnv, verifySourceContract = false,
): void {
	const artifact = join(scratch, 'sdk');
	const consumerClasses = join(scratch, 'consumer');
	const workerHome = join(scratch, 'worker');
	const sdkClasses = join(scratch, 'sdk-classes');
	for (const directory of [artifact, sdkClasses, consumerClasses, workerHome]) mkdirSync(directory);
	const jar = join(artifact, 'yampdf-java.jar');
	const adjacent = join(artifact, WORKER_FILENAME);
	execute('javac', [...compilerOptions, '-cp', jackson, '-d', sdkClasses, ...sdkSources], 'compile installed Java SDK');
	execute('jar', ['--create', '--file', jar, '-C', sdkClasses, '.'], 'pack installed Java SDK');
	execute('javac', [...compilerOptions, '-cp', [jar, jackson].join(separator), '-d', consumerClasses, consumerSource], 'compile separate consumer');
	copyFileSync(worker, adjacent);
	const java = ['-ea', '-cp', [consumerClasses, jar, jackson].join(separator), consumerClass];
	if (verifySourceContract) {
		execute('java', [...java, output], 'offline native worker contract test', { ...env, YAMPDF_WORKER: adjacent });
	}
	execute('java', [...java, '--installed', join(output, 'adjacent')], 'adjacent installed worker lookup', env);
	const homeWorker = join(workerHome, WORKER_FILENAME);
	renameSync(adjacent, homeWorker);
	execute('java', [...java, '--installed', join(output, 'home')], 'YAMPDF_HOME installed worker lookup', { ...env, YAMPDF_HOME: workerHome });
	execute('java', [...java, '--installed', join(output, 'override')], 'explicit worker takes precedence over YAMPDF_HOME', {
		...env, YAMPDF_WORKER: homeWorker, YAMPDF_HOME: join(scratch, 'missing'),
	});
	console.log('Java installed worker smoke: ALL PASS');
}

try {
	if (mode === '--source') runSourceSmoke();
	else runInstalledSmoke(SOURCE);
} finally {
	rmSync(scratch, { recursive: true, force: true });
}
