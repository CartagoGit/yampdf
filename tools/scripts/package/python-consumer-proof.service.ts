/** One actual installed Python harness for distinct private-candidate and public-registry proofs. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, copyFileSync, existsSync, lstatSync, openSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { awaitPypiSimpleIndex, awaitPypiVisibility, PypiVisibilityTimeout, observePypiVersion, pythonRegistryVersion, readPypiArchive, verifyPythonArchiveInventory, type PythonArchive } from '../release/engine/pypi-metadata.service.ts';
import { type RegistryRead } from '../release/engine/composer-metadata.service.ts';
import { parseWorkerAssetManifest, type WorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { assertOneA5Page, assertRenderedText, runPhpProofToolbox } from './php-default-render-proof.script.ts';
import { npmCoreVersionAt, verifyNpmWorkerManifestIdentity } from './npm-worker-input.service.ts';
import { planRegistryPublication } from './registry-publication-plan.script.ts';
import { verifyRegistryReceipt } from './registry-candidate.script.ts';

const sha = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');
export const PYTHON_PROOF_PROTOCOLS = {
	candidate: 'python-candidate-installed-default-render-v1', public: 'python-public-installed-default-render-v1',
} as const;
export interface PythonCandidateRequest { directory: string; tag: string; promotion: number }
export interface PythonProofDependencies {
	plan: typeof planRegistryPublication;
	git: typeof git;
	read: RegistryRead;
	pause?: (milliseconds: number) => Promise<unknown>;
	readManifest: (tag: string) => Promise<Buffer>;
	toolbox: typeof runPhpProofToolbox;
	fixture: typeof createRepositoryFixture;
	remove: (path: string) => void;
}
interface EngineTarget { archiveRoot: string; executable: string; sha256: string }
interface EnginePin { version: string; revoked?: string[]; targets: Record<string, EngineTarget> }
export interface AdmittedPythonCandidate {
	directory: string; version: string; commit: string; tag: string; promotion: number; certifiedCandidate: string;
	archives: readonly PythonArchive[]; receiptSha256: string; manifestBytes: Buffer; worker: WorkerAssetManifest; enginePin: EnginePin;
}
export function pythonProducerInputsSha256(): string {
	return sha(JSON.stringify([import.meta.path, join(import.meta.dir, 'python-default-proof.script.ts'),
		join(import.meta.dir, 'public-consumer-proof.script.ts'), join(import.meta.dir, 'public-consumer-receipt.service.ts')]
		.map(path => [path.split('/').at(-1), sha(readFileSync(path))])));
}
function ensure(value: unknown, detail: string): asserts value { if (!value) throw new Error(detail); }
export async function admitPythonCandidate(request: PythonCandidateRequest, root: string, deps: PythonProofDependencies): Promise<AdmittedPythonCandidate> {
	const plan = await deps.plan('python', request, root);
	const candidate = plan.verifiedCandidate;
	ensure(candidate?.status === 'awaiting-registry-verification', 'Exact certified Python candidate required');
	const path = join(request.directory, 'receipt.json');
	const info = lstatSync(path);
	ensure(info.isFile() && !info.isSymbolicLink() && info.size > 0 && info.size <= 1024 * 1024, 'Invalid bounded Python candidate receipt');
	const receiptBytes = readFileSync(path);
	const receipt = await verifyRegistryReceipt(request.directory, { component: 'python', commit: candidate.commit, version: candidate.version }, JSON.parse(receiptBytes.toString()));
	verifyPythonArchiveInventory(receipt.artifacts, candidate.version);
	const wheel = receipt.artifacts.find(file => file.file.endsWith('.whl'))!;
	const manifestBytes = execFileSync('unzip', ['-p', join(request.directory, wheel.file), 'yampdf/worker-assets.json'], { timeout: 15_000, maxBuffer: 64 * 1024 });
	const worker = parseWorkerAssetManifest(JSON.parse(manifestBytes.toString()));
	verifyNpmWorkerManifestIdentity(worker, candidate.commit, npmCoreVersionAt(candidate.commit));
	const official = await deps.readManifest(worker.releaseTag);
	ensure(official.equals(manifestBytes), 'Installed candidate manifest differs from exact official release');
	const platform = worker.assets.find(asset => asset.target === 'linux-x64-glibc');
	ensure(platform && receipt.consumers.some(consumer => consumer.platform === 'linux-x64-glibc'
		&& consumer.pythonWorker?.manifestSha256 === sha(manifestBytes) && consumer.pythonWorker.workerSha256 === platform.sha256), 'Candidate lacks actual protected-worker consumer proof');
	const enginePin = JSON.parse(deps.git(['show', `${worker.revision}:product/yampdf/core/toolchain/chrome-headless-shell.json`], root)) as EnginePin;
	ensure(enginePin.version && !enginePin.revoked?.includes(enginePin.version) && enginePin.targets['linux-x64-glibc']
		&& /^[a-f0-9]{64}$/u.test(enginePin.targets['linux-x64-glibc']!.sha256), 'Adopted core engine pin unavailable');
	return { directory: request.directory, version: candidate.version, commit: candidate.commit, tag: candidate.tag,
		promotion: candidate.promotion, certifiedCandidate: candidate.certifiedCandidate, archives: receipt.artifacts,
		receiptSha256: sha(receiptBytes), manifestBytes, worker, enginePin };
}

const pythonConsumer = String.raw`
import importlib.metadata,json,os,pathlib,subprocess,sys,time
for key in ['YAMPDF_WORKER','YAMPDF_WORKER_CACHE','YAMPDF_ENGINE','YAMPDF_CHROME','YAMPDF_ENGINE_URL','YAMPDF_ENGINE_SHA256','YAMPDF_NO_SANDBOX','YAMPDF_OFFLINE']:
    assert key not in os.environ
import yampdf
mode,origin=sys.argv[1:]
sentinel='YamPdf '+origin+' python installed default render'
started=time.monotonic()
pdf=yampdf.render({'html':'<!doctype html><html><body><h1>'+sentinel+'</h1></body></html>','size':'A5','margin':'10mm'})
elapsed=(time.monotonic()-started)*1000
assert pdf.startswith(b'%PDF-')
yampdf.save(pdf,mode+'.pdf')
inspection=yampdf.inspect(mode+'.pdf')
merged=yampdf.merge_bytes([pdf,pdf])
yampdf.save(merged,mode+'-merged.pdf')
processes=subprocess.check_output(['ps','-eo','stat=,comm='],text=True)
assert not any(not line.split()[0].startswith('Z') and any(name in line for name in ['yampdf-worker','chrome-headless','chrome_crashpad']) for line in processes.splitlines())
print(json.dumps({'milliseconds':elapsed,'version':yampdf.version(),'bytes':len(pdf),'inspection':inspection,'noWorkerProcessRemained':True,'module':yampdf.__file__,'runtime':sys.version.split()[0]}))
`;

/** pip can see an older healthy index than the host that checked the public archive bytes. */
function pipListsOtherVersions(error: unknown, version: string): boolean {
	if (!(error instanceof Error) || !('status' in error) || error.status !== 1
		|| !('stderr' in error) || !Buffer.isBuffer(error.stderr)) return false;
	const lines = error.stderr.toString('utf8').trim().split(/\r?\n/u);
	const requirement = `yampdf==${version}`;
	const prefix = `ERROR: Could not find a version that satisfies the requirement ${requirement} (from versions: `;
	if (lines.length !== 2 || lines[1] !== `ERROR: No matching distribution found for ${requirement}`
		|| !lines[0]!.startsWith(prefix) || !lines[0]!.endsWith(')')) return false;
	const versions = lines[0]!.slice(prefix.length, -1).split(', ');
	return versions.every(value => /^\d+\.\d+\.\d+(?:(?:a|b|rc)\d+)?$/u.test(value)) && !versions.includes(version);
}

/** Caller admits source/provenance and validates a new owner-held output path before invoking. */
export async function proveInstalledPython(origin: 'candidate' | 'public', candidate: AdmittedPythonCandidate,
	root: string, deps: PythonProofDependencies): Promise<Record<string, unknown>> {
	ensure(process.platform === 'linux' && process.arch === 'x64', 'Python default producer currently requires Linux x64 glibc');
	const startedAt = new Date().toISOString();
	let publicObservation;
	if (origin === 'public') {
		publicObservation = await observePypiVersion(candidate.version, candidate.archives, deps.read);
		ensure(publicObservation.status === 'verified', 'Exact Python wheel/sdist are not actually public');
		for (const archive of publicObservation.files) await readPypiArchive(archive, deps.read);
		await awaitPypiSimpleIndex(candidate.version, publicObservation.files, deps.read);
	}
	const scratch = deps.fixture(root);
	const proof: Record<string, unknown> = {
		schemaVersion: 1, protocol: PYTHON_PROOF_PROTOCOLS[origin], kind: 'python', origin, result: 'running',
		expectedVersion: candidate.version, expectedCommit: candidate.commit, startedAt,
		producerInputsSha256: pythonProducerInputsSha256(), platform: 'linux-x64-glibc',
		candidate: { tag: candidate.tag, promotion: candidate.promotion, certifiedCandidate: candidate.certifiedCandidate,
			receiptSha256: candidate.receiptSha256, archives: candidate.archives },
		network: { cold: 'bridge', warm: 'none' }, registryWrites: 0,
	};
	const run = (command: string[], network = false) => deps.toolbox(scratch, command, network).toString();
	try {
		for (const name of ['consumer', 'home', 'runtime-cache', 'runtime-tmp', 'composer-home', 'archives']) mkdirSync(join(scratch, name), { mode: 0o700 });
		for (const archive of candidate.archives) {
			copyFileSync(join(candidate.directory, archive.file), join(scratch, 'archives', archive.file));
			const bytes = readFileSync(join(scratch, 'archives', archive.file));
			ensure(bytes.length === archive.bytes && sha(bytes) === archive.sha256, 'Candidate archive changed during proof staging');
		}
		run(['python3', '-m', 'venv', '/proof/consumer/venv']);
		const python = '/proof/consumer/venv/bin/python';
		const wheel = candidate.archives.find(archive => archive.file.endsWith('.whl'))!;
		const pep = pythonRegistryVersion(candidate.version);
		if (origin === 'public') {
			writeFileSync(join(scratch, 'consumer', 'requirements.txt'), `yampdf==${pep} --hash=sha256:${wheel.sha256}\n`);
			await awaitPypiVisibility(() => {
				try {
					run([python, '-IB', '-m', 'pip', '--isolated', '--disable-pip-version-check', '--no-cache-dir', 'install',
						'--index-url', 'https://pypi.org/simple', '--only-binary=:all:', '--require-hashes', '--report', '/proof/consumer/install-report.json', '-r', '/proof/consumer/requirements.txt'], true);
					return true;
				} catch (error) {
					if (!pipListsOtherVersions(error, pep)) throw error;
					return false;
				}
			}, 'Timed out waiting for pip to see the certified public wheel', deps.pause);
			const report = JSON.parse(readFileSync(join(scratch, 'consumer/install-report.json'), 'utf8'));
			ensure(report.install?.length === 1 && report.install[0].metadata?.name === 'yampdf' && report.install[0].metadata?.version === pep
				&& report.install[0].download_info?.url === publicObservation!.files.find(file => file.file === wheel.file)?.url
				&& report.install[0].download_info?.archive_info?.hashes?.sha256 === wheel.sha256, 'Ordinary pip source/bytes differ from public candidate');
			proof.registry = { package: 'yampdf', installed: pep, index: 'https://pypi.org/simple', metadataUrl: publicObservation!.metadataUrl,
				metadataSha256: publicObservation!.metadataSha256, files: publicObservation!.files };
		} else {
			run([python, '-IB', '-m', 'pip', '--isolated', '--disable-pip-version-check', '--no-cache-dir', 'install', '--no-index', '--no-deps', `/proof/archives/${wheel.file}`]);
		}
		const imported = JSON.parse(run([python, '-IB', '-c', String.raw`
import importlib.metadata,json,pathlib,sys
assert not pathlib.Path('/proof/home/.cache/yampdf/workers').exists()
assert not pathlib.Path('/proof/runtime-cache/yampdf/engine').exists()
import yampdf
assert not pathlib.Path('/proof/home/.cache/yampdf/workers').exists()
assert not pathlib.Path('/proof/runtime-cache/yampdf/engine').exists()
print(json.dumps({'version':importlib.metadata.version('yampdf'),'module':yampdf.__file__,'runtime':sys.version.split()[0]}))
`]));
		ensure(imported.version === pep && imported.module.startsWith('/proof/consumer/venv/'), 'Private installed import identity differs');
		proof.importInert = true;
		proof.runtime = imported.runtime;
		writeFileSync(join(scratch, 'consumer/consumer.py'), pythonConsumer);
		const oracle = (mode: string) => {
			run(['qpdf', '--check', `/proof/consumer/${mode}.pdf`]);
			assertOneA5Page(run(['pdfinfo', `/proof/consumer/${mode}.pdf`]));
			const text = `YamPdf ${origin} python installed default render`;
			assertRenderedText(run(['pdftotext', `/proof/consumer/${mode}.pdf`, '-']), text);
			ensure(run(['qpdf', '--show-npages', `/proof/consumer/${mode}-merged.pdf`]).trim() === '2', 'Actual merged document has wrong pages');
			run(['qpdf', '--check', `/proof/consumer/${mode}-merged.pdf`]);
			const bytes = readFileSync(join(scratch, 'consumer', `${mode}.pdf`));
			return { qpdf: 'passed', pages: 1, size: 'A5', text, sha256: sha(bytes), bytes: bytes.length, mergedPages: 2 };
		};
		const cold = JSON.parse(run([python, '-IB', 'consumer.py', 'cold', origin], true));
		proof.cold = { ...cold, ...oracle('cold') };
		const installedManifest = join(scratch, imported.module.replace('/proof/', '').replace(/__init__\.py$/u, 'worker-assets.json'));
		ensure(readFileSync(installedManifest).equals(candidate.manifestBytes), 'Actual installed manifest differs from official candidate');
		const asset = candidate.worker.assets.find(asset => asset.target === 'linux-x64-glibc')!;
		const worker = join(scratch, 'home/.cache/yampdf/workers', candidate.worker.releaseTag, asset.sha256, asset.filename);
		ensure(statSync(worker).size === asset.bytes && sha(readFileSync(worker)) === asset.sha256, 'Actual worker differs from official pin');
		const target = candidate.enginePin.targets['linux-x64-glibc']!;
		const engineRoot = join(scratch, 'runtime-cache/yampdf/engine', candidate.enginePin.version, 'linux-x64-glibc');
		const record = join(engineRoot, 'engine.lock.json');
		const recordBytes = readFileSync(record);
		const activation = JSON.parse(recordBytes.toString());
		ensure(activation.version === candidate.enginePin.version && activation.sha256 === target.sha256
			&& activation.binarySha256 === sha(readFileSync(join(engineRoot, target.archiveRoot, target.executable))), 'Actual engine differs from adopted core pin');
		const warm = JSON.parse(run([python, '-IB', 'consumer.py', 'warm', origin]));
		proof.warm = { ...warm, ...oracle('warm') };
		ensure(readFileSync(record).equals(recordBytes) && sha(readFileSync(worker)) === asset.sha256, 'Disconnected warm run changed verified activation');
		for (const result of [cold, warm]) ensure([candidate.version, pep].includes(result.version?.bindingVersion)
			&& result.version?.coreVersion === candidate.worker.coreVersion && result.noWorkerProcessRemained === true, 'Actual runtime version or cleanup differs');
		proof.worker = { releaseTag: candidate.worker.releaseTag, revision: candidate.worker.revision, coreVersion: candidate.worker.coreVersion,
			sha256: asset.sha256, bytes: asset.bytes, manifestSha256: sha(candidate.manifestBytes) };
		proof.engine = { version: activation.version, archiveSha256: activation.sha256, binarySha256: activation.binarySha256, recordSha256: sha(recordBytes) };
		proof.result = 'passed';
	} catch (error) {
		proof.result = 'failed';
		proof.error = error instanceof PypiVisibilityTimeout ? error.message : 'Installed Python default-render proof failed';
	}
	finally {
		deps.remove(scratch);
		proof.scratchRemoved = !existsSync(scratch);
		proof.finishedAt = new Date().toISOString();
		if (!proof.scratchRemoved) { proof.result = 'failed'; proof.error = 'Python proof scratch cleanup failed'; }
	}
	return proof;
}
export const pythonProofBaseDependencies = { plan: planRegistryPublication, git, read: fetch,
	toolbox: runPhpProofToolbox, fixture: createRepositoryFixture, remove: (path: string) => rmSync(path, { recursive: true, force: true }) };

/** The caller already checked the private checkpoint ancestry; exclusive creation preserves previous evidence. */
export function writePythonProof(output: string, value: Record<string, unknown>): void {
	const body = JSON.stringify(value, null, 2) + '\n';
	if (Buffer.byteLength(body) > 64 * 1024) throw new Error('Python proof exceeds receipt bound');
	const descriptor = openSync(output, 'wx', 0o600);
	try { writeFileSync(descriptor, body); } finally { closeSync(descriptor); }
}
