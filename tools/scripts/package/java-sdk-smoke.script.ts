#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '../../..');
const IMAGE = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
const worker = resolve(process.env.YAMPDF_WORKER ?? join(ROOT, 'product/yampdf/core/target/release/yampdf-worker'));
if (!process.argv.includes('--source')) {
	console.error('usage: bun tools/scripts/package/java-sdk-smoke.script.ts --source');
	process.exit(2);
}
if (process.platform !== 'linux') throw new Error('Java worker source smoke currently requires Linux x64');

const scratch = mkdtempSync(join(tmpdir(), 'yampdf-java-sdk-'));
const classes = join(scratch, 'classes');
const output = join(scratch, 'worker-smoke');
const containerBase = [
	'run', '--rm', '--network=none', '--user', `${process.getuid!()}:${process.getgid!()}`,
	'-v', `${ROOT}:${ROOT}:ro`, '-v', `${scratch}:${scratch}`, '-w', scratch,
	'-e', `HOME=${scratch}`, '-e', `TMPDIR=${scratch}`, '-e', `YAMPDF_WORKER=${worker}`,
	IMAGE,
];

function run(args: string[], label: string): void {
	const result = spawnSync('/usr/bin/docker', [...containerBase, ...args], {
		encoding: 'utf8', timeout: 180_000, maxBuffer: 1024 * 1024,
	});
	const report = `${result.stdout ?? ''}${result.stderr ?? ''}`;
	if (report.trim()) process.stdout.write(report);
	if (result.status !== 0) throw new Error(`${label} failed: ${result.error ?? `exit ${result.status}`}`);
}

try {
	run(['java', '-version'], 'pinned toolbox Java runtime');
	run(['javac', '-version'], 'pinned toolbox Java compiler');
	run(['mkdir', '-p', classes, output], 'create scratch output');
	run([
		'javac', '--release', '17', '-proc:none',
		'-cp', '/opt/yampdf/java/jackson-core.jar', '-d', classes,
		join(ROOT, 'product/yampdf/bindings/java/src/main/java/io/yampdf/InlinePdfLimitsConstant.java'),
		join(ROOT, 'product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfException.java'),
		join(ROOT, 'product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerTransportService.java'),
		join(ROOT, 'product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfClient.java'),
		join(ROOT, 'product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java'),
	], 'Java 17-compatible source compile');
	run([
		'java', '-ea', '-cp', `${classes}:/opt/yampdf/java/jackson-core.jar`,
		'io.yampdf.YamPdfClientTest', output,
	], 'offline native worker contract test');
	console.log('Java worker source smoke: ALL PASS (network disabled)');
} finally {
	rmSync(scratch, { recursive: true, force: true });
}
