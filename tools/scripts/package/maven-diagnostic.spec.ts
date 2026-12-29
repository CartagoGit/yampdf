import { expect, test } from 'bun:test';
import { admitMavenDiagnostic, inspectMavenDeployment, type MavenDiagnosticRequest } from './maven-diagnostic.script.ts';
import { mavenPublicationIdentity } from './maven-publication.service.ts';
import { mavenBundleLayout } from './registry-candidate.script.ts';
import { registryEvidenceSha256 } from '../release/engine/registry-workflow-artifact.service.ts';

const request: MavenDiagnosticRequest = { run: 78, attempt: 2, head: 'a'.repeat(40), tag: 'java/v0.3.3', promotion: 80, deployment: 'a5237118-c07b-46fd-942e-d88c7b1587c0' };
const repository = 'CartagoGit/yampdf';
const version = '0.3.3', commit = 'b'.repeat(40), certifiedCandidate = 'c'.repeat(40), fingerprint = 'D'.repeat(40);
const digest = 'e'.repeat(64);
const manifest = JSON.stringify({ revision: commit, assets: [{ target: 'linux-x64-glibc', sha256: digest }] });
const oracle = { sha256: digest, bytes: 15, pages: 1, size: 'A5', mergedPages: 2, noRuntimeProcessRemained: true };
function fixture(group = 'io.yampdf') {
	const packageName = `${group}:yampdf-java`;
	const layout = mavenBundleLayout(version, packageName);
	const archive = layout.files.map(name => ({ kind: 'archive', name, bytes: 42, sha256: digest }));
	const candidate = { package: packageName, version, commit, coordinate: layout.coordinate, archives: archive };
	const pom = `<project><groupId>${group}</groupId><artifactId>yampdf-java</artifactId><version>0.1.0-SNAPSHOT</version></project>`;
	const publisher = { registryWriteAuthorized: true, signingKeyVerified: true, environment: 'publish-maven', workflow: 'publish-maven.yml',
		packageManifest: 'product/yampdf/bindings/java/pom.xml', verifiedNamespace: group, signingFingerprint: fingerprint };
	const run = { id: request.run, run_attempt: request.attempt, path: '.github/workflows/publish-maven.yml', event: 'workflow_dispatch', status: 'completed', conclusion: 'failure', head_branch: 'main', repository: { full_name: repository }, head_repository: { full_name: repository }, head_sha: request.head, display_title: `Maven Central ${request.tag} (publish)` };
	const jobs = { total_count: 3, jobs: [{ name: 'candidate / stage-candidate', conclusion: 'success' }, { name: 'qualify', conclusion: 'success' }, { name: 'publish', conclusion: 'failure', steps: [{ name: 'Publish Maven artifacts', conclusion: 'failure' }] }] };
	const promotion = { number: request.promotion, merged: true, base: { ref: 'main' }, head: { ref: 'develop', sha: certifiedCandidate }, merge_commit_sha: commit };
	const journal = { state: 'failed', identity: mavenPublicationIdentity(candidate, fingerprint), deploymentId: request.deployment, bundleSha256: digest };
	const receipt = { schemaVersion: 1, component: 'java', commit, version, artifacts: archive.map(item => ({ file: item.name, bytes: item.bytes, sha256: item.sha256 })) };
	const provenance = { schemaVersion: 1, component: 'java', commit, version, tag: request.tag, pullRequest: request.promotion, certifiedCandidate };
	const proof = { schemaVersion: 1, protocol: 'maven-candidate-installed-default-render-v1', kind: 'java', origin: 'candidate', result: 'passed', platform: 'linux-x64-glibc', archiveSource: 'proof-candidate', importInert: true, scratchRemoved: true, runtime: '21', network: { cold: 'bridge', warm: 'none' }, package: packageName, version, commit, promotion: request.promotion, certifiedCandidate, jarSha256: digest, pomSha256: digest, workerManifestSha256: registryEvidenceSha256(manifest + '\n'), workerSha256: digest, engineVersion: '1', engineArchiveSha256: digest, engineSha256: digest, cold: { ...oracle, pdfOnlyBeforeBrowser: true }, warm: oracle, workflowCommit: request.head, run: request.run, attempt: request.attempt };
	const encode = (value: unknown) => Buffer.from(JSON.stringify(value));
	const deps = {
		read: (path: string) => encode(path.endsWith('/jobs?per_page=100') ? jobs : path.startsWith('pulls/') ? promotion : run),
		artifact: (_run: number, _attempt: number, _prefix: string, file: string) => encode(({ 'maven-deployment.json': journal, 'receipt.json': receipt, 'provenance.json': provenance, 'maven-candidate-proof.json': proof })[file]),
		git: (args: string[]) => args[0] === 'cat-file' ? 'tag' : args[0] === 'rev-parse' ? args[1]!.endsWith('^{tree}') ? 'f'.repeat(40) : commit : args[0] === 'merge-base' ? ''
			: args[1]!.endsWith('distribution.json') ? JSON.stringify({ publishers: { java: publisher } })
			: args[1]!.endsWith('pom.xml') ? pom
			: args[1]!.endsWith('state.json') ? JSON.stringify({ versions: { java: version } })
			: args[1]!.endsWith('worker-assets.json') ? manifest : JSON.stringify({ version: '1', targets: { 'linux-x64-glibc': { sha256: digest } } }),
	};
	return { deps, run, jobs, promotion, journal, receipt, provenance, proof, publisher, packageName };
}

test.each(['io.yampdf', 'io.github.cartagogit'])('admits exact failed deployment for %s with original authenticated journal and archives', (group) => {
	const { deps, journal, packageName } = fixture(group);
	const admitted = admitMavenDiagnostic(request, deps);
	expect(admitted).toMatchObject({ ...request, package: packageName, commit, journalIdentity: journal.identity, bundleSha256: digest });
});

test.each([
	{ result: 'success', duplicate: false, legacy: false, admitted: true },
	{ result: 'skipped', duplicate: false, legacy: false, admitted: false },
	{ result: 'success', duplicate: true, legacy: false, admitted: false },
	{ result: 'success', duplicate: false, legacy: true, admitted: false },
])('checks read-only candidate qualification evidence $result $duplicate $legacy', ({ result, duplicate, legacy, admitted }) => {
	const f = fixture();
	if (!legacy) f.jobs.jobs.splice(1, 1);
	f.jobs.total_count = f.jobs.jobs.length;
	const proof = { name: 'Prove installed private candidate with isolated managed runtime', conclusion: 'success' };
	const admission = { name: 'Admit exact candidate and same-run proof', conclusion: result };
	f.jobs.jobs[0]!.steps = duplicate ? [proof, proof, admission] : [proof, admission];
	const diagnose = () => admitMavenDiagnostic(request, f.deps);
	if (admitted) expect(diagnose()).toMatchObject({ ...request, commit });
	else expect(diagnose).toThrow();
});
for (const [label, mutate] of [
	['head', (f: ReturnType<typeof fixture>) => { f.run.head_sha = commit; }],
	['attempt', (f: ReturnType<typeof fixture>) => { f.run.run_attempt++; }],
	['title', (f: ReturnType<typeof fixture>) => { f.run.display_title = 'Maven Central java/v0.3.4 (publish)'; }],
	['deployment', (f: ReturnType<typeof fixture>) => { f.journal.deploymentId = 'a5237118-c07b-46fd-942e-d88c7b1587c1'; }],
	['original namespace authority', (f: ReturnType<typeof fixture>) => { f.publisher.verifiedNamespace = 'io.github.cartagogit'; }],
	['unaccepted upload', (f: ReturnType<typeof fixture>) => { f.journal.state = 'uploading'; }],
	['journal identity', (f: ReturnType<typeof fixture>) => { f.journal.identity = '0'.repeat(64); }],
	['promotion', (f: ReturnType<typeof fixture>) => { f.provenance.pullRequest++; }],
	['archive bytes', (f: ReturnType<typeof fixture>) => { f.receipt.artifacts[0]!.bytes++; }],
	['private proof', (f: ReturnType<typeof fixture>) => { f.proof.attempt++; }],
	['publication result', (f: ReturnType<typeof fixture>) => { f.jobs.jobs[2]!.conclusion = 'success'; }],
] as const) test(`rejects mismatched ${label}`, () => {
	const f = fixture(); mutate(f);
	expect(() => admitMavenDiagnostic(request, f.deps)).toThrow();
});

test.each(['PENDING', 'VALIDATING', 'VALIDATED', 'PUBLISHING', 'PUBLISHED', 'FAILED'] as const)(
	'can diagnose a submitted journal observed as %s without writing to Central', async state => {
		const f = fixture('io.github.cartagogit');
		f.journal.state = 'submitted';
		const admitted = admitMavenDiagnostic(request, f.deps);
		const observed = await inspectMavenDeployment(admitted, 'user', 'pass', async (url, options) => {
			expect(url).toBe(`https://central.sonatype.com/api/v1/publisher/status?id=${request.deployment}`);
			expect(options.method).toBe('POST');
			expect(options.body).toBeUndefined();
			return Response.json({
				deploymentId: request.deployment, deploymentState: state,
				purls: [`pkg:maven/${admitted.package.replace(':', '/')}@${admitted.version}`],
				errors: { [admitted.package]: ['Invalid license'] },
			});
		});
		expect(observed).toMatchObject({
			state, journalState: 'submitted', registryWrites: 0,
			validation: state === 'FAILED' ? [{ coordinate: admitted.package, messages: ['Invalid license'] }] : [],
		});
	},
);

test('rejects unknown status and mismatched published coordinates for a submitted journal', async () => {
	const f = fixture();
	f.journal.state = 'submitted';
	const admitted = admitMavenDiagnostic(request, f.deps);
	for (const [deploymentState, purls] of [['UNKNOWN', []], ['PUBLISHED', ['pkg:maven/other/yampdf-java@0.3.3']]]) {
		await expect(inspectMavenDeployment(admitted, 'user', 'pass', async () => Response.json({
			deploymentId: request.deployment, deploymentState, purls,
		}))).rejects.toThrow();
	}
});

test('requests only authenticated status and emits bounded sanitized validation messages', async () => {
	const admitted = admitMavenDiagnostic(request, fixture().deps);
	const username = 'fixture-user', password = 'fixture-password';
	const encoded = Buffer.from(`${username}:${password}`).toString('base64');
	let calls = 0;
	const status = await inspectMavenDeployment(admitted, username, password, async (url, options) => {
		calls++;
		expect(url).toBe(`https://central.sonatype.com/api/v1/publisher/status?id=${request.deployment}`);
		expect(options?.method).toBe('POST');
		expect(options?.redirect).toBe('error');
		expect(options?.body).toBeUndefined();
		expect(new Headers(options?.headers).get('authorization')).toBe(`Bearer ${encoded}`);
		return Response.json({ deploymentId: request.deployment, deploymentState: 'FAILED', reflected: password, errors: { [admitted.package]: ['Missing GPG signature for yampdf-java-0.3.3.jar', `Validation error ${username} ${password} ${encoded} ${Buffer.from(password).toString('base64')}`, `Authorization: Bearer ${encoded}`, '-----BEGIN PGP PRIVATE KEY BLOCK-----'] } });
	});
	expect(calls).toBe(1);
	expect(status.registryWrites).toBe(0);
	expect(status.validation[0]?.messages[0]).toContain('Missing GPG signature');
	for (const value of [username, password, encoded, Buffer.from(password).toString('base64'), 'BEGIN PGP', 'Authorization:', 'reflected']) expect(JSON.stringify(status)).not.toContain(value);
});

for (const value of [null, { deploymentId: 'wrong', deploymentState: 'FAILED', errors: {} }, { deploymentId: request.deployment, deploymentState: 'PUBLISHED' }, { deploymentId: request.deployment, deploymentState: 'FAILED', errors: { invalid: 123 } }]) test('rejects malformed or mismatched status', async () => {
	const admitted = admitMavenDiagnostic(request, fixture().deps);
	await expect(inspectMavenDeployment(admitted, 'user', 'pass', async () => Response.json(value))).rejects.toThrow();
});
test('rejects a provider response larger than the fixed bound', async () => {
	const admitted = admitMavenDiagnostic(request, fixture().deps);
	await expect(inspectMavenDeployment(admitted, 'user', 'pass', async () => new Response('x'.repeat(65537)))).rejects.toThrow();
});
