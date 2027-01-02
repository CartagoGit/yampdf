import { afterEach, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from '../release/engine/git.helper.ts';
import { planRegistryPublication } from './registry-publication-plan.script.ts';
import {
	auditRegistryRehearsalWorkflows, providerInspector, rehearseRegistryPublication, rehearsalWorkflowNames,
	type RehearsalDependencies,
} from './registry-publication-rehearsal.script.ts';

const workflows = Object.fromEntries(rehearsalWorkflowNames.map(name => [name, readFileSync(join(ROOT, '.github/workflows', name), 'utf8')]));
const directories: string[] = [];
const temporary = () => {
	const path = mkdtempSync(join(tmpdir(), 'yampdf-publisher-test-'));
	directories.push(path);
	return path;
};
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }); });

test('all dormant provider workflows match the catalog and retain read-only main-only admission', () => {
	expect(auditRegistryRehearsalWorkflows(workflows)).toEqual([]);
});

test('release event checks reject a main race and preserve intentional historical work', () => {
	const workflow = Bun.YAML.parse(workflows['registry-candidate.yml']!) as {
		jobs: { 'stage-candidate': { steps: { run?: string }[] } };
	};
	const guard = workflow.jobs['stage-candidate'].steps[0]?.run;
	expect(guard).toBeDefined();
	const certified = 'a'.repeat(40);
	const advanced = 'b'.repeat(40);
	for (const [expected, actual, status] of [
		[certified, certified, 0],
		[certified, advanced, 1],
		['invalid', certified, 1],
		['', advanced, 0],
	] as const) {
		const result = spawnSync('bash', ['-ec', guard!], { env: { EXPECTED_MAIN: expected, GITHUB_SHA: actual } });
		expect(result.status).toBe(status);
	}
});

test('only the canonical npm release caller can produce or consume its exact attempt engine', () => {
	type Step = { id?: string; run?: string; env?: Record<string, string>; with?: Record<string, string> };
	type Job = { steps: Step[]; needs?: string[]; with?: Record<string, unknown> };
	type Workflow = { jobs: Record<string, Job> };
	const worker = Bun.YAML.parse(readFileSync(join(ROOT, '.github/workflows/worker-artifacts.yml'), 'utf8')) as Workflow;
	const publisher = Bun.YAML.parse(readFileSync(join(ROOT, '.github/workflows/publish-npm.yml'), 'utf8')) as Workflow;
	const candidate = Bun.YAML.parse(workflows['registry-candidate.yml']!) as Workflow;
	const producerGuard = worker.jobs['certify-source']?.steps.find(step => step.id === 'npm-engine-caller');
	const consumerGuard = candidate.jobs['stage-candidate']?.steps[0];
	const caller = 'CartagoGit/yampdf/.github/workflows/publish-npm.yml@refs/heads/main';
	for (const guard of [producerGuard, consumerGuard]) {
		expect(guard?.env?.NPM_ENGINE_CALLER).toContain(`github.workflow_ref == '${caller}'`);
		expect(guard?.env?.NPM_ENGINE_CALLER).toContain("github.event_name == 'workflow_dispatch'");
		expect(guard?.env?.NPM_ENGINE_CALLER).toContain("github.event.inputs.recover_unpublished != 'true'");
	}
	const producerRun = producerGuard?.run ?? '';
	for (const [requested, canonical, status] of [['true', 'false', 1], ['false', 'false', 0], ['true', 'true', 0]] as const) {
		expect(spawnSync('bash', ['-ec', producerRun], {
			env: { PREPARE_NPM_ENGINE: requested, NPM_ENGINE_CALLER: canonical },
		}).status).toBe(status);
	}
	const consumerRun = consumerGuard?.run ?? '';
	for (const [artifact, canonical, status] of [
		['npm-engine-manager-100-2', 'true', 0], ['npm-engine-manager-99-2', 'true', 1],
		['npm-engine-manager-100-1', 'true', 1], ['npm-engine-manager-100-2', 'false', 1],
		['', 'true', 1], ['', 'false', 0],
	] as const) {
		expect(spawnSync('bash', ['-ec', consumerRun], {
			env: { NPM_ENGINE_ARTIFACT: artifact, NPM_ENGINE_CALLER: canonical, GITHUB_RUN_ID: '100', GITHUB_RUN_ATTEMPT: '2' },
		}).status).toBe(status);
	}
	expect(publisher.jobs['build-worker-artifacts']?.with?.prepare_npm_engine).toBe(true);
	expect(publisher.jobs['registry-candidate']?.needs).toEqual(['build-worker-artifacts', 'attach-worker-assets']);
	expect(publisher.jobs['registry-candidate']?.with?.npm_engine_artifact).toBe('${{ needs.build-worker-artifacts.outputs.npm_engine_artifact }}');
	expect(publisher.jobs['publish-npm']?.needs).toContain('packaged-preview-proof');
});

test('only the opted-in Linux glibc worker compiles the additional engine target', () => {
	const worker = Bun.YAML.parse(readFileSync(join(ROOT, '.github/workflows/worker-artifacts.yml'), 'utf8')) as {
		jobs: Record<string, { steps: { run?: string }[] }>;
	};
	const cargoBuild = worker.jobs['build-worker']?.steps.find(step => step.run?.includes('binaries=(--bin yampdf-worker)'))?.run;
	expect(cargoBuild).toBeDefined();
	for (const [prepare, target, builds] of [
		['true', 'linux-x64-glibc', '--bin yampdf-worker --bin yampdf-engine'],
		['false', 'linux-x64-glibc', '--bin yampdf-worker'],
		['true', 'linux-arm64-glibc', '--bin yampdf-worker'],
		['true', 'linux-x64-musl', '--bin yampdf-worker'],
	] as const) {
		const triple = 'fixture-native-triple';
		const result = spawnSync('bash', ['-ec', `cargo() { printf '%s' "$*"; }
${cargoBuild}`], {
			encoding: 'utf8', env: { PREPARE_NPM_ENGINE: prepare, WORKER_TARGET: target, TARGET_TRIPLE: triple },
		});
		expect(result.status).toBe(0);
		expect(result.stdout).toBe(`build --locked --offline --release --target ${triple} ${builds} --manifest-path product/yampdf/core/Cargo.toml`);
	}
});

test('packaged Preview opts in only Composer and NuGet with a same-checkout original attached worker', () => {
	type Step = { id?: string; run?: string; env?: Record<string, string> };
	const path = join(ROOT, '.github/workflows/preview-sdk-proof.yml');
	const workflow = Bun.YAML.parse(readFileSync(path, 'utf8')) as { jobs: Record<string, { steps: Step[] }> };
	const steps = workflow.jobs['package-execution']?.steps ?? [];
	const project = steps.find(step => step.id === 'project')?.run ?? '';
	const prepareStep = steps.find(step => step.env?.ATTACHED_WORKERS);
	expect(prepareStep?.env?.ATTACHED_WORKERS).toBe('${{ steps.project.outputs.attached_workers }}');
	expect(project).toContain('if [[ -z "$BUILT_WORKER_PROOF" && -z "$RETAINED_WORKER_PROOF" ]]; then');
	expect(project.indexOf('gh release download')).toBeLessThan(project.indexOf("echo 'attached_workers=true'"));
	const prepare = prepareStep?.run ?? '';
	const selectStart = prepare.indexOf('preview_exact_worker_tag=');
	const offlineStart = prepare.indexOf('docker run "${docker_args[@]}" --network none', selectStart);
	const childStart = prepare.indexOf("yampdf-toolbox bash -euc '\n", offlineStart) + "yampdf-toolbox bash -euc '\n".length;
	const childEnd = prepare.indexOf("' prepare-preview-sdks", childStart);
	expect(selectStart).toBeGreaterThan(-1);
	expect(offlineStart).toBeGreaterThan(selectStart);
	expect(childEnd).toBeGreaterThan(childStart);
	expect(prepare.slice(offlineStart, childStart)).toContain('-v "$worker_inputs:/release-workers:ro"');
	const selection = prepare.slice(selectStart, offlineStart);
	const child = prepare.slice(childStart, childEnd);
	const boot = String.raw`
original_args=()
if [[ "$RETAINED" == true ]]; then original_args=(-v retained); fi
source=/candidate
worker_inputs="$RUNNER_TEMP/yampdf-proof-workers"
if [[ "$PROJECTED" == true ]]; then worker_inputs=/projected; fi
git() {
  if [[ "$2" == "$GITHUB_WORKSPACE" ]]; then printf '%s' "$WORKSPACE_HEAD";
  else printf '%s' "$SOURCE_HEAD"; fi
}
`;
	const executor = String.raw`
set -- true "$preview_exact_worker_tag"
env() { local setting="$1"; shift; (export "$setting"; "$@"); }
bun() {
  local choice=cold
  if [[ -n "$YAMPDF_PREVIEW_EXACT_WORKER_TAG" ]]; then choice="$YAMPDF_PREVIEW_EXACT_WORKER_TAG"; fi
  printf '%s %s\n' "$2" "$choice"
}
`;
	for (const [attached, retained, projected, workspace, source, expected] of [
		['true', 'false', 'false', 'exact', 'exact', 'v0.60.0'],
		['false', 'false', 'false', 'exact', 'exact', 'cold'],
		['true', 'true', 'false', 'exact', 'exact', 'cold'],
		['true', 'false', 'true', 'exact', 'exact', 'cold'],
		['true', 'false', 'false', 'different', 'exact', 'cold'],
		['true', 'false', 'false', 'exact', 'different', 'cold'],
	] as const) {
		const result = spawnSync('bash', ['-ec', [boot, selection, executor, child].join('\n')], { encoding: 'utf8', env: {
			ATTACHED_WORKERS: attached, RETAINED: retained, PROJECTED: projected, WORKSPACE_HEAD: workspace, SOURCE_HEAD: source,
			PROJECT_COMMIT: 'exact', PROJECT_TAG: 'v0.60.0', GITHUB_WORKSPACE: '/workflow', RUNNER_TEMP: '/runner',
		} });
		expect(result.status).toBe(0);
		expect(result.stdout.trim().split('\n')).toEqual([
			'--verify-component=ts cold', '--prepare-component=python cold',
			`--prepare-component=php ${expected}`, `--prepare-component=dotnet ${expected}`,
		]);
	}
});

test('Python verifies the exact attached worker bundle before building the registry candidate', () => {
	const workflow = Bun.YAML.parse(workflows['registry-candidate.yml']!) as {
		jobs: { 'stage-candidate': { steps: { id?: string; uses?: string; if?: string; env?: Record<string, string>; run?: string }[] } };
	};
	const steps = workflow.jobs['stage-candidate'].steps;
	const readiness = steps.find(step => step.id === 'python-worker-release');
	const build = steps.find(step => step.env?.PYTHON_WORKER_TAG);
	const preflight = steps.findIndex(step => step.id === 'tooling');
	expect(steps[preflight]?.run).toContain('worker_wait_started_ms=$(date +%s%3N)');
	expect(readiness?.env?.WORKER_WAIT_STARTED_MS).toBe('${{ steps.tooling.outputs.worker_wait_started_ms }}');
	for (const setup of [steps.findIndex(step => step.uses === './.github/actions/build-toolbox'),
		steps.findIndex(step => step.run === 'bun run toolbox build')]) {
		expect(setup).toBeGreaterThan(preflight);
		expect(setup).toBeLessThan(steps.indexOf(readiness!));
	}
	expect(readiness?.if).toBe("steps.tooling.outputs.python_worker_release == 'true'");
	expect(readiness?.env?.CERTIFIED_COMMIT).toBe('${{ steps.provenance.outputs.commit }}');
	expect(readiness?.run).toContain('worker-release-readiness.service.ts "$CERTIFIED_COMMIT"');
	expect(build?.env?.PYTHON_WORKER_TAG).toBe('${{ steps.python-worker-release.outputs.tag }}');
	expect(build?.run).toContain('Missing certified Python worker tag');
	expect(steps.indexOf(readiness!)).toBeLessThan(steps.indexOf(build!));
});

test('Maven qualification and read-only rehearsal require their own callers', () => {
	const workflow = Bun.YAML.parse(workflows['registry-candidate.yml']!) as {
		jobs: { 'stage-candidate': { steps: { run?: string }[] } };
	};
	const guard = workflow.jobs['stage-candidate'].steps[0]?.run;
	expect(guard).toBeDefined();
	for (const [requested, canonical, rehearsal, direct, status] of [
		['false', 'false', 'false', 'false', 0],
		['true', 'true', 'false', 'false', 0],
		['true', 'false', 'false', 'true', 1],
		['false', 'false', 'true', 'true', 0],
		['false', 'true', 'true', 'false', 1],
	] as const) {
		const result = spawnSync('bash', ['-ec', guard!], { env: {
			EXPECTED_MAIN: '', QUALIFY_MAVEN: requested, MAVEN_CALLER: canonical, REHEARSE_MAVEN: rehearsal, MAVEN_REHEARSAL_CALLER: direct,
		} });
		expect(result.status).toBe(status);
	}
});

test('registry preparation checks out the certified source for both cached and cold toolbox modes', () => {
	const workflow = Bun.YAML.parse(workflows['registry-candidate.yml']!) as {
		jobs: { 'stage-candidate': { steps: { id?: string; run?: string }[] } };
	};
	const source = workflow.jobs['stage-candidate'].steps.find(step => step.id === 'source');
	expect(source?.run).toBeDefined();
	const directory = temporary();
	const repository = join(directory, 'repo');
	const runner = join(directory, 'runner');
	mkdirSync(repository);
	mkdirSync(runner);
	const git = (cwd: string, ...args: string[]) => {
		const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
		expect(result.status).toBe(0);
		return result.stdout.trim();
	};
	git(repository, 'init', '-q');
	git(repository, '-c', 'user.name=YamPdf Test', '-c', 'user.email=test@example.test', 'commit', '--allow-empty', '-qm', 'certified');
	const certified = git(repository, 'rev-parse', 'HEAD');
	git(repository, '-c', 'user.name=YamPdf Test', '-c', 'user.email=test@example.test', 'commit', '--allow-empty', '-qm', 'control');

	for (const [manualCache, candidatePath] of [
		['true', join(repository, '.cache/yampdf/registry-source')],
		['false', join(runner, 'yampdf-registry-source')],
	] as const) {
		const output = join(directory, `output-${manualCache}`);
		const result = spawnSync('bash', ['-ec', source!.run!], {
			cwd: repository,
			env: { ...process.env, RUNNER_TEMP: runner, GITHUB_WORKSPACE: repository, GITHUB_OUTPUT: output, CANDIDATE_COMMIT: certified, MANUAL_CACHE: manualCache },
		});
		expect(result.status).toBe(0);
		expect(readFileSync(output, 'utf8')).toBe(`path=${candidatePath}\nmanual_cache=${manualCache}\n`);
		expect(git(candidatePath, 'rev-parse', 'HEAD')).toBe(certified);
	}
});

for (const [description, name, before, after] of [
	['optional event binding', 'publish-pypi.yml', '      expected_main: ${{ inputs.expected_main }}', '      expected_main: ignored'],
	['early main race rejection', 'registry-candidate.yml', '!= "$GITHUB_SHA"', '== "$GITHUB_SHA"'],
	['certified component source binding', 'registry-candidate.yml', '!= "$commit"', '== "$commit"'],
	['OIDC permission', 'publish-pypi.yml', 'contents: read', 'id-token: write'],
	['alternate branch', 'publish-crates.yml', "refs/heads/main", 'refs/heads/develop'],
	['missing crates exchange id', 'publish-crates.yml', '        id: crates-auth\n', ''],
	['missing crates OIDC token handoff', 'publish-crates.yml', '          CARGO_REGISTRY_TOKEN: ${{ steps.crates-auth.outputs.token }}\n', ''],
	['wrong crates OIDC output', 'publish-crates.yml', 'steps.crates-auth.outputs.token', 'steps.crates-auth.outputs.access-token'],
	['bootstrap secret passed to crates OIDC', 'publish-crates.yml', 'steps.crates-auth.outputs.token', 'secrets.CARGO_REGISTRY_TOKEN'],
	['crates credential in admission', 'publish-crates.yml', '          CRATE_MODE: ${{ inputs.mode }}', '          CRATE_MODE: ${{ inputs.mode }}\n          CARGO_REGISTRY_TOKEN: ${{ secrets.CARGO_REGISTRY_TOKEN }}'],
	['crates credential in global environment', 'publish-crates.yml', 'permissions:\n', 'env:\n  CARGO_REGISTRY_TOKEN: ${{ secrets.CARGO_REGISTRY_TOKEN }}\n\npermissions:\n'],
	['crate consumer checkout depth', 'publish-crates.yml', 'name: Checkout released core history\n        uses: actions/checkout@v7\n        with:\n          fetch-depth: 0', 'name: Checkout released core history\n        uses: actions/checkout@v7\n        with:\n          fetch-depth: 1'],
	['crate consumer integrity handoff', 'publish-crates.yml', '"--sha256=$expected" --live', '"--sha256=$digest" --live'],
	['crate consumer artifact attempt', 'publish-crates.yml', 'name: crates-public-consumer-${{ github.run_id }}-${{ github.run_attempt }}', 'name: crates-public-consumer-prior-attempt'],
	['wrong provider', 'publish-nuget.yml', 'component: dotnet', 'component: python'],
	['NuGet unprotected publisher', 'publish-nuget.yml', 'environment: publish-nuget', 'environment: other'],
	['NuGet wrong trusted output', 'publish-nuget.yml', 'steps.nuget-login.outputs.NUGET_API_KEY', 'secrets.NUGET_API_KEY'],
	['NuGet missing OIDC step id', 'publish-nuget.yml', '        id: nuget-login\n', ''],
	['NuGet auth without preflight', 'publish-nuget.yml', "if: steps.preflight.outputs.needs_write == 'true'", 'if: always()'],
	['NuGet credential in qualification', 'publish-nuget.yml', '          NUGET_PR: ${{ inputs.promotion }}', '          NUGET_PR: ${{ inputs.promotion }}\n          NUGET_API_KEY: ${{ secrets.NUGET_API_KEY }}'],
	['NuGet cross-attempt public proof', 'publish-nuget.yml', 'name: nuget-publication-${{ github.run_id }}-${{ github.run_attempt }}', 'name: prior-publication-proof'],
	['NuGet submission missing', 'publish-nuget.yml', '--submission-proof=$RUNNER_TEMP/nuget-submission.json', '--wrong-output=$RUNNER_TEMP/nuget-submission.json'],
	['NuGet submission lost on failure', 'publish-nuget.yml', 'if: always()\n        with:\n          name: nuget-submission-', 'if: success()\n        with:\n          name: nuget-submission-'],
	['registry secrets', 'publish-maven.yml', '    with:', '    secrets: inherit\n    with:'],
	['Maven private proof', 'registry-candidate.yml', '--origin=candidate --allow-downloads', '--origin=public --allow-downloads'],
	['Maven candidate caller', 'registry-candidate.yml', 'CartagoGit/yampdf/.github/workflows/publish-maven.yml@refs/heads/main', 'CartagoGit/yampdf/.github/workflows/other.yml@refs/heads/main'],
	['Maven historical toolbox', 'registry-candidate.yml', "inputs.expected_main == '' || steps.provenance.outputs.commit != github.sha", "inputs.expected_main != '' && steps.provenance.outputs.commit == github.sha"],
	['Maven independent qualification output', 'publish-maven.yml', "needs.candidate.outputs.maven_authorized == 'true'", "needs.candidate.outputs.maven_authorized != 'true'"],
	['Maven exact proof attempt', 'registry-candidate.yml', "'maven-candidate-rehearsal', github.run_id, github.run_attempt", "'maven-candidate-rehearsal', github.run_id, 0"],
	['Maven distinct rehearsal artifact', 'registry-candidate.yml', "'maven-candidate-rehearsal'", "'maven-candidate-proof'"],
	['Maven rehearsal cannot admit publication', 'registry-candidate.yml', "id: maven-admission\n        if: inputs.qualify_maven == true", "id: maven-admission\n        if: inputs.qualify_maven == true || inputs.rehearse_maven == true"],
	['Maven public proof', 'publish-maven.yml', '--origin=public --allow-downloads', '--origin=candidate --allow-downloads'],
	['Maven deployment recovery', 'publish-maven.yml', '--recover-journal', '--unprotected-retry'],
	['Maven signing fingerprint', 'publish-maven.yml', 'vars.MAVEN_GPG_FINGERPRINT', 'vars.WRONG_FINGERPRINT'],
	['Maven diagnostic protected environment', 'publish-maven.yml', 'timeout-minutes: 10\n    environment: publish-maven', 'timeout-minutes: 10\n    environment: other'],
	['Maven diagnostic mode isolation', 'publish-maven.yml', "inputs.mode == 'diagnose'", "inputs.mode == 'publish'"],
	['Maven diagnostic upload command', 'publish-maven.yml', '--status >', '--status && curl -X POST https://central.sonatype.com/api/v1/publisher/upload >'],
	['Maven diagnostic exposes signing key', 'publish-maven.yml', '      - name: Read exact Maven deployment status\n        env:', '      - name: Read exact Maven deployment status\n        env:\n          MAVEN_GPG_PRIVATE_KEY: ${{ secrets.MAVEN_GPG_PRIVATE_KEY }}'],

	['cross-run artifacts', 'registry-publication-common.yml', '          name: ${{ needs.candidate.outputs.artifact_name }}', '          name: arbitrary-candidate'],
	['optional admission', 'registry-publication-common.yml', '      - name: Require exact immutable', '      - continue-on-error: true\n        name: Require exact immutable'],
	['publisher implementation', 'registry-publication-common.yml', 'run: bun run toolbox build', 'run: twine upload dist/*'],
	['missing receipt admission', 'registry-publication-common.yml', 'registry-publication-plan.script.ts', 'unverified.script.ts'],
] as const) test(`workflow audit rejects ${description}`, () => {
	expect(workflows[name]).toContain(before);
	expect(auditRegistryRehearsalWorkflows({ ...workflows, [name]: workflows[name]!.replace(before, after) }).length).toBeGreaterThan(0);
});

async function candidateFixture() {
	const directory = temporary();
	const scratch = join(temporary(), 'scratch');
	const bytes = Buffer.from('synthetic archive: executor injected; no claim of provider format validity');
	const sha256 = createHash('sha256').update(bytes).digest('hex');
	const artifact = { file: 'yampdf-0.1.0.crate', bytes: bytes.length, sha256 };
	const commit = 'a'.repeat(40);
	writeFileSync(join(directory, artifact.file), bytes);
	writeFileSync(join(directory, 'receipt.json'), JSON.stringify({ schemaVersion: 1, component: 'core', commit,
		version: '0.1.0', artifacts: [artifact], consumers: [{ platform: 'linux-x64-glibc', archives: [sha256] }] }));
	const plan = await planRegistryPublication('core');
	const verifiedPlan = { ...plan, verifiedCandidate: { version: '0.1.0', tag: 'core/v0.1.0', commit,
		promotion: 1, certifiedCandidate: 'b'.repeat(40), status: 'awaiting-registry-verification' as const,
		archives: [{ kind: 'archive' as const, name: artifact.file, bytes: bytes.length, sha256 }] } };
	const calls: string[][] = [];
	const dependencies: RehearsalDependencies = {
		plan: async () => verifiedPlan,
		fixture: () => { mkdirSync(scratch); return scratch; },
		remove: path => rmSync(path, { recursive: true, force: true }),
		toolbox: (path, command) => {
			calls.push([...command]);
			expect(path).toBe(scratch);
			expect(readFileSync(join(path, 'candidate', artifact.file))).toEqual(bytes);
			return Buffer.from(JSON.stringify({ component: 'core', package: verifiedPlan.onboarding.package,
				version: '0.1.0', format: 'verified', network: 'none', registryWrites: 0 }));
		},
	};
	return { directory, scratch, dependencies, calls, artifact, request: { directory, tag: 'core/v0.1.0', promotion: 1 } };
}

test('rehearsal copies only admitted bytes, retains exact identity and removes private scratch', async () => {
	const fixture = await candidateFixture();
	const result = await rehearseRegistryPublication('core', fixture.request, ROOT, fixture.dependencies);
	expect(result).toMatchObject({ component: 'core', authenticated: false, published: false, registryWrites: 0 });
	expect(result.candidate.tag).toBe('core/v0.1.0');
	expect(result.receiptSha256).toBe(createHash('sha256').update(readFileSync(join(fixture.directory, 'receipt.json'))).digest('hex'));
	expect(fixture.calls).toHaveLength(1);
	expect(fixture.calls[0]!.slice(0, 2)).toEqual(['python3', '-c']);
	expect(existsSync(fixture.scratch)).toBe(false);
});

test('archive changes fail before the provider executor or scratch allocation', async () => {
	const fixture = await candidateFixture();
	writeFileSync(join(fixture.directory, fixture.artifact.file), 'changed');
	await expect(rehearseRegistryPublication('core', fixture.request, ROOT, fixture.dependencies)).rejects.toThrow('size mismatch');
	expect(fixture.calls).toHaveLength(0);
	expect(existsSync(fixture.scratch)).toBe(false);
});

test('provider failure is sanitized and scratch removed without claiming publication', async () => {
	const fixture = await candidateFixture();
	fixture.dependencies.toolbox = () => { throw new Error('synthetic-private-value'); };
	await expect(rehearseRegistryPublication('core', fixture.request, ROOT, fixture.dependencies)).rejects.toThrow('no registry authentication or upload');
	expect(existsSync(fixture.scratch)).toBe(false);
});

test('mismatched provider evidence fails closed and scratch is removed', async () => {
	const fixture = await candidateFixture();
	fixture.dependencies.toolbox = () => Buffer.from(JSON.stringify({ component: 'python', network: 'none', registryWrites: 0 }));
	await expect(rehearseRegistryPublication('core', fixture.request, ROOT, fixture.dependencies)).rejects.toThrow('rehearsal failed');
	expect(existsSync(fixture.scratch)).toBe(false);
});

test('unsupported providers are rejected before immutable candidate or executor calls', async () => {
	const fixture = await candidateFixture();
	fixture.dependencies.plan = async () => { throw new Error('must not inspect'); };
	await expect(rehearseRegistryPublication('php', fixture.request, ROOT, fixture.dependencies)).rejects.toThrow('Unsupported dormant publisher');
	expect(fixture.calls).toHaveLength(0);
});

test('CLI help is inert and candidate flags require explicit rehearsal', () => {
	const script = join(ROOT, 'tools/scripts/package/registry-publication-rehearsal.script.ts');
	const run = (...args: string[]) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 15_000 });
	expect(run('--help').status).toBe(0);
	const missingOptIn = run('--component=python', '--candidate=/not-consulted');
	expect(missingOptIn.status).toBe(1);
	expect(missingOptIn.stderr).toContain('default is a read-only onboarding plan');
});

// Actual archive parsing with synthetic metadata; immutable promotion admission is tested separately above.
for (const [component, name, version, files, setup] of [
	['python', 'yampdf', '0.1.0a1', ['yampdf.whl', 'yampdf.tar.gz'], `
with zipfile.ZipFile(root / 'yampdf.whl','w') as archive:
    archive.writestr('yampdf-0.1.0a1.dist-info/METADATA','Name: yampdf\\nVersion: 0.1.0a1\\n')
data=b'Name: yampdf\\nVersion: 0.1.0a1\\n'
with tarfile.open(root / 'yampdf.tar.gz','w:gz') as archive:
    member=tarfile.TarInfo('yampdf-0.1.0a1/PKG-INFO'); member.size=len(data); archive.addfile(member,io.BytesIO(data))
`],
	['core', 'yampdf', '0.1.0', ['yampdf.crate'], `
data=b'[package]\\nname="yampdf"\\nversion="0.1.0"\\n'
with tarfile.open(root / 'yampdf.crate','w:gz') as archive:
    member=tarfile.TarInfo('yampdf-0.1.0/Cargo.toml'); member.size=len(data); archive.addfile(member,io.BytesIO(data))
`],
	['dotnet', 'YamPdf', '0.1.0', ['YamPdf.nupkg'], `
with zipfile.ZipFile(root / 'YamPdf.nupkg','w') as archive:
    archive.writestr('YamPdf.nuspec','<package><metadata><id>YamPdf</id><version>0.1.0</version></metadata></package>')
`],
] as const) test.skipIf(!Bun.which('python3') || (component === 'core' && spawnSync('python3', ['-c', 'import tomllib']).status !== 0))(`provider parser verifies actual ${component} metadata and rejects a different version`, () => {
	const directory = temporary();
	const prefix = `import pathlib, io, tarfile, zipfile\nroot=pathlib.Path(${JSON.stringify(directory)})\n`;
	const create = spawnSync('python3', ['-c', prefix + setup], { encoding: 'utf8', timeout: 5000 });
	expect(create.status).toBe(0);
	const script = providerInspector.replace("pathlib.Path('/proof/candidate')", `pathlib.Path(${JSON.stringify(directory)})`);
	const run = (expected: string) => spawnSync('python3', ['-c', script, component, name, expected, ...files], { encoding: 'utf8', timeout: 5000 });
	const success = run(version);
	expect(success.stderr).toBe('');
	expect(success.status).toBe(0);
	expect(JSON.parse(success.stdout)).toMatchObject({ component, package: name, version, network: 'none', registryWrites: 0 });
	expect(run('9.9.9').status).not.toBe(0);
});

test('historical npm recovery verifies exact workflow and candidate before the shared publish gate', () => {
	interface Step { id?: string; run?: string; name?: string; if?: string }
	interface Job {
		if?: string; needs?: string | string[];
		environment?: string; permissions?: Record<string, string>; steps?: Step[];
	}
	const { jobs } = Bun.YAML.parse(readFileSync(join(ROOT, '.github/workflows/publish-npm.yml'), 'utf8')) as {
		jobs: Record<string, Job>;
	};
	const recovery = jobs['recover-candidate']!;
	const normal = jobs['build-worker-artifacts']!;
	const admission = jobs['admitted-candidate']!;
	const proof = jobs['packaged-preview-proof']!;
	const publish = jobs['publish-npm']!;
	expect(normal.if).toContain('!inputs.recover_unpublished');
	expect(recovery.environment).toBeUndefined();
	expect(recovery.permissions).toBeUndefined();
	expect(admission.needs).toEqual(['registry-candidate', 'recover-candidate']);
	expect(admission.if).toContain("needs.registry-candidate.result == 'success' && needs.recover-candidate.result == 'skipped'");
	expect(admission.if).toContain("needs.recover-candidate.result == 'success' && needs.registry-candidate.result == 'skipped'");
	expect(proof.needs).toBe('admitted-candidate');
	expect(publish.if).toContain("needs.packaged-preview-proof.result == 'success'");
	expect(publish.environment).toBe('publish-npm');
	expect(publish.permissions?.['id-token']).toBe('write');
	const recoveryGate = publish.steps!.findIndex(step => step.name?.startsWith('Recheck the protected revision'));
	expect(recoveryGate).toBeGreaterThan(-1);
	expect(publish.steps![recoveryGate]!.if).toBe('inputs.recover_unpublished');
	expect(recoveryGate).toBeLessThan(publish.steps!.findIndex(step => step.run?.includes('npm publish')));
	const protectedRevision = recovery.steps![0]!.run!;
	const sha = 'a'.repeat(40);
	const runGuard = (expected: string) => spawnSync('bash', ['-euc', protectedRevision], {
		env: { PATH: process.env.PATH, GITHUB_SHA: sha, EXPECTED_WORKFLOW: expected },
	}).status;
	expect(runGuard(sha)).toBe(0);
	expect(runGuard('b'.repeat(40))).not.toBe(0);
	expect(runGuard('')).not.toBe(0);
	for (const job of Object.values(jobs)) {
		for (const step of job.steps ?? []) {
			if (!step.run) continue;
			const result = spawnSync('bash', ['-n'], { input: step.run, encoding: 'utf8' });
			expect(result.status, result.stderr).toBe(0);
		}
	}
});
