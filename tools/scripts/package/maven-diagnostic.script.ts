/** Read-only Central status for an accepted deployment from an authenticated failed attempt. */
import { parseArgs } from 'node:util';
import { readRegistryGithub, readRegistryWorkflowArtifact, registryEvidenceSha256 } from '../release/engine/registry-workflow-artifact.service.ts';
import { ROOT, git } from '../release/engine/git.helper.ts';
import { verifyRegistryWorkflowSource } from '../release/release.script.ts';
import { mavenBearer, mavenDeploymentState, mavenPublicationIdentity, validateMavenAuthority, type MavenCandidate } from './maven-publication.service.ts';
import { mavenBundleLayout } from './registry-candidate.script.ts';
import { validateMavenConsumerReceipt } from './public-consumer-receipt.service.ts';
import { parseMavenPomCoordinates } from '../../../libs/native/maven-coordinates.helper.ts';

const repository = 'CartagoGit/yampdf';
const workflow = '.github/workflows/publish-maven.yml';
const sha = /^[a-f0-9]{64}$/u;
const commitSha = /^[a-f0-9]{40}$/u;
const deploymentId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
const maxResponse = 64 * 1024;
export interface MavenDiagnosticRequest { run: number; attempt: number; head: string; tag: string; promotion: number; deployment: string }
interface DiagnosticDependencies {
	read: typeof readRegistryGithub;
	artifact: typeof readRegistryWorkflowArtifact;
	git: (args: string[]) => string;
}
const defaults: DiagnosticDependencies = { read: readRegistryGithub, artifact: readRegistryWorkflowArtifact, git: args => git(args, ROOT).trim() };
function requireDiagnostic(value: unknown): asserts value { if (!value) throw new Error('Maven diagnostic evidence differs from the exact failed deployment'); }
function object(value: unknown): Record<string, any> { requireDiagnostic(value && typeof value === 'object' && !Array.isArray(value)); return value as Record<string, any>; }
function parse(bytes: Buffer) { requireDiagnostic(bytes.length <= maxResponse); return object(JSON.parse(bytes.toString('utf8'))); }
function positive(value: unknown): value is number { return Number.isSafeInteger(value) && Number(value) > 0; }

export function admitMavenDiagnostic(request: MavenDiagnosticRequest, deps = defaults) {
	const { run, attempt, head, tag, promotion, deployment } = request;
	requireDiagnostic(positive(run) && positive(attempt) && positive(promotion) && commitSha.test(head)
		&& /^java\/v[0-9]+\.[0-9]+\.[0-9]+(?:-[a-zA-Z0-9.-]+)?$/u.test(tag) && deploymentId.test(deployment));
	const version = tag.slice('java/v'.length);
	const prior = parse(deps.read(`actions/runs/${run}/attempts/${attempt}`));
	requireDiagnostic(prior.id === run && prior.run_attempt === attempt && prior.path === workflow && prior.event === 'workflow_dispatch'
		&& prior.status === 'completed' && prior.conclusion === 'failure' && prior.head_branch === 'main'
		&& prior.repository?.full_name === repository && prior.head_repository?.full_name === repository && prior.head_sha === head
		&& prior.display_title === `Maven Central ${tag} (publish)`);
	const jobs = parse(deps.read(`actions/runs/${run}/attempts/${attempt}/jobs?per_page=100`));
	requireDiagnostic(Array.isArray(jobs.jobs) && jobs.total_count === jobs.jobs.length && jobs.total_count <= 100);
	const candidates = jobs.jobs.filter((job: any) => job.name === 'candidate / stage-candidate');
	requireDiagnostic(candidates.length === 1 && candidates[0].conclusion === 'success');
	const qualifier = jobs.jobs.filter((job: any) => job.name === 'qualify');
	const qualificationSteps = ['Prove installed private candidate with isolated managed runtime', 'Admit exact candidate and same-run proof'];
	const candidateSteps: unknown[] = Array.isArray(candidates[0].steps) ? candidates[0].steps : [];
	const stepEvidence = qualificationSteps.map(name => candidateSteps.map(object).filter(step => step.name === name));
	if (qualifier.length) {
		requireDiagnostic(qualifier.length === 1 && qualifier[0].conclusion === 'success'
			&& stepEvidence.every(matches => matches.length === 0));
	} else {
		requireDiagnostic(stepEvidence.every(matches => matches.length === 1 && matches[0]?.conclusion === 'success'));
	}
	const publish = jobs.jobs.filter((job: any) => job.name === 'publish');
	requireDiagnostic(publish.length === 1 && publish[0].conclusion === 'failure' && Array.isArray(publish[0].steps)
		&& publish[0].steps.filter((step: any) => step.name === 'Publish Maven artifacts' && step.conclusion === 'failure').length === 1);
	const source = deps.git(['rev-parse', `refs/tags/${tag}^{commit}`]);
	requireDiagnostic(commitSha.test(source) && deps.git(['cat-file', '-t', `refs/tags/${tag}`]) === 'tag');
	deps.git(['merge-base', '--is-ancestor', source, head]);
	deps.git(['merge-base', '--is-ancestor', head, 'HEAD']);
	const originalPromotion = parse(deps.read(`pulls/${promotion}`));
	requireDiagnostic(originalPromotion.number === promotion && originalPromotion.merged === true && originalPromotion.base?.ref === 'main'
		&& originalPromotion.head?.ref === 'develop' && originalPromotion.merge_commit_sha === source && commitSha.test(originalPromotion.head.sha));
	requireDiagnostic(deps.git(['rev-parse', `${originalPromotion.head.sha}^{tree}`]) === deps.git(['rev-parse', `${source}^{tree}`]));
	const catalog = object(JSON.parse(deps.git(['show', `${head}:releases/distribution.json`]))).publishers?.java;
	requireDiagnostic(catalog?.registryWriteAuthorized === true && catalog.signingKeyVerified === true && catalog.environment === 'publish-maven' && catalog.workflow === 'publish-maven.yml');
	requireDiagnostic(catalog.packageManifest === 'product/yampdf/bindings/java/pom.xml');
	const packageIdentity = parseMavenPomCoordinates(deps.git(['show', `${source}:${catalog.packageManifest}`]));
	requireDiagnostic(object(JSON.parse(deps.git(['show', `${source}:releases/state.json`]))).versions?.java === version);
	const { packageName } = packageIdentity;
	const fingerprint = validateMavenAuthority(packageName, catalog.verifiedNamespace, catalog.signingFingerprint);
	const journalBytes = deps.artifact(run, attempt, 'maven-deployment', 'maven-deployment.json', head);
	const journal = parse(journalBytes);
	requireDiagnostic((journal.state === 'failed' || journal.state === 'submitted') && journal.deploymentId === deployment && sha.test(journal.identity) && sha.test(journal.bundleSha256));
	const receipt = parse(deps.artifact(run, attempt, 'registry-candidate', 'receipt.json', head, true));
	const provenance = parse(deps.artifact(run, attempt, 'registry-candidate', 'provenance.json', head, true));
	requireDiagnostic(receipt.schemaVersion === 1 && receipt.component === 'java' && receipt.commit === source && receipt.version === version && Array.isArray(receipt.artifacts)
		&& provenance.schemaVersion === 1 && provenance.component === 'java' && provenance.commit === source && provenance.version === version
		&& provenance.tag === tag && provenance.pullRequest === promotion && provenance.certifiedCandidate === originalPromotion.head.sha);
	const layout = mavenBundleLayout(version, packageName);
	const archives = layout.files.map(name => {
		const matches = receipt.artifacts.filter((item: any) => item?.file === name);
		requireDiagnostic(matches.length === 1 && positive(matches[0].bytes) && matches[0].bytes <= 64 * 1024 * 1024 && sha.test(matches[0].sha256));
		return { kind: 'archive', name, bytes: matches[0].bytes, sha256: matches[0].sha256 };
	});
	const candidate: MavenCandidate = { package: packageName, version, commit: source, coordinate: layout.coordinate, archives };
	requireDiagnostic(mavenPublicationIdentity(candidate, fingerprint) === journal.identity);
	const proof = parse(deps.artifact(run, attempt, 'maven-candidate-proof', 'maven-candidate-proof.json', head));
	const manifestBytes = Buffer.from(deps.git(['show', `${source}:product/yampdf/bindings/java/src/main/resources/io/yampdf/worker-assets.json`]) + '\n');
	const manifest = object(JSON.parse(manifestBytes.toString()));
	requireDiagnostic(commitSha.test(manifest.revision) && Array.isArray(manifest.assets));
	const worker = manifest.assets.find((asset: any) => asset.target === 'linux-x64-glibc');
	requireDiagnostic(worker && sha.test(worker.sha256));
	const engine = object(JSON.parse(deps.git(['show', `${manifest.revision}:product/yampdf/core/toolchain/chrome-headless-shell.json`])));
	validateMavenConsumerReceipt(proof, { origin: 'candidate', package: packageName, version, commit: source, promotion,
		certifiedCandidate: provenance.certifiedCandidate, jarSha256: archives.find(item => item.name === `yampdf-java-${version}.jar`)!.sha256,
		pomSha256: archives.find(item => item.name.endsWith('.pom'))!.sha256, workerManifestSha256: registryEvidenceSha256(manifestBytes),
		workerSha256: worker.sha256, engineVersion: engine.version, engineArchiveSha256: engine.targets['linux-x64-glibc'].sha256 });
	requireDiagnostic(proof.workflowCommit === head && proof.run === run && proof.attempt === attempt);
	return { ...request, package: packageName, version, commit: source, journalState: journal.state, journalIdentity: journal.identity, journalSha256: registryEvidenceSha256(journalBytes), bundleSha256: journal.bundleSha256 };
}

/** Never persist individual credentials, authorization headers, private key material or arbitrary response members. */
function redactValidationMessage(message: string, credentialValues: string[]): string {
	if (message.length > 1000 || /[\u0000-\u001f\u007f-\u009f]/u.test(message)) return '[redacted validation message]';
	let safe = message;
	for (const secret of credentialValues) if (secret) safe = safe.split(secret).join('[redacted]');
	if (/authorization|bearer\s+|usertoken\s+|password|credential|private key|begin pgp|api[_ -]?token|(?:access[_ -]?)?token\s*[=:]|https?:\/\/[^\s]+@/iu.test(safe)) return '[redacted validation message]';
	return /^[\p{L}\p{N}\p{P}\p{Zs}+=$<>|]+$/u.test(safe) ? safe : '[redacted validation message]';
}

export async function inspectMavenDeployment(admitted: ReturnType<typeof admitMavenDiagnostic>, username: string, password: string, request: (url: string, options: RequestInit) => Promise<Response> = fetch) {
	requireDiagnostic(deploymentId.test(admitted.deployment));
	const auth = mavenBearer(username, password);
	let response: Response;
	try { response = await request(`https://central.sonatype.com/api/v1/publisher/status?id=${admitted.deployment}`, { method: 'POST', headers: { Authorization: auth }, redirect: 'error', signal: AbortSignal.timeout(30_000) }); }
	catch { throw new Error('Maven diagnostic status request failed'); }
	requireDiagnostic(response.ok && response.body);
	const reader = response.body.getReader(), chunks: Uint8Array[] = [];
	let total = 0;
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			total += value.byteLength;
			requireDiagnostic(total <= maxResponse);
			chunks.push(value);
		}
	} finally { await reader.cancel().catch(() => undefined); }
	const status = parse(Buffer.concat(chunks));
	const state = mavenDeploymentState(status, admitted.deployment, admitted);
	requireDiagnostic(admitted.journalState !== 'failed' || state === 'FAILED');
	const observation = { schemaVersion: 1, ...admitted, state, registryWrites: 0 };
	if (state !== 'FAILED') return { ...observation, kind: 'maven-deployment-diagnostic', validation: [] };
	const errors = object(status.errors);
	const entries = Object.entries(errors);
	requireDiagnostic(entries.length > 0 && entries.length <= 32);
	const secretValues = [username, password, `${username}:${password}`, auth, auth.slice('Bearer '.length)]
		.flatMap(secret => [secret, encodeURIComponent(secret), Buffer.from(secret).toString('base64'), JSON.stringify(secret).slice(1, -1)])
		.sort((a, b) => b.length - a.length);
	const validation = entries.map(([coordinate, messages]) => {
		requireDiagnostic(Array.isArray(messages) && messages.length > 0 && messages.length <= 32 && messages.every(message => typeof message === 'string'));
		const knownCoordinate = coordinate.includes(admitted.package) || coordinate.includes(`pkg:maven/${admitted.package.replace(':', '/')}@${admitted.version}`);
		return { coordinate: knownCoordinate ? redactValidationMessage(coordinate, secretValues) : 'deployment', messages: messages.map(message => redactValidationMessage(message, secretValues)) };
	});
	return { ...observation, kind: 'maven-failed-deployment-diagnostic', validation };
}

async function main() {
	const { values } = parseArgs({ options: { run: { type: 'string' }, attempt: { type: 'string' }, head: { type: 'string' }, tag: { type: 'string' }, promotion: { type: 'string' }, deployment: { type: 'string' }, status: { type: 'boolean', default: false } }, strict: true });
	requireDiagnostic([values.run, values.attempt, values.promotion].every(value => /^[1-9]\d*$/u.test(value ?? '')) && values.head && values.tag && values.deployment);
	requireDiagnostic(process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REPOSITORY === repository && process.env.GITHUB_REF === 'refs/heads/main'
		&& process.env.GITHUB_WORKFLOW_REF === `${repository}/${workflow}@refs/heads/main`);
	const workflowCommit = process.env.GITHUB_SHA ?? '';
	const authority = verifyRegistryWorkflowSource(workflowCommit, 'java', 'publish-maven.yml', 'publish-maven');
	requireDiagnostic(authority.authorized);
	const admitted = admitMavenDiagnostic({ run: Number(values.run), attempt: Number(values.attempt), head: values.head, tag: values.tag, promotion: Number(values.promotion), deployment: values.deployment });
	const result = values.status ? await inspectMavenDeployment(admitted, process.env.MAVEN_CENTRAL_USERNAME ?? '', process.env.MAVEN_CENTRAL_PASSWORD ?? '') : { ...admitted, registryWrites: 0 };
	console.log(JSON.stringify({ ...result, workflowCommit }, null, 2));
}
if (import.meta.main) {
	try { await main(); }
	catch { console.error('Maven diagnostic refused or no safe validation status was available.'); process.exitCode = 1; }
}
