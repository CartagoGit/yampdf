/** Private Maven consumer proof. No registry writes or inherited credentials. */
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { parseWorkerAssetManifest, type WorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { npmCoreVersionAt, verifyNpmWorkerManifestIdentity } from './npm-worker-input.service.ts';
import { assertOneA5Page, assertRenderedText } from './php-default-render-proof.script.ts';
import { parseJavaToolchainPin } from '../../../libs/native/java-toolchain.helper.ts';
import { onePagePdf } from '../../../apps/preview/tests/synthetic-pdf.helper.ts';

const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const platform = 'linux-x64-glibc';
export const javaManagedConsumerSentinel = 'YamPdf isolated Maven managed consumer';
export const javaManagedConsumerSource = `import io.yampdf.YamPdfClient;
import java.nio.file.*;
import java.util.*;
public class Consumer {
    public static void main(String[] args) throws Exception {
        var client = new YamPdfClient();
        if (args[0].equals("inert")) {
            if (Files.exists(Path.of("/proof/runtime-cache/yampdf/workers"))) throw new AssertionError("Construction is not inert");
            System.out.println(System.getProperty("java.runtime.version"));
            return;
        }
        if (args[0].equals("cold")) {
            var fixture = Path.of("source.pdf");
            if (!client.inspect(fixture).contains("\\\"pages\\\":1")) throw new AssertionError("PDF-only first inspection failed");
            client.mergeFiles(List.of(fixture, fixture), Path.of("pdf-only-merged.pdf"));
            if (Files.exists(Path.of("/proof/runtime-cache/yampdf/engine"))) throw new AssertionError("PDF-only operation activated the browser");
        }
        var pdf = Path.of(args[0] + ".pdf");
        Files.write(pdf, client.render("{\\\"html\\\":\\\"<h1>${javaManagedConsumerSentinel}</h1>\\\",\\\"size\\\":\\\"A5\\\",\\\"network\\\":false}"));
        if (!client.inspect(pdf).contains("\\\"pages\\\":1")) throw new AssertionError("Inspect page count");
        var merged = Path.of(args[0] + "-merged.pdf");
        client.mergeFiles(List.of(pdf, pdf), merged);
        if (!client.inspect(merged).contains("\\\"pages\\\":2")) throw new AssertionError("Merge page count");
        for (int attempt = 0; attempt < 20; attempt++) {
            boolean active = ProcessHandle.allProcesses().anyMatch(process -> process.info().command()
                .map(command -> command.contains("/proof/runtime-cache/")).orElse(false));
            if (!active) return;
            Thread.sleep(100);
        }
        throw new AssertionError("Runtime process remained");
    }
}
`;

export function runJavaProofToolbox(scratch: string, command: string[], network: boolean): Buffer {
	const name = `yampdf-java-proof-${randomUUID()}`;
	try {
		return execFileSync('docker', ['run', '--pull=never', '--rm', '--init', '--name', name,
			'--cpus=2', '--memory=1536m', '--pids-limit=256', '--network', network ? 'bridge' : 'none',
			'--user', `${process.getuid!()}:${process.getgid!()}`,
			'--mount', `type=bind,src=${scratch},dst=/proof`, '--workdir', '/proof/consumer',
			'yampdf-toolbox', 'env', '-i', 'PATH=/usr/local/bin:/usr/bin:/bin', 'HOME=/proof/home',
			'XDG_CACHE_HOME=/proof/runtime-cache', 'TMPDIR=/proof/runtime-tmp', 'MAVEN_OPTS=-Xmx512m',
			...command], { timeout: 240_000, maxBuffer: 4 * 1024 * 1024 });
	} finally {
		try { execFileSync('docker', ['rm', '--force', name], { timeout: 15_000, stdio: 'ignore' }); } catch { /* --rm removed it already. */ }
	}
}

export interface JavaEnginePin { version: string; revoked?: string[]; targets: Record<string, { archiveRoot: string; executable: string; sha256: string }> }

export function verifyInstalledJavaRuntime(scratch: string, jar: string, pom: string, manifestBytes: Buffer,
	manifest: WorkerAssetManifest, engine: JavaEnginePin) {
	const asset = manifest.assets.find(asset => asset.target === platform);
	const target = engine.targets[platform];
	if (!asset || !target || engine.revoked?.includes(engine.version)) throw new Error('Managed Java worker or engine pin unavailable');
	const proof: Record<string, unknown> = {};
	const run = (command: string[], network = false) => runJavaProofToolbox(scratch, command, network);
	const installedManifest = run(['unzip', '-p', jar, 'io/yampdf/worker-assets.json']);
	if (!installedManifest.equals(manifestBytes)) throw new Error('Installed manifest differs from source');
	proof.jarSha256 = digest(readFileSync(join(scratch, jar.slice('/proof/'.length))));
	const { jacksonCoreVersion, jacksonCoreSha256 } = parseJavaToolchainPin(pom);
	const jacksonJar = `/proof/repo/tools/jackson/core/jackson-core/${jacksonCoreVersion}/jackson-core-${jacksonCoreVersion}.jar`;
	if (digest(readFileSync(join(scratch, jacksonJar.slice('/proof/'.length)))) !== jacksonCoreSha256) throw new Error('Installed Jackson differs from pin');
	const java = ['java', '-Xmx256m', '-cp', `/proof/consumer/target/classes:${jar}:${jacksonJar}`, 'Consumer'];
	const runtime = run([...java, 'inert']).toString().trim();
	if (!runtime) throw new Error('Java runtime identity unavailable');
	proof.runtime = runtime;
	proof.importInert = true;
	if (existsSync(join(scratch, 'runtime-cache/yampdf'))) throw new Error('Inert construction populated runtime cache');
	const oracle = (mode: string) => {
		run(['qpdf', '--check', `${mode}.pdf`]);
		assertOneA5Page(run(['pdfinfo', `${mode}.pdf`]).toString());
		assertRenderedText(run(['pdftotext', `${mode}.pdf`, '-']).toString(), javaManagedConsumerSentinel);
		run(['qpdf', '--check', `${mode}-merged.pdf`]);
		if (run(['qpdf', '--show-npages', `${mode}-merged.pdf`]).toString().trim() !== '2') throw new Error('Merged page count differs');
		const bytes = readFileSync(join(scratch, 'consumer', `${mode}.pdf`));
		return { sha256: digest(bytes), bytes: bytes.length, pages: 1, size: 'A5', mergedPages: 2, noRuntimeProcessRemained: true };
	};
	run([...java, 'cold'], true);
	run(['qpdf', '--check', 'pdf-only-merged.pdf']);
	if (run(['qpdf', '--show-npages', 'pdf-only-merged.pdf']).toString().trim() !== '2') throw new Error('PDF-only merged pages differ');
	proof.cold = { ...oracle('cold'), pdfOnlyBeforeBrowser: true };
	const worker = join(scratch, 'runtime-cache/yampdf/workers', manifest.releaseTag, asset.sha256, asset.filename);
	if (statSync(worker).size !== asset.bytes || digest(readFileSync(worker)) !== asset.sha256) throw new Error('Worker digest differs');
	const engineRoot = join(scratch, 'runtime-cache/yampdf/engine', engine.version, platform);
	const engineRecord = readFileSync(join(engineRoot, 'engine.lock.json'));
	const activation = JSON.parse(engineRecord.toString());
	if (activation.version !== engine.version || activation.sha256 !== target.sha256 || activation.binarySha256 !== digest(readFileSync(join(engineRoot, target.archiveRoot, target.executable)))) throw new Error('Engine digest differs');
	proof.engineSha256 = activation.binarySha256;
	proof.engineArchiveSha256 = activation.sha256;
	proof.engineVersion = activation.version;
	run(['env', 'YAMPDF_OFFLINE=1', ...java, 'warm']);
	proof.warm = oracle('warm');
	if (digest(readFileSync(worker)) !== asset.sha256 || !readFileSync(join(engineRoot, 'engine.lock.json')).equals(engineRecord)) throw new Error('Offline activation changed');
	return proof;
}

export function prepareJavaConsumer(scratch: string, pom: string, group: string, artifact: string, version: string, privateRepository = false): void {
	const compiler = /<artifactId>maven-compiler-plugin<\/artifactId>\s*<version>([0-9]+\.[0-9]+\.[0-9]+)<\/version>/u.exec(pom)?.[1];
	if (!compiler || !/^[a-zA-Z0-9_.-]+$/u.test(group) || !/^[a-zA-Z0-9_.-]+$/u.test(artifact)
		|| !/^[a-zA-Z0-9_.-]+$/u.test(version)) throw new Error('Java consumer coordinate or compiler pin invalid');
	const repositories = privateRepository ? '<repositories><repository><id>proof-candidate</id><url>file:///proof/candidate-repo</url></repository></repositories>' : '';
	writeFileSync(join(scratch, 'consumer/pom.xml'), `<project xmlns="http://maven.apache.org/POM/4.0.0"><modelVersion>4.0.0</modelVersion><groupId>proof</groupId><artifactId>consumer</artifactId><version>1</version><properties><project.build.sourceEncoding>UTF-8</project.build.sourceEncoding></properties>${repositories}<dependencies><dependency><groupId>${group}</groupId><artifactId>${artifact}</artifactId><version>${version}</version></dependency></dependencies><build><plugins><plugin><groupId>org.apache.maven.plugins</groupId><artifactId>maven-compiler-plugin</artifactId><version>${compiler}</version><configuration><release>17</release></configuration></plugin></plugins></build></project>`);
	writeFileSync(join(scratch, 'consumer/src/main/java/Consumer.java'), javaManagedConsumerSource);
	writeFileSync(join(scratch, 'consumer/source.pdf'), Buffer.from(onePagePdf(420), 'base64'));
}

export function proveJavaDefault(root = ROOT, allowDownloads = false) {
	if (!allowDownloads) throw new Error('Explicit --allow-downloads is required for a cold managed worker proof');
	if (process.platform !== 'linux' || process.arch !== 'x64') throw new Error('Measured qualification currently requires Linux x64');
	const commit = git(['rev-parse', 'HEAD'], root).trim();
	const source = join(root, 'product/yampdf/bindings/java');
	const manifestBytes = readFileSync(join(source, 'src/main/resources/io/yampdf/worker-assets.json'));
	const manifest = parseWorkerAssetManifest(JSON.parse(manifestBytes.toString()));
	verifyNpmWorkerManifestIdentity(manifest, manifest.revision, npmCoreVersionAt(manifest.revision));
	const asset = manifest.assets.find(asset => asset.target === platform)!;
	const engine = JSON.parse(git(['show', `${manifest.revision}:product/yampdf/core/toolchain/chrome-headless-shell.json`], root));
	const scratch = createRepositoryFixture(root);
	const proof: Record<string, unknown> = { commit, workerManifestSha256: digest(manifestBytes), workerSha256: asset.sha256, platform };
	try {
		for (const path of ['source', 'consumer/src/main/java', 'repo', 'home', 'runtime-cache', 'runtime-tmp']) mkdirSync(join(scratch, path), { recursive: true });
		cpSync(join(source, 'src'), join(scratch, 'source/src'), { recursive: true });
		const pom = readFileSync(join(source, 'pom.xml'), 'utf8');
		writeFileSync(join(scratch, 'source/pom.xml'), pom);
		const version = /<artifactId>yampdf-java<\/artifactId>\s*<version>([^<]+)<\/version>/u.exec(pom)?.[1];
		if (!version) throw new Error('Missing private SDK version');
		prepareJavaConsumer(scratch, pom, 'io.yampdf', 'yampdf-java', version);
		const run = (command: string[], network = false) => runJavaProofToolbox(scratch, command, network);
		const maven = ['mvn', '--batch-mode', '--strict-checksums', '--no-transfer-progress', '-Dmaven.repo.local=/proof/repo', '-DskipTests'];
		run([...maven, '--file', '/proof/source/pom.xml', 'install'], true);
		run([...maven, '--offline', 'package']);
		const jar = `/proof/repo/io/yampdf/yampdf-java/${version}/yampdf-java-${version}.jar`;
		Object.assign(proof, verifyInstalledJavaRuntime(scratch, jar, pom, manifestBytes, manifest, engine));
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
	return { ...proof, result: 'passed', scratchRemoved: !existsSync(scratch) };
}

if (import.meta.main) {
	const receipt = proveJavaDefault(ROOT, process.argv.includes('--allow-downloads'));
	console.log(JSON.stringify(receipt, null, 2));
}
