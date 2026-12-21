/** Read-only public Go module qualification for an exact, certified release. */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, isAbsolute, relative, resolve, sep } from 'node:path';
import { ROOT, git, listFiles } from '../release/engine/git.helper.ts';
import { goModuleTagAt, loadTargetRegistry } from '../release/engine/registry.helper.ts';
import { verifyRegistryCandidateProvenance } from './registry-candidate-provenance.script.ts';
import { admitManagedWorkerManifest } from '../release/engine/php-worker-adoption.service.ts';
import { parseWorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { assertOneA5Page, assertRenderedText, runPhpProofToolbox } from './php-default-render-proof.script.ts';
import { assertPublicProofOutput, readOfficialManifest } from './public-consumer-proof.script.ts';

const usage = 'go-public-consumer-proof VERSION COMMIT --promotion=PR --output=ABSOLUTE_CHECKPOINT [--live]';
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:alpha|beta)\.(0|[1-9]\d*))?$/u;
const checksum = /^h1:[A-Za-z0-9+/]{43}=$/u;
const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
const platform = 'linux-x64-glibc';
export const goPublicSentinel = 'YamPdf public Go installed default render';

export function goProducerInputsSha256(): string {
	const inputs = [import.meta.path, join(import.meta.dir, 'php-default-render-proof.script.ts'),
		join(import.meta.dir, 'public-consumer-proof.script.ts'), join(import.meta.dir, 'registry-candidate-provenance.script.ts')];
	return sha(JSON.stringify(inputs.map(path => [path.split('/').at(-1), sha(readFileSync(path))])));
}

export interface GoProofOptions { version: string; commit: string; promotion: number; output: string; live: boolean }
function requireProof(condition: unknown, detail: string): asserts condition {
	if (!condition) throw new Error(detail);
}
export function parseGoProofArgs(args: readonly string[]): GoProofOptions | null {
	if (args.length === 1 && args[0] === '--help') return null;
	const [version, commit, ...flags] = args;
	const output = flags.find(flag => flag.startsWith('--output='))?.slice(9);
	const promotion = Number(flags.find(flag => flag.startsWith('--promotion='))?.slice(12));
	const live = flags.includes('--live');
	requireProof(version && version.length <= 64 && versionPattern.test(version) && commit && /^[a-f0-9]{40}$/u.test(commit)
		&& Number.isSafeInteger(promotion) && promotion > 0 && output && isAbsolute(output)
		&& flags.length === (live ? 3 : 2) && new Set(flags.map(flag => flag.split('=')[0])).size === flags.length, usage);
	return { version, commit, promotion, output, live };
}

export function verifyGoDownload(download: Record<string, unknown>, module: string, version: string, commit: string, nestedTag: string, sums: string): void {
	requireProof(download.Path === module && download.Version === `v${version}` && typeof download.Sum === 'string'
		&& checksum.test(download.Sum) && typeof download.GoModSum === 'string' && checksum.test(download.GoModSum), 'Public Go module identity or authenticated checksums differ');
	const lines = new Set(sums.trim().split('\n'));
	requireProof(lines.has(`${module} v${version} ${download.Sum}`) && lines.has(`${module} v${version}/go.mod ${download.GoModSum}`), 'Installed go.sum differs from verified module');
	if (download.Origin !== undefined) {
		const origin = download.Origin as Record<string, unknown>;
		requireProof(origin.Hash === undefined || origin.Hash === commit, 'Public proxy origin commit differs');
		requireProof(origin.Ref === undefined || origin.Ref === `refs/tags/${nestedTag}`, 'Public proxy origin nested tag differs');
	}
}

/** Compare every extracted module file with the certified source, including inherited LICENSE. */
export function verifyGoModuleFiles(directory: string, expected: ReadonlyMap<string, string>): void {
	const seen = new Set<string>();
	function visit(parent: string) {
		for (const name of readdirSync(parent)) {
			const path = join(parent, name);
			const info = lstatSync(path);
			requireProof(!info.isSymbolicLink(), 'Unexpected symbolic link in public Go module');
			if (info.isDirectory()) { visit(path); continue; }
			const key = relative(directory, path).split(sep).join('/');
			const digest = expected.get(key);
			requireProof(info.isFile() && digest && sha(readFileSync(path)) === digest, `Public Go module source differs: ${key}`);
			seen.add(key);
		}
	}
	visit(directory);
	requireProof(seen.size === expected.size, 'Public Go module does not contain every certified source file');
}

export function consumerSource(module: string): string {
	return `package main

import (
    "context"
    "fmt"
    "os"
    "path/filepath"
    "strings"
    "time"

    yampdf ${JSON.stringify(module)}
)

func check(err error) {
    if err != nil {
        panic(err)
    }
}

func pages(client *yampdf.Client, ctx context.Context, path string, expected int) {
    value, err := client.InspectWithOptions(ctx, path, yampdf.InspectOptions{})
    check(err)
    if value.Pages != expected {
        panic("unexpected page count")
    }
}

func assertAbsent(path string) {
    if _, err := os.Stat(path); !os.IsNotExist(err) {
        panic("unexpected runtime activation: " + path)
    }
}

func assertRuntimeStopped(root string) {
    for attempt := 0; attempt < 20; attempt++ {
        active := false
        paths, _ := filepath.Glob("/proc/[0-9]*/exe")
        for _, path := range paths {
            executable, _ := os.Readlink(path)
            if strings.HasPrefix(executable, root + "/") {
                active = true
            }
        }
        if !active {
            return
        }
        time.Sleep(100 * time.Millisecond)
    }
    panic("runtime descendants remain")
}

func main() {
    ctx := context.Background()
    client, err := yampdf.New(yampdf.Config{})
    check(err)
    mode := os.Args[1]
    root := os.Getenv("XDG_CACHE_HOME")
    if mode == "inert" {
        assertAbsent(filepath.Join(root, "yampdf"))
        return
    }
    if mode == "cold" {
        pages(client, ctx, "fixture.pdf", 1)
        fixture, err := os.ReadFile("fixture.pdf")
        check(err)
        merged, err := client.MergeBytes(ctx, [][]byte{fixture, fixture})
        check(err)
        _, err = client.Save(ctx, merged, "/proof/consumer/pdf-only.pdf", false)
        check(err)
        pages(client, ctx, "pdf-only.pdf", 2)
        assertAbsent(filepath.Join(root, "yampdf", "engine"))
    }
    pdf, err := client.Render(ctx, yampdf.Job{"html": "<p>${goPublicSentinel}</p>", "size": "A5"})
    check(err)
    output := "/proof/consumer/" + mode + ".pdf"
    _, err = client.Save(ctx, pdf, output, false)
    check(err)
    pages(client, ctx, output, 1)
    merged, err := client.MergeBytes(ctx, [][]byte{pdf, pdf})
    check(err)
    mergedPath := "/proof/consumer/" + mode + "-merged.pdf"
    _, err = client.Save(ctx, merged, mergedPath, false)
    check(err)
    pages(client, ctx, mergedPath, 2)
    assertRuntimeStopped(root)
    fmt.Println("passed")
}
`;
}

function fixture(): string {
	let pdf = '%PDF-1.7\n';
	const offsets: number[] = [];
	for (const [index, object] of ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Count 1 /Kids [3 0 R] >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 174 200] /Resources <<>> >>'].entries()) {
		offsets.push(pdf.length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
	}
	return pdf + `xref\n0 4\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`;
}

export async function provePublicGo(options: GoProofOptions, root = ROOT): Promise<Record<string, unknown>> {
	assertPublicProofOutput(root, options.output);
	requireProof(options.live && process.platform === 'linux' && process.arch === 'x64', 'Explicit live proof on Linux x64 required');
	const definition = loadTargetRegistry(options.commit, root).components.go!;
	requireProof(definition.publishable && definition.registry === 'go-modules' && definition.versionSource === 'ledger' && definition.workerManifest && definition.tagPrefix, 'Tagged Go registry identity is not enabled');
	const componentTag = `${definition.tagPrefix}${options.version}`;
	const provenance = verifyRegistryCandidateProvenance({ component: 'go', tag: componentTag, pullRequest: options.promotion }, root);
	requireProof(provenance.commit === options.commit && provenance.version === options.version, 'Promotion identity differs');
	const nestedTag = goModuleTagAt(definition, options.version, options.commit, root);
	requireProof(nestedTag && git(['cat-file', '-t', `refs/tags/${nestedTag}`], root).trim() === 'tag'
		&& git(['rev-parse', `refs/tags/${nestedTag}^{commit}`], root).trim() === options.commit, 'Nested Go module tag differs');
	const module = `${definition.goModuleRepository}/${definition.path}`;
	const raw = git(['show', `${options.commit}:${definition.workerManifest}`], root);
	admitManagedWorkerManifest(raw, root, 'go');
	const worker = parseWorkerAssetManifest(JSON.parse(raw));
	const officialManifest = parseWorkerAssetManifest(JSON.parse((await readOfficialManifest(worker.releaseTag, fetch)).toString()));
	requireProof(JSON.stringify(officialManifest) === JSON.stringify(worker), 'Official worker differs from embedded pin');
	const asset = worker.assets.find(asset => asset.target === platform);
	const pin = JSON.parse(git(['show', `${worker.revision}:product/yampdf/core/toolchain/chrome-headless-shell.json`], root));
	const target = pin.targets[platform];
	requireProof(asset && target && !pin.revoked?.includes(pin.version), 'Adopted worker/browser target is unavailable');
	const files = new Map(listFiles(options.commit, definition.path, root).map(path => [path.slice(definition.path.length + 1), sha(git(['show', `${options.commit}:${path}`], root))]));
	if (!files.has('LICENSE')) files.set('LICENSE', sha(git(['show', `${options.commit}:LICENSE`], root)));
	const result: Record<string, unknown> = { schemaVersion: 1, protocol: 'go-public-installed-default-render-v1', kind: 'go', expectedVersion: options.version,
		expectedCommit: options.commit, promotion: options.promotion, certifiedCandidate: provenance.certifiedCandidate, nestedTag, startedAt: new Date().toISOString(),
		platform, producerInputsSha256: goProducerInputsSha256(), network: {cold:'bridge',warm:'none'}, registryWrites: 0, result: 'failed' };
	const scratch = createRepositoryFixture(root);
	try {
		for (const name of ['consumer','home','runtime-cache','runtime-tmp','module-cache','build-cache']) mkdirSync(join(scratch,name), {mode:0o700});
		const consumer = join(scratch,'consumer');
		writeFileSync(join(consumer,'main.go'), consumerSource(module));
		writeFileSync(join(consumer,'fixture.pdf'), fixture());
		const run = (command: string[], network = false) => runPhpProofToolbox(scratch,command,network).toString();
		const go = (args: string[], network = false) => run(['env','GOENV=off','GOWORK=off','GOTOOLCHAIN=local','GOMAXPROCS=2','GOFLAGS=-p=2 -modcacherw',
			'GOMODCACHE=/proof/module-cache','GOCACHE=/proof/build-cache','GOPRIVATE=','GONOSUMDB=','GONOPROXY=','GOVCS=*:off','GOSUMDB=sum.golang.org',
			`GOPROXY=${network ? 'https://proxy.golang.org' : 'off'}`,'go',...args],network);
		go(['mod','init','proof.yampdf/consumer']);
		// Go selects the highest ordinary numeric version by default. Explicit
		// prereleases may coexist with a preferred numeric version.
		const installTarget = options.version.includes('-') ? `${module}@v${options.version}` : module;
		go(['get', installTarget], true);
		const downloaded = JSON.parse(go(['mod','download','-json',`${module}@v${options.version}`],true));
		verifyGoDownload(downloaded,module,options.version,options.commit,nestedTag,readFileSync(join(consumer,'go.sum'),'utf8'));
		const installed = JSON.parse(go(['list','-m','-json',module]));
		requireProof(installed.Path===module && installed.Version===`v${options.version}` && !installed.Replace, 'Ordinary Go consumer resolved a substitute');
		const local = (path: unknown) => {
			requireProof(typeof path === 'string' && path.startsWith('/proof/module-cache/') && resolve(path) === path, 'Module artifact escaped owned cache');
			return join(scratch,path.slice('/proof/'.length));
		};
		verifyGoModuleFiles(local(downloaded.Dir),files);
		go(['mod','verify']);
		const archive = local(downloaded.Zip);
		result.registry = { module, version: downloaded.Version, sum: downloaded.Sum, goModSum: downloaded.GoModSum,
			archiveSha256: sha(readFileSync(archive)), archiveBytes: statSync(archive).size,
			runtime:go(['env','GOVERSION']).trim(), installTarget, proxy:'https://proxy.golang.org', sumdb:'sum.golang.org', exactSourceFiles:files.size };
		go(['build','-o','consumer','.']);
		run(['./consumer','inert']); result.importInert = true;
		const workerPath = join(scratch,'runtime-cache/yampdf/workers',worker.releaseTag,asset.sha256,asset.filename);
		const engineRoot = join(scratch,'runtime-cache/yampdf/engine',pin.version,platform);
		const recordPath = join(engineRoot,'engine.lock.json');
		const binary = join(engineRoot,target.archiveRoot,target.executable);
		const oracle = (mode: string, network: boolean) => {
			const start=Date.now();
			requireProof(run(network?['./consumer',mode]:['env','YAMPDF_OFFLINE=1','./consumer',mode],network).trim()==='passed','Go consumer did not complete');
			const path=`/proof/consumer/${mode}.pdf`;
			run(['qpdf','--check',path]); assertOneA5Page(run(['pdfinfo',path])); assertRenderedText(run(['pdftotext',path,'-']),goPublicSentinel);
			run(['qpdf','--check',`/proof/consumer/${mode}-merged.pdf`]);
			requireProof(/^Pages:\s+2\s*$/mu.test(run(['pdfinfo',`/proof/consumer/${mode}-merged.pdf`])), 'Merged PDF oracle failed');
			const pdf = readFileSync(join(consumer, `${mode}.pdf`));
			const merged = readFileSync(join(consumer, `${mode}-merged.pdf`));
			return { milliseconds: Date.now()-start, qpdf: 'passed', pages: 1, mergedPages: 2, size: 'A5',
				text: goPublicSentinel, bytes: pdf.length, sha256: sha(pdf), mergedBytes: merged.length, mergedSha256: sha(merged), noWorkerProcessRemained: true }; 
		};
		result.cold=oracle('cold',true);
		run(['qpdf','--check','/proof/consumer/pdf-only.pdf']); result.pdfOnlyBeforeBrowser=true;
		requireProof(statSync(workerPath).size===asset.bytes && sha(readFileSync(workerPath))===asset.sha256,'Activated worker differs');
		const record=readFileSync(recordPath); const activation=JSON.parse(record.toString());
		requireProof(activation.version===pin.version && activation.sha256===target.sha256 && activation.binarySha256===sha(readFileSync(binary)),'Activated browser differs');
		result.warm=oracle('warm',false);
		requireProof(readFileSync(recordPath).equals(record) && sha(readFileSync(workerPath))===asset.sha256,'Warm run changed runtime identity');
		result.worker={releaseTag:worker.releaseTag,revision:worker.revision,coreVersion:worker.coreVersion,sha256:asset.sha256,bytes:asset.bytes,manifestSha256:sha(raw)};
		result.engine={version:pin.version,archiveSha256:target.sha256,binarySha256:activation.binarySha256,recordSha256:sha(record)};
		result.result='passed';
	} catch { result.error='Public Go installation or managed PDF verification failed'; }
	finally {
		try { rmSync(scratch,{recursive:true,force:true}); requireProof(!existsSync(scratch),'Scratch remains'); result.scratchRemoved=true; }
		catch { result.scratchRemoved=false; result.result='failed'; result.error='Owned Go consumer cleanup failed'; }
		result.finishedAt=new Date().toISOString();
		writeFileSync(options.output,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
	}
	return result;
}

if (import.meta.main) {
	try {
		const options=parseGoProofArgs(process.argv.slice(2));
		const result=options ? options.live ? await provePublicGo(options) : {mode:'read-only-plan',...options} : {help:usage};
		console.log(JSON.stringify(result,null,2));
		if ('result' in result && result.result!=='passed') process.exitCode=1;
	} catch { console.error(usage); process.exitCode=1; }
}
