#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { buildMergeBytesExample } from '../../../libs/capabilities/sdk-source.registry.ts';
import { parseFrames } from '../../../product/yampdf/bindings/ts/src/worker-frame.service.ts';

type Language = 'java' | 'php' | 'python';
type Runtime = { command: string; version: string };
type RuntimeMatrix = Record<Language, readonly Runtime[]>;
type Geometry = { pages: number; boxesMm: Array<{ w: number; h: number }> };
const languages = ['java', 'php', 'python'] as const;
const names = ['first.pdf', 'second.pdf'] as const;
const pythonExample = `import pathlib
import sys
sys.path.insert(0, sys.argv[1])
from yampdf import merge_bytes
pathlib.Path('merged.pdf').write_bytes(merge_bytes([pathlib.Path(p).read_bytes() for p in sys.argv[2:]]))
`;
const phpExample = `<?php
require $argv[1];
$inputs = array_map('file_get_contents', array_slice($argv, 2));
if (file_put_contents('merged.pdf', YamPdf\\mergeBytes($inputs)) === false) exit(1);
`;
const javaEnvironmentProbe = `import io.yampdf.YamPdfClient;
import java.util.List;
public final class EnvironmentProbe {
  public static void main(String[] args) { new YamPdfClient().mergeBytes(List.of(new byte[] { 1 })); }
}
`;

const environmentProbeWorker = `#!/usr/bin/env python3
import json, os, struct, sys
job = json.loads(sys.stdin.readline())
if any(key in os.environ for key in ('YAMPDF_TEST_UNRELATED_PARENT', 'NODE_OPTIONS', 'GITHUB_TOKEN')):
    raise SystemExit('unrelated parent settings crossed the SDK worker boundary')
if (job['operation'] == 'signPdf') != ('YAMPDF_SIGNER_CONFIG' in os.environ):
    raise SystemExit('signer settings did not match the top-level operation')
if os.environ.get('YAMPDF_OFFLINE') != '1' or not os.environ.get('TMPDIR'):
    raise SystemExit('required offline or temporary directory settings missing')
payload = b'%PDF-environment-probe'
header = json.dumps({'ok': True, 'kind': 'pdf', 'payloadLength': len(payload)}).encode('utf-8')
sys.stdout.buffer.write(struct.pack('>I', len(header)) + header + payload)
`;
const environmentProbes = {
	python: `import sys
sys.path.insert(0, sys.argv[1])
from yampdf import render_job, sign_pdf
if render_job({'contractVersion': 0, 'operation': 'render', 'html': '<p>Probe</p>'}) != b'%PDF-environment-probe':
    raise SystemExit('render did not reach the synthetic worker')
if sign_pdf('unused.pdf', 'synthetic') != b'%PDF-environment-probe':
    raise SystemExit('signing did not reach the synthetic worker')
`,
	php: `<?php
require $argv[1];
if (YamPdf\\renderJob(['contractVersion' => 0, 'operation' => 'render', 'html' => '<p>Probe</p>']) !== '%PDF-environment-probe'
    || YamPdf\\signPdf('unused.pdf', 'synthetic') !== '%PDF-environment-probe') {
    throw new RuntimeException('Request did not reach the synthetic worker');
}
`,
} as const;

function run(command: string, args: string[], cwd: string, input?: string): { stdout: Buffer; stderr: string } {
	const result = spawnSync(command, args, { cwd, input, timeout: 120_000, maxBuffer: 8 * 1024 * 1024 });
	if (result.status !== 0) {
		throw new Error(`${command} ${args.join(' ')} failed: ${result.error ?? `${result.stderr.toString()}\n${result.stdout.toString()}`}`);
	}
	return { stdout: result.stdout, stderr: result.stderr.toString() };
}

function readMatrix(path: string): RuntimeMatrix {
	const profiles = JSON.parse(readFileSync(path, 'utf8')) as Partial<RuntimeMatrix>;
	for (const name of languages) {
		const runtimes = profiles[name];
		if (!Array.isArray(runtimes) || runtimes.length < 2 || runtimes.some((profile) =>
			!profile || typeof profile.command !== 'string' || !profile.command || typeof profile.version !== 'string'
			|| !/^\d+\.\d+\.\d+(?:b\d+|\.\d+)?$/.test(profile.version))
			|| new Set(runtimes.map(({ version }) => version.split('.').slice(0, 2).join('.'))).size < 2) {
			throw new Error(`The ${name} matrix requires two distinct runtime lines with exact versions and executable names`);
		}
	}
	return profiles as RuntimeMatrix;
}

function contentDigest(directory: string): string {
	const entries = readdirSync(directory, { recursive: true, withFileTypes: true });
	const files = entries.filter((entry) => !entry.isDirectory()).map((entry) => join(entry.parentPath, entry.name)).sort();
	return createHash('sha256').update(JSON.stringify(files.map((file) =>
		[file.slice(directory.length + 1), digest(file)]))).digest('hex');
}

function digest(path: string): string {
	return createHash('sha256').update(readFileSync(path)).digest('hex');
}

const { values } = parseArgs({ options: {
	archive: { type: 'string' }, profiles: { type: 'string' }, first: { type: 'string' }, second: { type: 'string' },
	'archive-sha256': { type: 'string' }, 'toolchains-root': { type: 'string' },
} });
if (!values.archive || !values.profiles || !values.first || !values.second || !values['archive-sha256']) {
	throw new Error('Usage: bun tools/scripts/package/portable-language-runtime-smoke.script.ts --archive PATH --archive-sha256 SHA256 --profiles PATH --first PDF --second PDF [--toolchains-root PATH]');
}
if (process.platform !== 'linux' || process.arch !== 'x64') throw new Error('The proof consumes the Linux x64 archive');
const archive = resolve(values.archive);
const archiveSha256 = values['archive-sha256'];
if (digest(archive) !== archiveSha256) throw new Error('Archive SHA-256 mismatch before extraction');
const matrix = readMatrix(resolve(values.profiles));
const scratch = mkdtempSync(join(tmpdir(), 'yampdf-language-sdk-'));
const extracted = join(scratch, 'archive');
const toolbox = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
const toolchains = values['toolchains-root'] ? resolve(values['toolchains-root']) : undefined;

try {
	const toolboxImageId = run('/usr/bin/docker', ['image', 'inspect', '--format', '{{.Id}}', toolbox], scratch).stdout.toString().trim();
	if (!/^sha256:[0-9a-f]{64}$/.test(toolboxImageId)) throw new Error('Exactly one local toolbox image is required');
	mkdirSync(extracted);
	run('tar', ['-xzf', archive, '-C', extracted], scratch);
	const roots = readdirSync(extracted, { withFileTypes: true });
	if (roots.length !== 1 || !roots[0]!.isDirectory()) throw new Error('The archive must have exactly one top-level directory');
	const packageRoot = join(extracted, roots[0]!.name);
	const worker = join(packageRoot, 'yampdf-worker');
	run('sha256sum', ['--quiet', '-c', 'SHA256SUMS'], packageRoot);
	const bindings = join(packageRoot, 'bindings');
	const sourceDigests = () => Object.fromEntries(languages.map((name) => [name, contentDigest(join(bindings, name))]));
	const sdkSha256 = sourceDigests();
	const workerSha256 = digest(worker);
	const manifest = JSON.parse(readFileSync(join(packageRoot, 'core/contract/compatibility.json'), 'utf8')) as {
		components: Record<Language, { version: string }>;
	};

	function inToolbox(cwd: string, args: string[], input?: string, probeWorker?: string) {
		return run('/usr/bin/docker', [
			'run', '--rm', '--pull=never', '--network=none', '--user', `${process.getuid!()}:${process.getgid!()}`, '-i',
			'-v', `${packageRoot}:${packageRoot}:ro`, '-v', `${cwd}:${cwd}`, '-w', cwd,
			...(toolchains ? ['-v', `${toolchains}:${toolchains}:ro`] : []),
			'-e', `HOME=${cwd}`, '-e', `TMPDIR=${cwd}`, '-e', `YAMPDF_WORKER=${probeWorker ?? worker}`,
			...(probeWorker ? ['-e', 'YAMPDF_TEST_UNRELATED_PARENT=synthetic', '-e', 'NODE_OPTIONS=synthetic',
				'-e', 'GITHUB_TOKEN=synthetic', '-e', 'YAMPDF_SIGNER_CONFIG=synthetic', '-e', 'YAMPDF_OFFLINE=1'] : []),
			toolboxImageId, ...args,
		], scratch, input);
	}

	function inspect(cwd: string, file: string): Geometry {
		const request = JSON.stringify({ contractVersion: 0, operation: 'inspect', inputs: [file] });
		const [value] = parseFrames(inToolbox(cwd, [worker], request).stdout, 1);
		const metadata = value as Partial<Geometry>;
		if (!metadata || typeof metadata.pages !== 'number' || !Number.isInteger(metadata.pages)
			|| !Array.isArray(metadata.boxesMm) || metadata.boxesMm.length !== metadata.pages
			|| metadata.boxesMm.some((box) => !box || !Number.isFinite(box.w) || !Number.isFinite(box.h))) {
			throw new Error(`Invalid geometry for ${file}`);
		}
		return { pages: metadata.pages, boxesMm: metadata.boxesMm.map(({ w, h }) => ({ w, h })) };
	}

	const javaPath = join(bindings, 'java/lib');
	const jackson = readdirSync(javaPath).filter((file) => /^jackson-core-.*\.jar$/.test(file));
	if (jackson.length !== 1) throw new Error('The archive must contain exactly one Jackson runtime JAR');
	const classPath = [join(javaPath, 'yampdf-java.jar'), join(javaPath, jackson[0]!)].join(':');
	const javaBuild = join(scratch, 'java-build');
	mkdirSync(javaBuild);
	const example = buildMergeBytesExample('java', names);
	writeFileSync(join(javaBuild, example.entrypoint), example.source);
	inToolbox(javaBuild, ['javac', '--release', '17', '-proc:none', '-cp', classPath, example.entrypoint]);
	const consumerClass = readFileSync(join(javaBuild, 'Example.class'));
	const sourcePaths = [resolve(values.first), resolve(values.second)];
	for (const [i, name] of names.entries()) copyFileSync(sourcePaths[i]!, join(javaBuild, name));
	const first = inspect(javaBuild, names[0]);
	const second = inspect(javaBuild, names[1]);
	if (first.pages !== 1 || second.pages !== 1 || JSON.stringify(first.boxesMm) === JSON.stringify(second.boxesMm)) {
		throw new Error('The proof requires two single-page PDFs with different dimensions');
	}
	const orderedBoxes = JSON.stringify([...first.boxesMm, ...second.boxesMm]);

	const results = languages.flatMap((language) => matrix[language].map(({ command, version }, index) => {
		const cwd = join(scratch, `${language}-${index}`);
		mkdirSync(cwd);
		for (const [i, name] of names.entries()) copyFileSync(sourcePaths[i]!, join(cwd, name));
		const versionCheck = inToolbox(cwd, [command, language === 'java' ? '-version' : '--version']);
		const reported = `${versionCheck.stdout.toString()}${versionCheck.stderr}`.split('\n')[0] ?? '';
		const prefix = language === 'java' ? /^(?:openjdk|java) version "([^"]+)"/ : new RegExp(`^${language === 'php' ? 'PHP' : 'Python'} (\\S+)`);
		if (prefix.exec(reported)?.[1] !== version) throw new Error(`Expected ${language} ${version}, got ${reported}`);
		if (language === 'java') {
			writeFileSync(join(cwd, 'Example.class'), consumerClass);
			inToolbox(cwd, [command, '-cp', `${cwd}:${classPath}`, 'Example']);
		} else if (language === 'python') {
			writeFileSync(join(cwd, 'consumer.py'), pythonExample);
			inToolbox(cwd, [command, '-IB', 'consumer.py', join(bindings, 'python/src'), ...names]);
		} else {
			writeFileSync(join(cwd, 'consumer.php'), phpExample);
			inToolbox(cwd, [command, '-n', 'consumer.php', join(bindings, 'php/src/functions.php'), ...names]);
		}
		if (language === 'java' || language === 'python' || language === 'php') {
			const syntheticWorker = join(cwd, 'environment-worker');
			writeFileSync(syntheticWorker, environmentProbeWorker, { mode: 0o700 });
			const probe = language === 'java' ? 'EnvironmentProbe.java' : `environment-probe.${language === 'python' ? 'py' : 'php'}`;
			if (language === 'java') {
				writeFileSync(join(cwd, probe), javaEnvironmentProbe);
				inToolbox(cwd, ['javac', '--release', '17', '-proc:none', '-cp', classPath, probe]);
			} else writeFileSync(join(cwd, probe), environmentProbes[language]);
			const invocation = language === 'python'
				? [command, '-IB', probe, join(bindings, 'python/src')]
				: language === 'php' ? [command, '-n', probe, join(bindings, 'php/src/functions.php')]
					: [command, '-cp', `${cwd}:${classPath}`, 'EnvironmentProbe'];
			inToolbox(cwd, invocation, undefined, syntheticWorker);
		}
		const merged = inspect(cwd, 'merged.pdf');
		if (merged.pages !== 2 || JSON.stringify(merged.boxesMm) !== orderedBoxes) {
			throw new Error(`${language} ${version} did not preserve the two distinct input page geometries in order`);
		}
		inToolbox(cwd, ['qpdf', '--check', 'merged.pdf']);
		return { language, version, sdkVersion: manifest.components[language].version, boxesMm: merged.boxesMm, workerEnvironmentVerified: true };
	}));
	if (digest(archive) !== archiveSha256 || digest(worker) !== workerSha256 || JSON.stringify(sourceDigests()) !== JSON.stringify(sdkSha256)) {
		throw new Error('A runtime changed verified artifact bytes');
	}
	console.log(JSON.stringify({ archiveSha256, toolboxImageId, workerSha256, sdkSha256, results }, null, 2));
} finally {
	rmSync(scratch, { recursive: true, force: true });
}
