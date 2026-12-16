#!/usr/bin/env bun
// Build and verify the Java source SDK from the actual slim TAR, outside the checkout.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { buildMergeBytesExample } from '../../../libs/capabilities/sdk-source.registry.ts';
import { requireArchiveReleaseVersion } from './release-metadata.service.ts';

const ROOT = resolve(import.meta.dir, '../../..');
const IMAGE = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string };
const NAME = `yampdf-linux-x64-${pkg.version}-slim`;
const TAR = join(ROOT, 'dist', `${NAME}.tar.gz`);
const sourceTest = join(ROOT, 'product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java');
const tmp = mkdtempSync(join(tmpdir(), 'yampdf-java-archive-'));

function run(cmd: string, args: string[], cwd = ROOT, timeout = 300_000): string {
	const result = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout, maxBuffer: 8 * 1024 * 1024 });
	if (result.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed: ${result.error ?? `${result.stderr}\n${result.stdout}`}`);
	const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
	if (output.trim()) process.stdout.write(output);
	return result.stdout ?? '';
}

function docker(cwd: string, args: string[], timeout = 180_000, worker?: string): string {
	return run('/usr/bin/docker', [
		'run', '--rm', '--network=none', '--user', `${process.getuid!()}:${process.getgid!()}`,
		'-v', `${tmp}:${tmp}`, '-v', `${ROOT}:${ROOT}:ro`, '-w', cwd,
		'-e', `HOME=${tmp}`, '-e', `TMPDIR=${tmp}`, '-e', 'YAMPDF_OFFLINE=1',
		...(worker ? ['-e', `YAMPDF_WORKER=${worker}`] : []),
		'yampdf-toolbox', ...args,
	], ROOT, timeout);
}

function inspect(worker: string, packageRoot: string, file: string): { pages: number; boxesMm: Array<{ w: number; h: number }> } {
	const result = spawnSync(worker, {
		cwd: packageRoot,
		input: JSON.stringify({ contractVersion: 0, operation: 'inspect', inputs: [file] }),
		encoding: null,
		timeout: 30_000,
		env: { ...process.env, YAMPDF_HOME: packageRoot },
	});
	if (result.status !== 0 || !result.stdout) throw new Error(`packaged worker could not inspect ${file}: ${result.stderr?.toString() ?? result.error}`);
	const headerLength = result.stdout.readUInt32BE(0);
	const header = JSON.parse(result.stdout.subarray(4, 4 + headerLength).toString('utf8')) as { ok?: boolean; kind?: string; payloadLength?: number };
	if (header.ok !== true || header.kind !== 'json' || typeof header.payloadLength !== 'number') throw new Error(`unexpected inspect frame for ${file}`);
	const payload = result.stdout.subarray(4 + headerLength, 4 + headerLength + header.payloadLength).toString('utf8');
	const metadata = JSON.parse(payload) as { pages?: unknown; boxesMm?: unknown };
	if (typeof metadata.pages !== 'number' || !Array.isArray(metadata.boxesMm)) throw new Error(`inspect returned incomplete metadata for ${file}`);
	return { pages: metadata.pages, boxesMm: metadata.boxesMm as Array<{ w: number; h: number }> };
}

function verifyHash(path: string, expected: string): void {
	const actual = createHash('sha256').update(readFileSync(path)).digest('hex');
	if (actual !== expected) throw new Error(`${path} checksum mismatch`);
}

try {
	if (process.platform !== 'linux') throw new Error('Java archive smoke currently requires Linux x64');
	run('bun', ['tools/scripts/package/build-package.script.ts']);
	if (!existsSync(TAR)) throw new Error(`package builder did not create ${TAR}`);
	const extract = join(tmp, 'extract');
	mkdirSync(extract);
	run('tar', ['-xzf', TAR, '-C', extract]);
	const packageRoot = join(extract, NAME);
	const javaRoot = join(packageRoot, 'bindings/java');
	const compatibility = JSON.parse(readFileSync(join(packageRoot, 'core/contract/compatibility.json'), 'utf8')) as {
		components: Record<string, { version: string; registry: string | null }>;
	};
	const javaComponent = compatibility.components.java;
	if (!javaComponent || javaComponent.registry !== null) {
		throw new Error('Java archive version must be a manifestless Release Engine version with no external registry');
	}
	const archiveVersion = requireArchiveReleaseVersion(javaComponent.version, 'Java archive');
	const javaPom = readFileSync(join(javaRoot, 'pom.xml'), 'utf8');
	const javaVersion = /<artifactId>yampdf-java<\/artifactId>\s*<version>([^<]+)<\/version>/.exec(javaPom)?.[1];
	if (javaVersion !== '0.1.0-SNAPSHOT') throw new Error(`Java source archive must remain an explicit SNAPSHOT; got ${javaVersion ?? 'missing version'}`);
	const jacksonVersion = /<jackson-core\.version>([^<]+)<\/jackson-core\.version>/.exec(javaPom)?.[1];
	if (!jacksonVersion || !/^\d+\.\d+\.\d+$/.test(jacksonVersion)) throw new Error('Java archive POM must declare a pinned Jackson Core version');
	const jar = join(javaRoot, 'lib/yampdf-java.jar');
	const jackson = join(javaRoot, `lib/jackson-core-${jacksonVersion}.jar`);
	for (const path of [jar, jackson, join(javaRoot, 'lib/licenses/jackson-core/LICENSE'), join(javaRoot, 'lib/licenses/jackson-core/NOTICE')]) {
		if (!existsSync(path)) throw new Error(`Java archive file missing: ${path}`);
	}
	const sums = run('sha256sum', ['-c', 'SHA256SUMS'], packageRoot);
	if (!sums.includes('yampdf-worker: OK')) throw new Error('archive SHA256SUMS did not verify the native worker');

	const consumer = join(tmp, 'consumer');
	const classes = join(consumer, 'classes');
	mkdirSync(classes, { recursive: true });
	const example = buildMergeBytesExample('java', ['first-a5.pdf', 'second-a4.pdf']);
	writeFileSync(join(consumer, example.entrypoint), example.source);
	const classPath = `${jar}:${jackson}`;
	docker(consumer, ['javac', '--release', '17', '-proc:none', '-cp', classPath, '-d', classes, sourceTest, example.entrypoint]);
	const worker = join(packageRoot, 'yampdf-worker');
	docker(consumer, ['java', '-ea', '-cp', `${classes}:${classPath}`, 'io.yampdf.YamPdfClientTest', join(consumer, 'fixtures')], 180_000, worker);
	if (!existsSync(join(consumer, 'fixtures/first-a5.pdf')) || !existsSync(join(consumer, 'fixtures/second-a4.pdf'))) {
		throw new Error('Java offline worker test did not leave its differently sized order fixtures');
	}
	// Copy the fixture pair into this separate consumer's working directory; the example is generated from the same package descriptor as MCP.
	run('cp', [join(consumer, 'fixtures/first-a5.pdf'), join(consumer, 'first-a5.pdf')]);
	run('cp', [join(consumer, 'fixtures/second-a4.pdf'), join(consumer, 'second-a4.pdf')]);
	docker(consumer, ['java', '-cp', `${classes}:${classPath}`, 'Example'], 120_000, worker);

	const first = inspect(worker, packageRoot, join(consumer, 'first-a5.pdf'));
	const second = inspect(worker, packageRoot, join(consumer, 'second-a4.pdf'));
	const merged = inspect(worker, packageRoot, join(consumer, 'merged.pdf'));
	const expected = [...first.boxesMm, ...second.boxesMm];
	if (first.pages !== 1 || second.pages !== 1 || merged.pages !== 2 || JSON.stringify(merged.boxesMm) !== JSON.stringify(expected)) {
		throw new Error(`Java archive consumer did not preserve ordered page geometry: ${JSON.stringify({ first, second, merged })}`);
	}
	docker(packageRoot, ['qpdf', '--check', join(consumer, 'merged.pdf')]);
	const manifest = docker(packageRoot, ['unzip', '-p', jar, 'META-INF/MANIFEST.MF']);
	if (!manifest.split(/\r?\n/u).includes(`Implementation-Version: ${archiveVersion}`)) throw new Error('Java JAR version does not match the shared Release Engine compatibility manifest');
	console.log(`Java archive smoke: external Java 17 consumer used the extracted JAR, Jackson ${jacksonVersion}, exact packaged worker, offline toolchain, and ordered PDF oracle: PASS`);
} finally {
	rmSync(tmp, { recursive: true, force: true });
}
