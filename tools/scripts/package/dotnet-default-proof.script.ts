#!/usr/bin/env bun
/** Ordinary installed NuGet consumer proof; the one existing toolbox supplies the actual .NET runtime. */
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { assertOneA5Page, assertRenderedText } from './php-default-render-proof.script.ts';
import { parseWorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';

const root = resolve(import.meta.dir, '../../..');
const binding = 'product/yampdf/bindings/dotnet';
const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).trim();
const repository = dirname(common);
const checkpoints = join(repository, '.cache/yampdf/checkpoints');
const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

export interface DotnetProofArgs { version: string; output: string; candidate?: string; sourceCommit?: string; }
export function parseDotnetProofArgs(args: string[]): DotnetProofArgs {
	const option = (name: string) => args.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3);
	const version = option('version'), output = option('output'), candidate = option('candidate');
	if (!args.includes('--live') || !version || !/^\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$/u.test(version) || !output ||
		args.length !== new Set(args).size || args.some(arg => arg !== '--live' && !/^--(?:version|output|candidate)=.+$/u.test(arg)) ||
		args.filter(arg => arg.startsWith('--version=')).length !== 1 || args.filter(arg => arg.startsWith('--output=')).length !== 1 ||
		args.filter(arg => arg.startsWith('--candidate=')).length > 1 || !isAbsolute(output) ||
		candidate !== undefined && (!isAbsolute(candidate) || !candidate.endsWith('.nupkg'))) throw new Error('Provide --live --version=VERSION --output=ABS_NEW_CHECKPOINT_JSON [--candidate=ABS_NUPKG].');
	const destination = resolve(output);
	const suffix = relative(checkpoints, destination);
	if (!suffix || suffix.startsWith(`..${sep}`) || isAbsolute(suffix) || !destination.endsWith('.json') || existsSync(destination)) throw new Error('Output must be a new checkpoint JSON.');
	return { version, output: destination, ...(candidate ? { candidate } : {}) };
}

function toolbox(scratch: string, command: string[], network: boolean): Buffer {
	const name = `yampdf-dotnet-proof-${randomUUID()}`;
	try {
		return execFileSync('/usr/bin/docker', ['run', '--pull=never', '--rm', '--init', '--name', name, '--cpus', '2', '--memory', '1536m',
			'--network', network ? 'bridge' : 'none', '--user', `${process.getuid!()}:${process.getgid!()}`,
			'--mount', `type=bind,src=${scratch},dst=/proof`, '--workdir', '/proof/consumer', 'yampdf-toolbox',
			'env', '-i', 'PATH=/usr/local/bin:/usr/bin:/bin', 'HOME=/proof/home', 'XDG_CACHE_HOME=/proof/cache',
			'TMPDIR=/proof/tmp', 'DOTNET_CLI_HOME=/proof/home', 'DOTNET_PROCESSOR_COUNT=2', 'DOTNET_CLI_TELEMETRY_OPTOUT=1',
			'NUGET_PACKAGES=/proof/packages', ...command], { timeout: 240_000, maxBuffer: 1024 * 1024 });
	} finally {
		try { execFileSync('/usr/bin/docker', ['rm', '--force', name], { timeout: 15_000, stdio: 'ignore' }); } catch { /* --rm removed the process namespace. */ }
	}
}

function verifyPdf(scratch: string, mode: string) {
	const document = `/proof/${mode}.pdf`;
	const merged = `/proof/${mode}-merged.pdf`;
	toolbox(scratch, ['qpdf', '--check', document], false);
	toolbox(scratch, ['qpdf', '--check', merged], false);
	if (toolbox(scratch, ['qpdf', '--show-npages', merged], false).toString().trim() !== '2') throw new Error('Merged consumer PDF does not have two pages.');
	assertOneA5Page(toolbox(scratch, ['pdfinfo', document], false).toString());
	assertRenderedText(toolbox(scratch, ['pdftotext', document, '-'], false).toString(), 'YamPdf managed NuGet consumer');
	return { bytes: readFileSync(join(scratch, `${mode}.pdf`)).length, sha256: hash(join(scratch, `${mode}.pdf`)), mergedPages: 2, mergedSha256: hash(join(scratch, `${mode}-merged.pdf`)) };
}

export function proveDotnet(args: DotnetProofArgs) {
	if (args.sourceCommit !== undefined && !/^[a-f0-9]{40}$/u.test(args.sourceCommit)) throw new Error('Expected an exact NuGet component source commit.');
	const sourceCommit = args.sourceCommit ?? execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
	const readSource = (path: string) => args.sourceCommit === undefined
		? readFileSync(join(root, path))
		: execFileSync('git', ['show', `${sourceCommit}:${path}`], { cwd: root });
	const temporary = join(repository, '.cache/tmp');
	mkdirSync(temporary, { recursive: true });
	const scratch = mkdtempSync(join(temporary, 'dotnet-default-proof-'));
	let result: Record<string, unknown> | undefined;
	try {
		for (const name of ['consumer', 'home', 'tmp', 'feed', 'packages']) mkdirSync(join(scratch, name), { mode: 0o700 });
		writeFileSync(join(scratch, 'consumer/Program.cs'), readSource(`${binding}/tests/WorkerProvisionServiceTests.cs`));
		writeFileSync(join(scratch, 'fixture.pdf'), readSource('product/yampdf/core/tests/fixtures/signatures/certification.pdf'));
		writeFileSync(join(scratch, 'consumer/consumer.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable><NuGetAudit>false</NuGetAudit></PropertyGroup></Project>');
		if (args.candidate) copyFileSync(args.candidate, join(scratch, 'feed', `YamPdf.${args.version}.nupkg`));
		const source = args.candidate ? '/proof/feed' : 'https://api.nuget.org/v3/index.json';
		const runtime = toolbox(scratch, ['dotnet', '--version'], false).toString().trim();
		toolbox(scratch, ['dotnet', 'add', 'consumer.csproj', 'package', 'YamPdf', '--version', args.version, '--source', source], !args.candidate);
		const installed = join(scratch, 'packages/yampdf', args.version.toLowerCase(), `yampdf.${args.version.toLowerCase()}.nupkg`);
		const packageSha256 = hash(installed);
		if (args.candidate && packageSha256 !== hash(args.candidate)) throw new Error('Consumer package digest differs from the admitted archive.');
		toolbox(scratch, ['dotnet', 'build', 'consumer.csproj', '--no-restore', '-m:1', '--nologo'], false);
		const command = ['dotnet', 'bin/Debug/net10.0/consumer.dll'];
		const start = Date.now();
		const coldLog = toolbox(scratch, [...command, 'cold'], true).toString().trim();
		const coldMs = Date.now() - start;
		const warmStart = Date.now();
		const warmLog = toolbox(scratch, ['env', 'YAMPDF_OFFLINE=true', ...command, 'warm'], false).toString().trim();
		const warmMs = Date.now() - warmStart;
		const manifestBytes = readSource(`${binding}/src/worker-assets.json`);
		const manifestSha256 = createHash('sha256').update(manifestBytes).digest('hex');
		for (const mode of ['cold', 'warm']) {
			if (readFileSync(join(scratch, `${mode}-manifest.sha256`), 'utf8') !== manifestSha256) throw new Error('Installed assembly manifest differs from the admitted package source.');
		}
		const manifest = parseWorkerAssetManifest(JSON.parse(manifestBytes.toString('utf8')));
		const asset = manifest.assets.find(asset => asset.target === 'linux-x64-glibc');
		if (!asset) throw new Error('No admitted Linux x64 glibc worker.');
		const worker = join(scratch, 'cache/yampdf/workers', manifest.releaseTag, asset.sha256, asset.filename);
		if (hash(worker) !== asset.sha256 || readFileSync(worker).length !== asset.bytes) throw new Error('Managed cache differs from admitted worker.');
		const pin = JSON.parse(execFileSync('git', ['show', `${manifest.revision}:product/yampdf/core/toolchain/chrome-headless-shell.json`], { cwd: root, encoding: 'utf8' }));
		const engineVersion = pin.version;
		const target = pin.targets['linux-x64-glibc'];
		const engineRoot = join(scratch, 'cache/yampdf/engine', engineVersion, 'linux-x64-glibc');
		const recordPath = join(engineRoot, 'engine.lock.json');
		const record = JSON.parse(readFileSync(recordPath, 'utf8'));
		const engineBinarySha256 = hash(join(engineRoot, target.archiveRoot, target.executable));
		if (record.version !== engineVersion || record.sha256 !== target.sha256 || record.binarySha256 !== engineBinarySha256) throw new Error('Managed engine activation differs from the certified worker pin.');
		result = { kind: args.candidate ? 'dotnet-private-installed-default-render-v1' : 'dotnet-public-installed-default-render-v1',
			status: 'passed', version: args.version, runtime, packageSha256, origin: source, manifestSha256,
			worker: { release: manifest.releaseTag, revision: manifest.revision, sha256: asset.sha256, bytes: asset.bytes },
			engine: { version: engineVersion, archiveSha256: target.sha256, binarySha256: engineBinarySha256, recordSha256: hash(recordPath) },
			cold: { ...verifyPdf(scratch, 'cold'), milliseconds: coldMs, network: 'bridge', log: coldLog },
			warm: { ...verifyPdf(scratch, 'warm'), milliseconds: warmMs, network: 'none', log: warmLog },
			source: sourceCommit };
	} finally { rmSync(scratch, { recursive: true, force: true }); }
	if (!result) throw new Error('No measured proof.');
	writeFileSync(args.output, JSON.stringify({ ...result, scratchRemoved: !existsSync(scratch) }, null, 2) + '\n', { flag: 'wx' });
	return result;
}

if (import.meta.main) {
	if (process.argv.includes('--help') || process.argv.length === 2) {
		console.log('Usage: bun tools/scripts/package/dotnet-default-proof.script.ts --live --version=VERSION --output=ABS_NEW_CHECKPOINT_JSON [--candidate=ABS_NUPKG]');
		console.log('Without --candidate, installs the exact public NuGet package. Runs cold and physically disconnected warm consumers.');
	} else {
		console.log(JSON.stringify(proveDotnet(parseDotnetProofArgs(process.argv.slice(2))), null, 2));
	}
}
