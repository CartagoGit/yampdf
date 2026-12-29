/** Credential-free provider rehearsal. No registry authentication or upload implementation lives here. */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { planRegistryPublication } from './registry-publication-plan.script.ts';
import { verifyRegistryReceipt } from './registry-candidate.script.ts';
import { runPhpProofToolbox } from './php-default-render-proof.script.ts';
import { formatManifestVersion, parseVersion } from '../release/engine/version.helper.ts';
import { ROOT } from '../release/engine/git.helper.ts';
import distribution from '../../../releases/distribution.json';

const components = ['python', 'core', 'dotnet', 'java'] as const;
export type RehearsalComponent = typeof components[number];
export const REHEARSAL_USAGE = 'Use --component=python|core|dotnet|java [--candidate=DIR --tag=EXACT_COMPONENT_TAG --promotion=MERGED_PR --rehearse]; default is a read-only onboarding plan';
interface Candidate { directory: string; tag: string; promotion: number }
type Plan = Awaited<ReturnType<typeof planRegistryPublication>>;
export interface RehearsalDependencies {
	plan: typeof planRegistryPublication;
	toolbox: (scratch: string, command: readonly string[]) => Buffer;
	fixture: typeof createRepositoryFixture;
	remove: (path: string) => void;
}

/** No inherited environment or host credential/cache mounts enter the provider checker. */
export function runRegistryRehearsalToolbox(scratch: string, command: readonly string[]): Buffer {
	return runPhpProofToolbox(scratch, [...command], false);
}

const defaults: RehearsalDependencies = {
	plan: planRegistryPublication, toolbox: runRegistryRehearsalToolbox, fixture: createRepositoryFixture,
	remove: path => rmSync(path, { recursive: true, force: true }),
};

// Necessity: inspect the actual provider archive formats with Python's stdlib in the existing toolbox.
// This process has no network and no credential provider; it never invokes a registry upload command.
export const providerInspector = String.raw`
import email.parser, json, pathlib, sys, tarfile, xml.etree.ElementTree as ET, zipfile
component, name, version, *filenames = sys.argv[1:]
root = pathlib.Path('/proof/candidate')
paths = [root / filename for filename in filenames]
assert paths and all(path.is_file() for path in paths)
if component == 'python':
    wheel = next(path for path in paths if path.name.endswith('.whl'))
    source = next(path for path in paths if path.name.endswith('.tar.gz'))
    with zipfile.ZipFile(wheel) as archive:
        members = [member for member in archive.namelist() if member.endswith('.dist-info/METADATA')]
        assert len(members) == 1
        wheel_metadata = email.parser.BytesParser().parsebytes(archive.read(members[0]))
    with tarfile.open(source, 'r:gz') as archive:
        members = [member for member in archive.getmembers() if member.name.endswith('/PKG-INFO') and member.name.count('/') == 1]
        assert len(members) == 1
        source_metadata = email.parser.BytesParser().parsebytes(archive.extractfile(members[0]).read())
    assert all(metadata['Name'].lower().replace('_','-') == name.lower().replace('_','-') and metadata['Version'] == version for metadata in [wheel_metadata, source_metadata])
elif component == 'core':
    import tomllib
    assert len(paths) == 1 and paths[0].name.endswith('.crate')
    with tarfile.open(paths[0], 'r:gz') as archive:
        members = [member for member in archive.getmembers() if member.name.endswith('/Cargo.toml') and member.name.count('/') == 1]
        assert len(members) == 1
        metadata = tomllib.loads(archive.extractfile(members[0]).read().decode())['package']
        assert metadata['name'] == name and metadata['version'] == version
elif component == 'dotnet':
    assert len(paths) == 1 and paths[0].name.endswith('.nupkg')
    with zipfile.ZipFile(paths[0]) as archive:
        members = [member for member in archive.namelist() if member.endswith('.nuspec')]
        assert len(members) == 1
        metadata = ET.fromstring(archive.read(members[0]))
        values = {element.tag.rsplit('}',1)[-1]: element.text for element in metadata.iter()}
        assert values['id'] == name and values['version'] == version
elif component == 'java':
    group, artifact = name.split(':')
    pom = next(path for path in paths if path.name == artifact + '-' + version + '.pom')
    metadata = ET.fromstring(pom.read_bytes())
    values = {element.tag.rsplit('}',1)[-1]: element.text for element in list(metadata)}
    assert values['groupId'] == group and values['artifactId'] == artifact and values['version'] == version
    for path in paths:
        if path.name.endswith('.jar'):
            with zipfile.ZipFile(path) as archive: assert archive.testzip() is None
    bundle = next(path for path in paths if path.name.endswith('-central-rehearsal.zip'))
    with zipfile.ZipFile(bundle) as archive:
        assert archive.testzip() is None
        assert all(any(member.endswith('/' + path.name + '.asc') for member in archive.namelist()) for path in paths if path.suffix in ['.jar', '.pom'])
else: raise RuntimeError('Unsupported provider')
print(json.dumps({'component':component,'package':name,'version':version,'format':'verified','network':'none','registryWrites':0}))
`;

export const rehearsalWorkflowComponents = {
	'publish-pypi.yml': 'python', 'publish-crates.yml': 'core',
	'publish-nuget.yml': 'dotnet', 'publish-maven.yml': 'java',
} as const;
export const rehearsalWorkflowNames = [...Object.keys(rehearsalWorkflowComponents), 'registry-publication-common.yml', 'registry-candidate.yml'];

interface WorkflowStep {
	name?: string;
	id?: string;
	env?: Record<string, unknown>;
	uses?: string;
	run?: string;
	with?: Record<string, unknown>;
	if?: string;
	'continue-on-error'?: boolean;
}
interface WorkflowJob {
	outputs?: Record<string, string>;
	env?: Record<string, unknown>;
	if?: string;
	uses?: string;
	needs?: string[];
	with?: Record<string, unknown>;
	permissions?: Record<string, string>;
	secrets?: unknown;
	environment?: unknown;
	steps?: WorkflowStep[];
}
interface WorkflowTrigger {
	inputs?: Record<string, { required?: boolean; type?: string; default?: unknown }>;
	outputs?: Record<string, { value?: string }>;
}
interface RehearsalWorkflow {
	env?: Record<string, unknown>;
	on?: Record<string, WorkflowTrigger>;
	permissions?: Record<string, string>;
	jobs?: Record<string, WorkflowJob>;
}

function auditMavenCandidateQualification(workflow: RehearsalWorkflow): void {
	const call = workflow.on?.workflow_call;
	const job = workflow.jobs?.['stage-candidate'];
	const steps = job?.steps ?? [];
	const guard = steps[0];
	const enable = 'inputs.qualify_maven == true';
	const proofEnabled = `${enable} || inputs.rehearse_maven == true`;
	const caller = "${{ github.repository == 'CartagoGit/yampdf' && github.ref == 'refs/heads/main' && github.event_name == 'workflow_dispatch' && github.workflow_ref == 'CartagoGit/yampdf/.github/workflows/publish-maven.yml@refs/heads/main' && github.event.inputs.mode == 'publish' && inputs.release_orchestrated == true && inputs.component == 'java' }}";
	const rehearsalCaller = "${{ github.repository == 'CartagoGit/yampdf' && github.event_name == 'workflow_dispatch' && github.ref == format('refs/heads/{0}', github.event.repository.default_branch) && github.workflow_ref == format('CartagoGit/yampdf/.github/workflows/registry-candidate.yml@{0}', github.ref) && inputs.release_orchestrated != true && inputs.component == 'java' }}";
	const rehearsal = workflow.on?.workflow_dispatch?.inputs?.rehearse_maven;
	const [historicalBuild, proof, admission, upload] = steps.slice(-4);
	if (call?.inputs?.qualify_maven?.type !== 'boolean' || call.inputs.qualify_maven.default !== false
		|| workflow.on?.workflow_dispatch?.inputs?.qualify_maven
		|| call.inputs.rehearse_maven || rehearsal?.type !== 'boolean' || rehearsal.default !== false
		|| call.outputs?.maven_authorized?.value !== '${{ jobs.stage-candidate.outputs.maven_authorized }}'
		|| !job || job.environment || job.secrets || Object.values(job.permissions ?? {}).some(grant => grant !== 'read')
		|| job.outputs?.maven_authorized !== '${{ steps.maven-admission.outputs.authorized }}'
		|| JSON.stringify(workflow).includes('secrets.')
		|| guard?.env?.QUALIFY_MAVEN !== '${{ inputs.qualify_maven == true }}' || guard.env.MAVEN_CALLER !== caller
		|| !guard.run?.includes('[[ "$QUALIFY_MAVEN" == true && "$MAVEN_CALLER" != true ]]')
		|| guard.env.REHEARSE_MAVEN !== '${{ inputs.rehearse_maven == true }}' || guard.env.MAVEN_REHEARSAL_CALLER !== rehearsalCaller
		|| !guard.run.includes('[[ "$REHEARSE_MAVEN" == true && "$MAVEN_REHEARSAL_CALLER" != true ]]')
		|| historicalBuild?.if !== `${enable} && (inputs.expected_main == '' || steps.provenance.outputs.commit != github.sha)`
		|| historicalBuild.run !== 'bun run toolbox build'
		|| proof?.name !== 'Prove installed private candidate with isolated managed runtime' || proof.if !== proofEnabled
		|| !proof.run?.includes('sha256sum --strict --check SHA256SUMS')
		|| !proof.run.includes('maven-public-consumer-proof.script.ts') || !proof.run.includes('--origin=candidate --allow-downloads')
		|| admission?.id !== 'maven-admission' || admission.name !== 'Admit exact candidate and same-run proof' || admission.if !== enable
		|| !admission.run?.includes('maven-publication.script.ts') || !admission.run.includes('--proof=$RUNNER_TEMP/maven-candidate-proof.json')
		|| admission.run.includes('--publish') || !admission.run.includes('(.authorized | tostring)')
		|| upload?.if !== proofEnabled || upload.uses !== 'actions/upload-artifact@v7'
		|| upload.with?.name !== "${{ format('{0}-{1}-{2}', inputs.qualify_maven == true && 'maven-candidate-proof' || 'maven-candidate-rehearsal', github.run_id, github.run_attempt) }}"
		|| upload.with.path !== '${{ runner.temp }}/maven-candidate-proof.json' || upload.with['if-no-files-found'] !== 'error'
		|| steps.slice(-4).some(step => step['continue-on-error'] || step.with?.['run-id'] || step.with?.['github-token'])) {
		throw new Error('Maven qualification must prove and admit the exact same-run candidate without registry authority');
	}
}

/** Shared by CI and mutation tests: only approved publish jobs may acquire registry authority. */
export function auditRegistryRehearsalWorkflows(sources: Record<string, string>): string[] {
	const failures: string[] = [];
	for (const name of rehearsalWorkflowNames) {
		try {
			const source = sources[name];
			if (!source) throw new Error('missing workflow');
			const workflow = Bun.YAML.parse(source) as RehearsalWorkflow;
			const common = name === 'registry-publication-common.yml';
			const candidateWorkflow = name === 'registry-candidate.yml';
			const triggers = candidateWorkflow ? 'workflow_call,workflow_dispatch' : common ? 'workflow_call' : 'workflow_dispatch';
			if (Object.keys(workflow.on ?? {}).join(',') !== triggers) throw new Error('unexpected trigger');
			const permissions = workflow.permissions;
			if (!permissions || Object.values(permissions).some(grant => grant !== 'read')) throw new Error('write permission');
			const expectedMain = '${{ inputs.expected_main }}';
			if (candidateWorkflow) {
				const input = workflow.on?.workflow_call?.inputs?.expected_main;
				const steps = workflow.jobs?.['stage-candidate']?.steps;
				const guard = steps?.[0];
				const provenance = steps?.find(step => step.id === 'provenance');
				if (input?.required !== false || input.type !== 'string'
					|| guard?.id !== 'release-event' || guard.env?.EXPECTED_MAIN !== expectedMain
					|| guard.if || guard['continue-on-error']
					|| !guard.run?.includes('[[ -n "$EXPECTED_MAIN" && "$EXPECTED_MAIN" != "$GITHUB_SHA" ]]')
					|| !guard.run.includes('exit 1')) throw new Error('missing early release event revision guard');
				if (provenance?.env?.EXPECTED_MAIN !== expectedMain || provenance.if || provenance['continue-on-error']
					|| !provenance.run?.includes('[[ -n "$EXPECTED_MAIN" && "$EXPECTED_MAIN" != "$commit" ]]')
					|| !provenance.run.includes('exit 1')
					|| !provenance.run.includes('echo "commit=$commit" >> "$GITHUB_OUTPUT"')) throw new Error('missing certified component revision guard');
				auditMavenCandidateQualification(workflow);
				continue;
			}
			if (!common) {
				const input = workflow.on?.workflow_dispatch?.inputs?.expected_main;
				if (input?.required !== false || input.type !== 'string'
					|| workflow.jobs?.candidate?.with?.expected_main !== expectedMain) throw new Error('missing optional release event revision handoff');
			}
			if (name === 'publish-crates.yml') {
				const jobs = workflow.jobs;
				if (!jobs || Object.keys(jobs).sort().join(',') !== 'candidate,public-consumer,publish') throw new Error('unexpected crates jobs');
				for (const job of Object.values(jobs)) {
					if (!job.if?.includes("github.repository == 'CartagoGit/yampdf'") || !job.if?.includes("github.ref == 'refs/heads/main'")) throw new Error('missing crates main repository guard');
					if (job !== jobs.publish && (job.environment || job.secrets || Object.values(job.permissions ?? {}).some(grant => grant !== 'read'))) throw new Error('crates registry authority outside publish job');
				}
				if (distribution.publishers.core.registryWriteAuthorized !== true || jobs.publish!.environment !== 'publish-crates' || jobs.publish!.permissions?.['id-token'] !== 'write') throw new Error('crates publisher authorization differs');
				if (jobs.candidate!.uses !== './.github/workflows/registry-candidate.yml' || jobs.candidate!.with?.component !== 'core' || jobs.candidate!.with?.tag !== '${{ inputs.tag }}' || jobs.candidate!.with?.promotion !== '${{ inputs.promotion }}' || jobs.candidate!.with?.release_orchestrated !== true) throw new Error('crates candidate identity wiring');
				if (jobs.publish!.needs?.join(',') !== 'candidate' || jobs['public-consumer']!.needs?.join(',') !== 'candidate,publish') throw new Error('crates candidate dependencies differ');
				for (const job of [jobs.publish!, jobs['public-consumer']!]) {
					const steps = job.steps ?? [];
					const download = steps.find(step => step.uses === 'actions/download-artifact@v8');
					if (download?.with?.name !== '${{ needs.candidate.outputs.artifact_name }}' || download?.with?.['run-id'] || download?.with?.['github-token']) throw new Error('crates candidate must be same-run artifact');
					if (steps.some(step => step['continue-on-error'])) throw new Error('optional crates admission');
				}
				const steps = jobs.publish!.steps ?? [];
				const admission = steps.findIndex(step => step.run?.includes('sha256sum --strict --check SHA256SUMS') && step.run.includes('crates-publication.script.ts') && !step.run.includes('--publish'));
				const bootstrap = steps.findIndex(step => step.run?.includes('--mode=bootstrap --publish'));
				const exchange = steps.findIndex(step => step.uses === 'rust-lang/crates-io-auth-action@3268eb413133e2960fa4ae0e963ca76380c54cd9');
				const oidc = steps.findIndex(step => step.run?.includes('--mode=oidc --publish'));
				if (admission < 0 || bootstrap <= admission || exchange <= admission || oidc <= exchange || steps[bootstrap]?.if !== "inputs.mode == 'bootstrap'" || steps[exchange]?.if !== "inputs.mode == 'oidc'" || steps[oidc]?.if !== "inputs.mode == 'oidc'") throw new Error('crates authentication ordering differs');
				if (steps[exchange]?.id !== 'crates-auth'
					|| steps[oidc]?.env?.CARGO_REGISTRY_TOKEN !== '${{ steps.crates-auth.outputs.token }}'
					|| steps[bootstrap]?.env?.CARGO_REGISTRY_TOKEN !== '${{ secrets.CARGO_REGISTRY_TOKEN }}') throw new Error('crates credential handoff differs');
				if (workflow.env?.CARGO_REGISTRY_TOKEN !== undefined
					|| Object.values(jobs).some(job => job.env?.CARGO_REGISTRY_TOKEN !== undefined)
					|| Object.values(jobs).some(job => (job.steps ?? []).some((step, index) => step.env?.CARGO_REGISTRY_TOKEN !== undefined
						&& (job !== jobs.publish || (index !== bootstrap && index !== oidc))))) throw new Error('crates credential outside publish step');
				const consumerSteps = jobs['public-consumer']!.steps ?? [];
				const checkout = consumerSteps.find(step => step.uses === 'actions/checkout@v7');
				const upload = consumerSteps.find(step => step.uses === 'actions/upload-artifact@v7');
				if (checkout?.with?.['fetch-depth'] !== 0 || checkout.with['persist-credentials'] !== false
					|| upload?.with?.name !== 'crates-public-consumer-${{ github.run_id }}-${{ github.run_attempt }}'
					|| upload.with.path !== '${{ runner.temp }}/crates-public-consumer.json'
					|| upload.with['if-no-files-found'] !== 'error') throw new Error('crates public checkout or proof artifact differs');
				const consumer = consumerSteps.find(step => step.run?.includes('crates-public-consumer-proof.script.ts'))?.run ?? '';
				for (const required of ['set -euo pipefail', 'sha256sum --strict --check SHA256SUMS',
					'--version=$version', '--commit=$commit', '--sha256=$expected', '--live',
					'promotion:$promotion', 'certifiedCandidate:$certified', 'workflowCommit:$workflowCommit',
					'run:$run', 'attempt:$attempt', 'crates-public-consumer.json']) {
					if (!consumer.includes(required)) throw new Error('missing public crate consumer evidence');
				}
				continue;
			}
			if (name === 'publish-nuget.yml' && workflow.jobs?.publish) {
				const jobs = workflow.jobs;
				if (Object.keys(jobs).sort().join(',') !== 'candidate,public-consumer,publish,qualify') throw new Error('unexpected NuGet jobs');
				for (const job of Object.values(jobs)) {
					if (!job.if?.includes("github.repository == 'CartagoGit/yampdf'") || !job.if?.includes("github.ref == 'refs/heads/main'") || job.secrets) throw new Error('missing NuGet main repository guard');
					if (job !== jobs.publish && (job.environment || Object.values(job.permissions ?? {}).some(grant => grant !== 'read'))) throw new Error('NuGet registry authority outside publish job');
				}
				const candidate = jobs.candidate!;
				if (candidate.uses !== './.github/workflows/registry-candidate.yml' || candidate.with?.component !== 'dotnet'
					|| candidate.with?.tag !== '${{ inputs.tag }}' || candidate.with?.promotion !== '${{ inputs.promotion }}' || candidate.with?.release_orchestrated !== true) throw new Error('NuGet candidate identity wiring');
				const publish = jobs.publish!;
				if (distribution.publishers.dotnet.registryWriteAuthorized !== true || publish.environment !== 'publish-nuget' || publish.permissions?.['id-token'] !== 'write'
					|| Object.entries(publish.permissions).some(([key, grant]) => key !== 'id-token' && grant !== 'read')
					|| !publish.if?.includes("inputs.mode == 'publish'") || !publish.if?.includes("needs.qualify.outputs.authorized == 'true'")
					|| publish.needs?.join(',') !== 'candidate,qualify' || jobs.qualify!.needs?.join(',') !== 'candidate' || jobs['public-consumer']!.needs?.join(',') !== 'candidate,qualify,publish') throw new Error('NuGet publish authorization differs');
				for (const job of [jobs.qualify!, publish, jobs['public-consumer']!]) {
					const steps = job.steps ?? [];
					if (steps.some(step => step['continue-on-error'] || step.with?.['run-id'] || step.with?.['github-token'])) throw new Error('optional or cross-run NuGet evidence');
					if (!steps.some(step => step.uses === 'actions/download-artifact@v8' && step.with?.name === '${{ needs.candidate.outputs.artifact_name }}')) throw new Error('NuGet candidate must be same-run artifact');
				}
				const steps = publish.steps ?? [];
				const preflight = steps.findIndex(step => step.id === 'preflight' && step.run?.includes('nuget-publication.script.ts') && step.run.includes('registryWriteAuthorized == true') && !step.run.includes('--apply'));
				const login = steps.findIndex(step => step.uses === 'NuGet/login@8d196754b4036150537f80ac539e15c2f1028841' && step.id === 'nuget-login');
				const apply = steps.findIndex(step => step.run?.includes('nuget-publication.script.ts') && step.run.includes('--apply'));
				if (preflight < 0 || login <= preflight || apply <= login || steps[login]?.if !== "steps.preflight.outputs.needs_write == 'true'"
					|| steps[login]?.with?.user !== '${{ vars.NUGET_USER }}' || steps[apply]?.env?.NUGET_API_KEY !== '${{ steps.nuget-login.outputs.NUGET_API_KEY }}') throw new Error('NuGet exact credential handoff differs');
				if (workflow.env?.NUGET_API_KEY !== undefined || Object.values(jobs).some(job => job.env?.NUGET_API_KEY !== undefined
					|| (job.steps ?? []).some((step, index) => step.env?.NUGET_API_KEY !== undefined && (job !== publish || index !== apply)))) throw new Error('NuGet credential outside exact publisher step');
				const qualification = jobs.qualify!.steps?.flatMap(step => step.run ? [step.run] : []).join('\n') ?? '';
				const consumer = jobs['public-consumer']!.steps?.flatMap(step => step.run ? [step.run] : []).join('\n') ?? '';
				for (const required of ['sha256sum --strict --check SHA256SUMS', 'checkout --detach', 'dotnet-default-proof.script.ts --live', '--candidate=$directory/YamPdf.$version.nupkg', 'nuget-publication.script.ts', 'registryAuthorized']) if (!qualification.includes(required)) throw new Error('missing exact NuGet private qualification');
				for (const required of ['checkout --detach', 'dotnet-default-proof.script.ts --live', '--public-proof', '--publication-proof', 'nuget-publication.script.ts']) if (!consumer.includes(required)) throw new Error('missing ordinary public NuGet evidence');
				const privateName = 'nuget-candidate-proof-${{ github.run_id }}-${{ github.run_attempt }}';
				const publicationName = 'nuget-publication-${{ github.run_id }}-${{ github.run_attempt }}';
				const submissionName = 'nuget-submission-${{ github.run_id }}-${{ github.run_attempt }}';
				if (!steps[apply]?.run?.includes('--submission-proof=$RUNNER_TEMP/nuget-submission.json')
					|| !steps.slice(apply + 1).some(step => step.uses === 'actions/upload-artifact@v7' && step.if === 'always()' && step.with?.name === submissionName
						&& step.with?.path === '${{ runner.temp }}/nuget-submission.json')) throw new Error('NuGet submission proof must survive indexing failure');
				const publicName = 'nuget-public-consumer-${{ github.run_id }}-${{ github.run_attempt }}';
				if (!jobs.qualify!.steps?.some(step => step.uses === 'actions/upload-artifact@v7' && step.with?.name === privateName)
					|| !steps.some(step => step.uses === 'actions/download-artifact@v8' && step.with?.name === privateName)
					|| !steps.some(step => step.uses === 'actions/upload-artifact@v7' && step.with?.name === publicationName)
					|| !jobs['public-consumer']!.steps?.some(step => step.uses === 'actions/download-artifact@v8' && step.with?.name === publicationName)
					|| !jobs['public-consumer']!.steps?.some(step => step.uses === 'actions/upload-artifact@v7' && step.with?.name === publicName)) throw new Error('NuGet proof requires exact run and attempt');
				continue;
			}
			if (name === 'publish-maven.yml') {
				const jobs = workflow.jobs;
				if (!jobs || Object.keys(jobs).sort().join(',') !== 'candidate,diagnose,public-consumer,publish') throw new Error('unexpected Maven jobs');
				const publish = jobs.publish!, diagnose = jobs.diagnose!;
				for (const job of Object.values(jobs)) {
					const mode = job === diagnose ? 'diagnose' : 'publish';
					const guard = `github.repository == 'CartagoGit/yampdf' && github.ref == 'refs/heads/main' && inputs.mode == '${mode}'${job === publish ? " && needs.candidate.outputs.maven_authorized == 'true'" : ''}`;
					if (job.secrets || Object.values(job.permissions ?? {}).some(grant => grant !== 'read') || job !== publish && job !== diagnose && job.environment || job.if !== guard)
						throw new Error('Maven registry authority outside guarded or mode-exclusive job');
				}
				const policy = distribution.publishers.java;
				if (policy.registryWriteAuthorized !== true || policy.signingKeyVerified !== true || !policy.verifiedNamespace || !/^[A-F0-9]{40}$/u.test(policy.signingFingerprint)
					|| publish.environment !== 'publish-maven' || publish.needs?.join(',') !== 'candidate') throw new Error('Maven owner authorization or qualification differs');
				if (jobs.candidate!.uses !== './.github/workflows/registry-candidate.yml' || jobs.candidate!.with?.component !== 'java'
					|| jobs.candidate!.with?.tag !== '${{ inputs.tag }}' || jobs.candidate!.with?.promotion !== '${{ inputs.promotion }}'
					|| jobs.candidate!.with?.release_orchestrated !== true || jobs.candidate!.with?.qualify_maven !== true
					|| jobs['public-consumer']!.needs?.join(',') !== 'candidate,publish')
					throw new Error('Maven candidate or public proof identity');
				for (const job of [publish, jobs['public-consumer']!]) {
					const steps = job.steps ?? [];
					if (!steps.some(step => step.uses === 'actions/download-artifact@v8' && step.with?.name === '${{ needs.candidate.outputs.artifact_name }}')
						|| steps.some(step => step['continue-on-error'] || step.with?.['run-id'] || step.with?.['github-token'])) throw new Error('Maven same-run artifact admission differs');
					for (const step of steps) {
						if (JSON.stringify(step).includes('secrets.') && (job !== publish || step.name !== 'Publish Maven artifacts')) throw new Error('Maven secret outside publication');
						if (step.if && !(job === publish && step.uses === 'actions/upload-artifact@v7' && step.if === 'always()' && String(step.with?.name).startsWith('maven-deployment-'))) throw new Error('optional Maven qualification or publication');
					}
				}
				const steps = publish.steps ?? [];
				const admission = steps.findIndex(step => step.run?.includes('sha256sum --strict --check SHA256SUMS') && step.run.includes('--recover-journal') && !step.run.includes('--publish'));
				const upload = steps.findIndex(step => step.name === 'Publish Maven artifacts' && step.run?.includes('--publish'));
				if (admission < 0 || upload <= admission || steps[admission]?.env?.MAVEN_GPG_FINGERPRINT !== '${{ vars.MAVEN_GPG_FINGERPRINT }}' || !steps.some(step => step.uses === 'actions/download-artifact@v8'
					&& step.with?.name === 'maven-candidate-proof-${{ github.run_id }}-${{ github.run_attempt }}')) throw new Error('Maven credential ordering or private proof differs');
				const credentials = steps[upload]!.env ?? {};
				if (policy.environmentSecrets.some(secret => credentials[secret] !== '$' + '{{ secrets.' + secret + ' }}')
					|| credentials.MAVEN_GPG_FINGERPRINT !== '${{ vars.MAVEN_GPG_FINGERPRINT }}') throw new Error('Maven credential identity differs');
				const diagnosticSteps = diagnose.steps ?? [];
				const diagnosticCommand = 'bun tools/scripts/package/maven-diagnostic.script.ts "--tag=$MAVEN_TAG" "--promotion=$MAVEN_PR" "--run=$FAILED_RUN" "--attempt=$FAILED_ATTEMPT" "--head=$FAILED_HEAD" "--deployment=$FAILED_DEPLOYMENT"';
				const diagnosticEnvironment = { GH_TOKEN: '${{ github.token }}', MAVEN_TAG: '${{ inputs.tag }}', MAVEN_PR: '${{ inputs.promotion }}', FAILED_RUN: '${{ inputs.diagnostic_run }}', FAILED_ATTEMPT: '${{ inputs.diagnostic_attempt }}', FAILED_HEAD: '${{ inputs.diagnostic_head }}', FAILED_DEPLOYMENT: '${{ inputs.diagnostic_deployment }}' };
				const authenticatedEnvironment = { ...diagnosticEnvironment, MAVEN_CENTRAL_USERNAME: '${{ secrets.MAVEN_CENTRAL_USERNAME }}', MAVEN_CENTRAL_PASSWORD: '${{ secrets.MAVEN_CENTRAL_PASSWORD }}' };
				const [checkout, setup, admissionStep, statusStep, receiptStep] = diagnosticSteps;
				if (diagnose.environment !== 'publish-maven' || diagnose.needs || diagnosticSteps.length !== 5
					|| checkout?.uses !== 'actions/checkout@v7' || checkout.with?.['persist-credentials'] !== false || checkout.with?.['fetch-depth'] !== 0
					|| setup?.uses !== 'oven-sh/setup-bun@v2' || admissionStep?.run !== diagnosticCommand
					|| statusStep?.run !== `${diagnosticCommand} --status > "$RUNNER_TEMP/maven-diagnostic.json"`
					|| JSON.stringify(admissionStep.env) !== JSON.stringify(diagnosticEnvironment) || JSON.stringify(statusStep.env) !== JSON.stringify(authenticatedEnvironment)
					|| receiptStep?.uses !== 'actions/upload-artifact@v7' || receiptStep.with?.name !== 'maven-diagnostic-${{ github.run_id }}-${{ github.run_attempt }}'
					|| diagnosticSteps.some(step => step.if || step['continue-on-error'] || step.with?.['run-id'] || step.with?.['github-token'])) throw new Error('Maven diagnostic authentication or read-only mode differs');
				const publicCommands = jobs['public-consumer']!.steps?.flatMap(step => step.run ? [step.run] : []).join('\n') ?? '';
				if (!publicCommands.includes('--origin=public --allow-downloads') || !source.includes('cancel-in-progress: false'))
					throw new Error('missing Maven proof or serialized publication');
				continue;
			}
			if (name === 'publish-pypi.yml') {
				const jobs = workflow.jobs;
				if (!jobs || Object.keys(jobs).sort().join(',') !== 'candidate,observe,publish,qualify') throw new Error('unexpected Python job');
				for (const job of Object.values(jobs)) {
					if (!job.if?.includes("github.repository == 'CartagoGit/yampdf'") || !job.if?.includes("github.ref == 'refs/heads/main'")) throw new Error('missing main repository guard');
					if (job.secrets) throw new Error('registry secrets');
				}
				if (jobs.candidate!.uses !== './.github/workflows/registry-candidate.yml' || jobs.candidate!.with?.component !== 'python'
					|| jobs.candidate!.with?.tag !== '${{ inputs.tag }}' || jobs.candidate!.with?.promotion !== '${{ inputs.promotion }}'
					|| jobs.candidate!.with?.release_orchestrated !== true) throw new Error('Python candidate identity');
				for (const job of [jobs.candidate!, jobs.qualify!, jobs.observe!]) {
					if (job.environment || Object.values(job.permissions ?? {}).some(grant => grant !== 'read')) throw new Error('Python preparation registry authority');
				}
				const publish = jobs.publish!;
				if (publish.environment !== 'publish-pypi' || publish.permissions?.['id-token'] !== 'write'
					|| Object.entries(publish.permissions).some(([key, grant]) => key !== 'id-token' && grant !== 'read')
					|| !publish.if?.includes("inputs.mode == 'publish'") || !publish.if?.includes("needs.qualify.outputs.authorized == 'true'")
					|| publish.needs?.join(',') !== 'candidate,qualify') throw new Error('Python publish guard');
				for (const job of [jobs.qualify!, publish, jobs.observe!]) {
					const steps = job.steps ?? [];
					if (steps.some(step => step['continue-on-error'] || step.if)) throw new Error('optional Python proof');
					if (!steps.some(step => step.uses === 'actions/download-artifact@v8' && step.with?.name === '${{ needs.candidate.outputs.artifact_name }}')) throw new Error('Python candidate artifact');
					if (steps.some(step => step.with?.['run-id'] || step.with?.['github-token'])) throw new Error('cross-run Python artifacts');
				}
				for (const required of ['python-default-proof.script.ts', 'public-consumer-proof.script.ts', 'pypi-publication.script.ts', 'registryWriteAuthorized == true', '--apply', '--live', 'cancel-in-progress: false']) {
					if (!source.includes(required)) throw new Error('missing Python admission');
				}
				continue;
			}
			if (/\bsecrets\s*:|\bid-token\s*:|\benvironment\s*:|\bsecrets\./u.test(source.replace(/^\s*#.*$/gmu, ''))) throw new Error('registry authority');
			const jobs = workflow.jobs;
			if (!jobs || Object.keys(jobs).sort().join(',') !== (common ? 'candidate,rehearse' : 'rehearse')) throw new Error('unexpected job');
			for (const job of Object.values(jobs) as WorkflowJob[]) {
				if (!job.if?.includes("github.repository == 'CartagoGit/yampdf'") || !job.if?.includes("github.ref == 'refs/heads/main'")) throw new Error('missing main repository guard');
				if (job.permissions && Object.values(job.permissions).some(grant => grant !== 'read')) throw new Error('job write permission');
				if (job.secrets || job.environment) throw new Error('job registry authority');
			}
			if (!common) {
				const component = rehearsalWorkflowComponents[name as keyof typeof rehearsalWorkflowComponents];
				const publisher = distribution.publishers[component];
				if (publisher.workflow !== name || publisher.registryWriteAuthorized !== false) throw new Error('publisher catalog differs');
				if (jobs.rehearse!.uses !== './.github/workflows/registry-publication-common.yml'
					|| jobs.rehearse!.with?.component !== component || jobs.rehearse!.with?.tag !== '${{ inputs.tag }}'
					|| jobs.rehearse!.with?.promotion !== '${{ inputs.promotion }}') throw new Error('candidate identity wiring');
			} else {
				if (jobs.candidate!.uses !== './.github/workflows/registry-candidate.yml' || jobs.candidate!.with?.release_orchestrated !== true
					|| jobs.candidate!.with?.component !== '${{ inputs.component }}' || jobs.candidate!.with?.tag !== '${{ inputs.tag }}'
					|| jobs.candidate!.with?.promotion !== '${{ inputs.promotion }}' || jobs.rehearse!.needs?.join(',') !== 'candidate') throw new Error('candidate pipeline differs');
				const steps = jobs.rehearse!.steps ?? [];
				const download = steps.find(step => step.uses === 'actions/download-artifact@v8');
				if (download?.with?.name !== '${{ needs.candidate.outputs.artifact_name }}' || download?.with?.['run-id'] || download?.with?.['github-token']) throw new Error('candidate must be same-run artifact');
				const commands = steps.flatMap(step => step.run ? [step.run] : []).join('\n');
				for (const required of ['sha256sum --strict --check SHA256SUMS', 'registry-publication-plan.script.ts',
					'registry-publication-rehearsal.script.ts', '--rehearse', '.registryWrites == 0 and .authenticated == false and .published == false']) {
					if (!commands.includes(required)) throw new Error('missing immutable offline admission');
				}
				if (steps.some(step => step['continue-on-error'] || step.if)) throw new Error('optional admission');
				if (/twine upload|cargo publish|nuget push|dotnet nuget push|mvn deploy|pypa\/gh-action-pypi-publish|NuGet\/login/iu.test(source)) throw new Error('registry write implementation');
			}
		} catch (error) { failures.push(`${name}: ${error instanceof Error ? error.message : 'invalid workflow'}`); }
	}
	return failures;
}

function selected(component: string): asserts component is RehearsalComponent {
	if (!(components as readonly string[]).includes(component)) throw new Error('Unsupported dormant publisher');
}
function candidateIdentity(plan: Plan) {
	const candidate = plan.verifiedCandidate;
	if (!candidate || candidate.status !== 'awaiting-registry-verification' || candidate.archives.length < 1
		|| !plan.onboarding.workflow || !plan.onboarding.environment) throw new Error('Exact immutable candidate and publisher identity are required');
	return candidate;
}

/** Existing promotion/archive/consumer admission remains authoritative; this adds only isolated provider checks. */
export async function rehearseRegistryPublication(component: string, request: Candidate, root = ROOT, deps = defaults) {
	selected(component);
	const plan = await deps.plan(component, request, root);
	const candidate = candidateIdentity(plan);
	const receiptBytes = readFileSync(join(request.directory, 'receipt.json'));
	const receipt = JSON.parse(receiptBytes.toString('utf8'));
	const expected = { component, version: candidate.version, commit: candidate.commit };
	await verifyRegistryReceipt(request.directory, expected, receipt);
	const scratch = deps.fixture(root);
	try {
		for (const name of ['candidate', 'consumer', 'home', 'runtime-cache', 'runtime-tmp', 'composer-home']) mkdirSync(join(scratch, name), { mode: 0o700 });
		// Use exactly the admitted receipt inventory, including Maven's rehearsal-only signature/key artifacts.
		for (const artifact of receipt.artifacts as { file: string; sha256: string }[]) {
			copyFileSync(join(request.directory, artifact.file), join(scratch, 'candidate', artifact.file));
		}
		writeFileSync(join(scratch, 'candidate/receipt.json'), receiptBytes);
		await verifyRegistryReceipt(join(scratch, 'candidate'), expected, receipt);
		const filenames = (receipt.artifacts as { file: string }[]).map(artifact => artifact.file);
		const providerVersion = formatManifestVersion(parseVersion(candidate.version), component === 'python' ? 'python' : component);
		const result = JSON.parse(deps.toolbox(scratch, ['python3', '-c', providerInspector, component,
			plan.onboarding.package, providerVersion, ...filenames]).toString());
		if (result.component !== component || result.package !== plan.onboarding.package || result.version !== providerVersion
			|| result.format !== 'verified' || result.network !== 'none' || result.registryWrites !== 0) throw new Error('Provider rehearsal evidence differs from immutable plan');
		if (component === 'python') deps.toolbox(scratch, ['python3', '-m', 'twine', 'check', '--strict',
			...filenames.map(file => `/proof/candidate/${file}`)]);
		return {
			action: 'credential-free-registry-rehearsal', component, registry: plan.registry,
			onboarding: plan.onboarding, candidate,
			receiptSha256: createHash('sha256').update(receiptBytes).digest('hex'),
			providerCheck: result, ...(component === 'python' ? { twine: 'strict-check-passed' } : {}),
			...(component === 'java' ? { signing: 'verified-rehearsal-key-only; owner PGP required for any future publication' } : {}),
			registryWrites: 0, authenticated: false, published: false,
		};
	} catch { throw new Error('Credential-free provider rehearsal failed; no registry authentication or upload was attempted'); }
	finally {
		deps.remove(scratch);
		if (existsSync(scratch)) throw new Error('Rehearsal scratch cleanup failed');
	}
}

if (import.meta.main) {
	try {
		const { values, positionals } = parseArgs({ options: {
			component: { type: 'string' }, candidate: { type: 'string' }, tag: { type: 'string' },
			promotion: { type: 'string' }, rehearse: { type: 'boolean' }, help: { type: 'boolean' },
		} });
		if (values.help) console.log(REHEARSAL_USAGE);
		else {
			if (positionals.length || !values.component) throw new Error(REHEARSAL_USAGE);
			selected(values.component);
			if (!values.rehearse) {
				if (values.candidate || values.tag || values.promotion) throw new Error('Candidate rehearsal requires explicit --rehearse');
				console.log(JSON.stringify(await planRegistryPublication(values.component), null, 2));
			} else {
				if (!values.candidate || !values.tag || !/^[1-9]\d*$/u.test(values.promotion ?? '')) throw new Error(REHEARSAL_USAGE);
				console.log(JSON.stringify(await rehearseRegistryPublication(values.component, {
					directory: values.candidate, tag: values.tag, promotion: Number(values.promotion),
				}), null, 2));
			}
		}
	} catch { console.error(REHEARSAL_USAGE); process.exitCode = 1; }
}
