#!/usr/bin/env bun
// YamPdf tiered-CI workflow audit (S12, docs/planning/06-quality-ci.md).
// Tools convention §3.1 (TS+Bun). Static structural audit of the workflows:
//   - pr.yml: cumulative certification + always-on aggregator
//   - nightly.yml: project release + declared Tier-1 matrix + package smoke
//   - release.yml: workflow_dispatch ONLY (owner-gated), artifacts + smoke,
//     and NO registry publication step anywhere
//   - Release Engine jobs: full checkout with tags + an explicit timeout
//   - the monolithic validate.yml is retired (no duplicate heavy PR suite)
// YAML validity is checked by the validate gate; this audits the CI design.
// Usage: bun tools/scripts/ci/workflows.script.ts
import { readdirSync, readFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { auditRegistryRehearsalWorkflows, rehearsalWorkflowNames } from '../package/registry-publication-rehearsal.script.ts';
import { SURFACES } from './certification.script';
import { decodeCertificationAuditJson, evaluateCumulativeCertification } from './certification.service';
import { matchesNativeConsumerPath, nativeConsumerPaths, NATIVE_CONSUMER_PLATFORMS } from './native-consumer-certification.service.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const WF = join(ROOT, '.github/workflows');
const toolboxAction = './.github/actions/build-toolbox';
const windowsCacheAclAction = './.github/actions/verify-native-windows-cache';
let failures = 0;
const ok = (m: string) => console.log(`  ok  ${m}`);
const fail = (m: string) => { console.error(`FAIL  ${m}`); failures++; };

function read(name: string): string | null {
	const p = join(WF, name);
	if (!existsSync(p)) { fail(`${name} missing`); return null; }
	const workflow = readFileSync(p, 'utf8');
	try {
		Bun.YAML.parse(workflow);
	} catch (error) {
		fail(`${name}: invalid YAML: ${error}`);
		return null;
	}
	return workflow;
}

const SCENARIOS = [
	'cancelled-functional-then-docs', 'complete-functional-then-docs', 'missing-record',
	'partial-surface-failure', 'gate-failure', 'skipped-mcp', 'runner-only',
] as const;
type Scenario = typeof SCENARIOS[number];

function scenario(name: Scenario, runnerResult: 'success' | 'skipped' = 'success'): {
	readonly code: number;
	readonly output: string;
	readonly exactCandidate: boolean;
	readonly auditUpload: boolean;
	readonly audit: Record<string, unknown> | null;
} {
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-certification-'));
	const report = join(directory, 'certification.json');
	const outputFile = join(directory, 'outputs');
	const adapter = join(ROOT, 'tools/scripts/ci/certification.script.ts');
	function git(...args: string[]): string {
		const result = Bun.spawnSync(['git', '-c', 'user.name=CI fixture', '-c', 'user.email=ci@example.invalid',
			'-c', 'core.hooksPath=/dev/null', ...args], { cwd: directory });
		if (result.exitCode !== 0) throw new Error(result.stderr.toString());
		return result.stdout.toString().trim();
	}
	try {
		git('init', '--quiet');
		git('commit', '--allow-empty', '-m', 'Base');
		const base = git('rev-parse', 'HEAD');
		const functionalPath = name === 'runner-only' ? 'apps/runner/src/host.service.ts'
			: name === 'skipped-mcp' ? 'apps/external-mcp/src/server.script.ts' : 'package.json';
		const functionalFile = join(directory, functionalPath);
		mkdirSync(dirname(functionalFile), { recursive: true });
		writeFileSync(functionalFile, '{}');
		git('add', functionalPath);
		git('commit', '-m', 'Functional change');
		const functional = git('rev-parse', 'HEAD');
		writeFileSync(join(directory, 'README.md'), 'Documentation follow-up');
		git('add', 'README.md');
		git('commit', '-m', 'Documentation follow-up');
		const candidate = git('rev-parse', 'HEAD');
		const certified = name === 'complete-functional-then-docs' ? functional : base;
		const bases = name === 'missing-record'
			? [] : SURFACES.map(({ name: surface }) => ({ name: surface, sha: certified, sourceRun: '1.1' }));
		const jobs = Object.fromEntries(SURFACES.flatMap(({ requiredJobNames }) => requiredJobNames)
			.map((job) => [job, { result: name === 'cancelled-functional-then-docs' ? 'cancelled'
				: name === 'partial-surface-failure' && job === 'preview-suite' ? 'failure'
					: name === 'partial-surface-failure' ? 'success'
					: name === 'runner-only' && job === 'bindings-tier1' ? runnerResult : 'skipped' }]));
		const gate = name === 'gate-failure' ? 'failure' : 'success';
		const result = Bun.spawnSync([process.execPath, adapter, 'finish'], {
			cwd: directory,
			env: {
				...process.env,
				GITHUB_SHA: candidate, GITHUB_RUN_ID: '2', GITHUB_RUN_ATTEMPT: '1',
				YAMPDF_BASES: JSON.stringify(bases), YAMPDF_CERTIFICATION_FILE: report, GITHUB_OUTPUT: outputFile,
				YAMPDF_JOB_RESULTS: JSON.stringify({ ...jobs, changes: { result: 'success' }, gate: { result: gate } }),
			},
		});
		const evidence = existsSync(report)
			? decodeCertificationAuditJson(readFileSync(report, 'utf8')) as {
				candidateSha?: string;
				surfaces?: { evidence?: { candidateSha: string; certifiedSha: string } }[];
			}
			: null;
		const outputs = existsSync(outputFile) ? readFileSync(outputFile, 'utf8') : '';
		return {
			code: result.exitCode ?? 1,
			output: result.stdout.toString() + result.stderr.toString(),
			auditUpload: outputs.includes('audit_upload=true'),
			audit: evidence,
			exactCandidate: evidence?.candidateSha === candidate && evidence.surfaces !== undefined && evidence.surfaces.every(
				(surface: { evidence?: { candidateSha: string; certifiedSha: string } }) =>
					surface.evidence?.candidateSha === candidate && surface.evidence.certifiedSha === certified,
			),
		};
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}

function rejectsSkippedMcp(result: ReturnType<typeof scenario>): boolean {
	const audit = result.audit as { covered?: boolean; advancedRecords?: { surface?: string }[] } | null;
	return result.code === 1 && result.auditUpload && audit?.covered === false
		&& result.output.includes('candidate-job-not-success:mcp-suite:skipped')
		&& audit.advancedRecords?.some(({ surface }) => surface === 'mcp') === false;
}

function checksRunnerOnly(pr: string): boolean {
	const passed = scenario('runner-only');
	const skipped = scenario('runner-only', 'skipped');
	const audit = passed.audit as {
		candidateSha?: string;
		covered?: boolean;
		surfaces?: { name: string; selected: boolean; covered: boolean; requiredJobNames: string[]; evidence?: { candidateSha: string; certifiedSha: string } }[];
		advancedRecords?: { surface: string; sha: string }[];
	} | null;
	const selected = audit?.surfaces?.filter((surface) => surface.selected) ?? [];
	const bindings = selected[0];
	const certified = passed.code === 0 && passed.auditUpload && audit?.covered === true
		&& selected.length === 1 && bindings?.name === 'bindings' && bindings.covered
		&& bindings.requiredJobNames.join(',') === 'bindings-tier1'
		&& bindings.evidence?.candidateSha === audit.candidateSha && bindings.evidence?.certifiedSha === audit.candidateSha
		&& audit.advancedRecords?.length === 1 && audit.advancedRecords[0]?.surface === 'bindings'
		&& audit.advancedRecords[0]?.sha === audit.candidateSha;
	const rejected = skipped.code === 1 && skipped.auditUpload
		&& skipped.output.includes('candidate-job-not-success:bindings-tier1:skipped');
	const workflow = Bun.YAML.parse(pr) as { jobs?: Record<string, {
		steps?: { run?: string; if?: string; 'continue-on-error'?: boolean | string }[];
	}> };
	const steps = workflow.jobs?.['bindings-tier1']?.steps ?? [];
	const commands = ['bun run fetch-engine', 'bun run build', 'bun test apps/runner/tests/ --timeout 60000'];
	const indexes = commands.map((command) => steps.flatMap((step, index) => step.run?.trim() === command ? [index] : []));
	const unconditional = indexes.every((matches) => matches.length === 1 && !steps[matches[0]!]?.if && !steps[matches[0]!]?.['continue-on-error']);
	const ordered = unconditional && indexes[0]![0]! < indexes[1]![0]! && indexes[1]![0]! < indexes[2]![0]!;
	return certified && rejected && ordered;
}

const requestedScenario = process.argv[2];
if (requestedScenario) {
	if (!SCENARIOS.includes(requestedScenario as Scenario)) {
		console.error(`Unknown certification scenario: ${requestedScenario}`);
		process.exit(2);
	}
	if (requestedScenario === 'runner-only') {
		const pr = read('pr.yml');
		if (!pr || !checksRunnerOnly(pr)) {
			fail('runner-only: exact bindings certification, refusal of a skipped job or unconditional runner test ordering failed');
			process.exit(1);
		}
		ok('runner-only selects only bindings-tier1, rejects a skipped job, and runs the runner contract after engine and native core setup');
		process.exit(0);
	}
	const result = scenario(requestedScenario as Scenario);
	console.log(result.output.trim());
	if (requestedScenario === 'missing-record') process.exit(result.code === 1 ? 1 : 2);
	if (requestedScenario === 'skipped-mcp') process.exit(rejectsSkippedMcp(result) ? 0 : 1);
	if (requestedScenario === 'partial-surface-failure') {
		const audit = result.audit as { candidateSha?: string; sourceRun?: string; covered?: boolean; advancedRecords?: { surface?: string; sha?: string; sourceRun?: string }[] } | null;
		process.exit(result.code === 1 && result.auditUpload && audit?.candidateSha !== undefined
			&& audit.sourceRun === '2.1' && audit.covered === false
			&& audit.advancedRecords?.some((entry) => entry.surface === 'core' && entry.sha === audit.candidateSha && entry.sourceRun === '2.1') ? 0 : 1);
	}
	if (requestedScenario === 'gate-failure') {
		const audit = result.audit as { diagnostics?: string[] } | null;
		process.exit(result.code === 1 && !result.auditUpload && audit?.diagnostics?.includes('gate:failure') ? 0 : 1);
	}
	const passed = requestedScenario === 'complete-functional-then-docs'
		? result.code === 0 && result.exactCandidate
		: result.code === 1 && result.output.includes('candidate-job-not-success:core-suite:cancelled');
	process.exit(passed ? 0 : 1);
}

// 1. PR level: retained certification and executable aggregate probes.
const pr = read('pr.yml');
if (pr) {
	for (const required of [
		'actions: read', 'fetch-depth: 0', 'if: always()',
		'node tools/scripts/bindings/node-smoke.script.mjs',
		'bun tools/scripts/ci/certification.script.ts select', 'bun tools/scripts/ci/certification.script.ts finish',
		'yampdf-certification-v3-', 'YAMPDF_BASES:', 'if-no-files-found: error',
		"steps.certification.outputs.audit_upload == 'true'",
	]) {
		if (!pr.includes(required)) fail(`pr.yml: missing certification requirement ${required}`);
	}
	const certificationSource = readFileSync(join(ROOT, 'tools/scripts/ci/certification.script.ts'), 'utf8');
	for (const required of ['writeFileSync(outputPath', 'audit_upload=true', 'downloadAuditArtifact', 'reusableSurfaceBases', 'yampdf-certification-v1-']) {
		if (!certificationSource.includes(required)) fail(`certification.script.ts: missing partial-audit requirement ${required}`);
	}
	const workflow = Bun.YAML.parse(pr) as {
		concurrency?: { group?: string; 'cancel-in-progress'?: boolean | string; queue?: string };
		jobs: Record<string, {
			if?: string;
			name?: string;
			needs?: string | string[];
			'continue-on-error'?: boolean | string;
			outputs?: Record<string, string>;
			strategy?: {
				'fail-fast'?: boolean;
				matrix?: { include?: Array<{ platform?: string; runner?: string }> };
			};
			steps?: Array<{ name?: string; if?: string; run?: string; uses?: string; with?: Record<string, string | boolean>; 'continue-on-error'?: boolean | string }>;
		}>;
	};
	const concurrency = workflow.concurrency;
	if (concurrency?.group !== 'pr-${{ github.ref }}'
		|| concurrency['cancel-in-progress'] !== "${{ github.event_name == 'pull_request' }}"
		|| (concurrency.queue !== undefined && concurrency.queue !== 'single')) {
		fail('pr.yml: keep the active develop certification, coalesce pending pushes and cancel obsolete pull-request runs');
	}
	const ciNeeds = workflow.jobs.ci?.needs;
	const gate = workflow.jobs.gate;
	const toolingTests = 'bun test tools/scripts/capabilities/ libs/capabilities/ libs/native/java-toolchain.helper.spec.ts --bail';
	if (!gate || gate.if || gate.needs || gate['continue-on-error']
		|| !Array.isArray(ciNeeds) || !ciNeeds.includes('gate')
		|| !gate.steps?.some((step) => !step.if && !step['continue-on-error'] && step.run?.trim() === toolingTests)) {
		fail('pr.yml: ci must wait for an unconditional gate that runs the shared capability and Java toolchain tests');
	}
	const phpMatrixTests = gate?.steps?.filter(({ run }) => run?.trim() === 'bun test tools/scripts/package/php-runtime-matrix.spec.ts --bail');
	if (phpMatrixTests?.length !== 1 || phpMatrixTests[0]?.if || phpMatrixTests[0]?.['continue-on-error']) {
		fail('pr.yml: the always-run gate must execute the PHP runtime matrix helper tests unconditionally');
	}
	const coreJob = workflow.jobs['core-suite'];
	const bindingsJob = workflow.jobs['bindings-tier1'];
	const bindingsSteps = bindingsJob?.steps ?? [];
	// Both jobs build their own inputs. The aggregate still requires both jobs independently.
	for (const job of [coreJob, bindingsJob]) {
		if (job?.needs !== 'changes') {
			fail('pr.yml: core-suite and bindings-tier1 must start independently after changes');
		}
	}
	const isToolboxReader = (step: typeof bindingsSteps[number]): boolean =>
		step.uses === toolboxAction && step.with?.['cache-mode'] === 'read' && !step.if && !step['continue-on-error'];
	const coreSteps = coreJob?.steps ?? [];
	const coreToolboxes = coreSteps.filter(({ uses }) => uses === toolboxAction);
	if (coreToolboxes.length !== 1 || !isToolboxReader(coreToolboxes[0]!)
		|| !['bun run test:fixtures', 'bun run test:pdf'].every(command =>
			coreSteps.findIndex(step => step.run?.trim() === command && !step.if && !step['continue-on-error']) > coreSteps.indexOf(coreToolboxes[0]!))) {
		fail('pr.yml: Core must build the read-only toolbox before both qpdf verification suites');
	} else ok('Core uses the shared read-only toolbox before its PDF verification');
	const toolboxBuildIndexes = bindingsSteps.flatMap((step, index) => isToolboxReader(step) ? [index] : []);
	const composerCompatibilitySteps = bindingsSteps.flatMap((step, index) => step.run?.trim() === 'bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail' ? [{ step, index }] : []);
	const composerCompatibility = composerCompatibilitySteps[0];
	if (toolboxBuildIndexes.length !== 1 || composerCompatibilitySteps.length !== 1
		|| composerCompatibility === undefined || composerCompatibility.index <= toolboxBuildIndexes[0]!
		|| composerCompatibility.step.if || composerCompatibility.step['continue-on-error']) {
		fail('pr.yml: bindings-tier1 must run the unconditional Composer root compatibility fixture after building its existing toolbox image exactly once');
	} else ok('Composer root compatibility runs after the existing bindings toolbox build');
	for (const { name, requiredJobNames } of SURFACES) {
		if (workflow.jobs.changes?.outputs?.[name] !== `\${{ steps.certification.outputs.${name} }}`) {
			fail(`pr.yml: changes must expose the cumulative ${name} selection`);
		}
		for (const job of requiredJobNames) {
			if (!Array.isArray(ciNeeds) || !ciNeeds.includes(job)) {
				fail(`pr.yml: always-on ci aggregator must wait for ${job}`);
			}
			const selection = `needs.changes.outputs.${name} == 'true'`;
			const expected = name === 'bindings'
				? `\${{ !cancelled() && ${selection} }}`
				: selection;
			if (workflow.jobs[job]?.if !== expected) {
				fail(`pr.yml: ${job} must consume the cumulative ${name} selection`);
			}
		}
	}
	const docsJob = workflow.jobs['docs-suite'];
	const docsAction = './.github/actions/build-docs';
	const docsWorkflow = read('docs.yml');
	const pagesWorkflow = read('pages.yml');
	const pagesReleaseWorkflow = read('pages-release.yml');
	if (docsWorkflow && pagesWorkflow && pagesReleaseWorkflow) {
		const docsDefinition = Bun.YAML.parse(docsWorkflow) as { 'run-name'?: string };
		const handoffDefinition = Bun.YAML.parse(pagesReleaseWorkflow) as {
			'on'?: { push?: { branches?: string[]; paths?: string[] } };
			permissions?: Record<string, string>;
			jobs?: { 'release-handoff'?: { if?: string; steps?: DocsStep[] } };
		};
		const handoffSteps = handoffDefinition.jobs?.['release-handoff']?.steps ?? [];
		const parsedPages = Bun.YAML.parse(pagesWorkflow) as {
			'run-name'?: string;
			jobs?: { build?: { outputs?: Record<string, string>; steps?: DocsStep[] }; deploy?: { if?: string } };
		};
		const latestLedgerCheck = parsedPages.jobs?.build?.steps?.find(({ name }) => name === 'Verify release and docs artifact identity')?.run;
		const pagesArtifact = parsedPages.jobs?.build?.steps?.find(({ uses }) => uses?.startsWith('actions/upload-pages-artifact@'));
		const ledgerCommand = 'bun tools/scripts/ci/pages-release.script.ts --released-ledger';
		const plannerStep = handoffSteps.find(({ run }) => run?.includes('pages-release.script.ts'))?.run;
		if (docsDefinition['run-name'] !== "docs ${{ inputs.release_tag || 'refresh' }} ${{ inputs.distribution_ledger_sha || github.sha }}"
			|| parsedPages['run-name'] !== 'pages ${{ inputs.release_tag }} ${{ inputs.docs_run_id }}'
			|| handoffDefinition.on?.push?.branches?.join(',') !== 'develop'
			|| handoffDefinition.on?.push?.paths?.join(',') !== 'releases/state.json'
			|| handoffDefinition.permissions?.actions !== 'write'
			|| !handoffDefinition.jobs?.['release-handoff']?.if?.includes("github.repository == 'CartagoGit/yampdf'")
			|| !plannerStep?.includes('actions/workflows/pages-release.yml/runs?branch=develop&event=push')
			|| !plannerStep.includes('select(.head_sha == $sha and .id < $current)')
			|| !plannerStep.includes('RUN_ATTEMPT') || !plannerStep.includes('event_blob')
			|| !plannerStep.includes('refs/remotes/origin/main')
			|| !plannerStep.includes(`ledger_sha=$(${ledgerCommand})`)
			|| !plannerStep.includes('git rev-parse "$ledger_sha:releases/state.json"')
			|| !plannerStep.includes('http.extraheader=AUTHORIZATION: basic')
			|| !handoffSteps.some(({ run }) => run?.includes('gh workflow run docs.yml') && run.includes('--ref main'))
			|| !handoffSteps.some(({ run, if: condition }) => run?.includes('gh workflow run pages.yml')
				&& run.includes('--ref develop') && condition?.includes("steps.docs.outputs.docs_run_id != ''")
				&& run.includes(`ledger_sha=$(${ledgerCommand})`) && run.includes('if [[ "$ledger_sha" != "$EXPECTED_LEDGER_SHA" ]]'))
			|| !latestLedgerCheck?.includes('refs/remotes/origin/develop:releases/state.json')
			|| !latestLedgerCheck.includes(`test "$ledger_sha" = "$(${ledgerCommand})"`)
			|| !latestLedgerCheck.includes('git merge-base --is-ancestor "$ledger_sha" refs/remotes/origin/develop')
			|| !latestLedgerCheck.includes('previous_success')
			|| parsedPages.jobs?.build?.outputs?.eligible !== '${{ steps.identity.outputs.eligible }}'
			|| pagesArtifact?.if !== "steps.identity.outputs.eligible == 'true'"
			|| parsedPages.jobs?.deploy?.if !== "needs.build.outputs.eligible == 'true'") {
			fail('Pages release handoff must be event-driven from certified ledger changes, identity-keyed, and dispatch Pages only after the exact Docs run succeeds');
		} else ok('Pages handoff dispatches only a new ledger release, verifies Docs success, and rejects stale manual Pages identities');
	}
	type DocsStep = {
		id?: string; name?: string; run?: string; shell?: string; uses?: string; if?: string; 'continue-on-error'?: boolean | string;
		with?: Record<string, string | boolean>; env?: Record<string, string>;
	};
	const docsBuild = Bun.YAML.parse(readFileSync(join(ROOT, docsAction, 'action.yml'), 'utf8')) as {
		inputs?: Record<string, { default?: string }>;
		runs?: { using?: string; steps?: DocsStep[] };
	};
	const docsSteps = docsBuild.runs?.steps ?? [];
	const docsHeadCheck = 'test "$(git rev-parse HEAD)" = "$DOCS_PLAYGROUND_REVISION"\necho "Verified Docs source revision: $DOCS_PLAYGROUND_REVISION"';
	const docsProofCommand = 'bun run toolbox run --offline env YAMPDF_DOCS_RUNNER="$RUNNER_ENVIRONMENT" bun tools/scripts/docs/playground-output.script.ts --verify --revision "$DOCS_PLAYGROUND_REVISION"';
	const docsCommands = [
		docsHeadCheck,
		'bun install --frozen-lockfile',
		'bun run fetch-engine',
		'bun test apps/docs/tests/ libs/app-shell/tests/ tools/scripts/docs/playground-output.spec.ts tools/scripts/toolbox/toolbox-build.spec.ts --bail',
		'bun run toolbox build',
		docsProofCommand,
		'bun run docs:build',
		'bun run validate',
	];
	const orderedDocsSteps = docsCommands.map((command) => docsSteps.findIndex((step) =>
		(command === 'bun run toolbox build'
			? step.id === 'toolbox' && step.uses === toolboxAction
			: step.run?.trim() === command && step.shell === 'bash') && !step.if && !step['continue-on-error']));
	const docsCheckout = docsJob?.steps?.findIndex(({ uses }) => uses?.startsWith('actions/checkout@')) ?? -1;
	const actionSteps = docsJob?.steps?.filter(({ uses }) => uses === docsAction) ?? [];
	const docsActionIndex = docsJob?.steps?.findIndex(({ uses }) => uses === docsAction) ?? -1;
	const docsRefresh = (docsWorkflow ? Bun.YAML.parse(docsWorkflow) : null) as {
		jobs?: {
			build?: { if?: string; needs?: string; env?: Record<string, string>; steps?: DocsStep[] };
			'benchmark-input'?: { if?: string; outputs?: Record<string, string>; steps?: DocsStep[] };
		};
	} | null;
	const refreshJob = docsRefresh?.jobs?.build;
	const benchmarkWorkflow = read('benchmarks.yml');
	const benchmarkRefresh = (benchmarkWorkflow ? Bun.YAML.parse(benchmarkWorkflow) : null) as {
		jobs?: { refresh?: { if?: string } };
	} | null;
	const benchmarkAdmission = docsRefresh?.jobs?.['benchmark-input'];
	const freshnessCheck = benchmarkAdmission?.steps?.find(({ id }) => id === 'artifact');
	const trustedProducer = [
		"github.event.workflow_run.conclusion == 'success'",
		'github.event.workflow_run.head_repository.full_name == github.repository',
	];
	const expectedBenchmarkTrigger = "github.event_name != 'workflow_run' || (" + trustedProducer.join(' && ') + ')';
	if (benchmarkRefresh?.jobs?.refresh?.if?.replace(/\s+/gu, ' ') !== expectedBenchmarkTrigger
		|| !trustedProducer.every(condition => benchmarkAdmission?.if?.includes(condition))
		|| benchmarkAdmission?.outputs?.available !== '${{ steps.artifact.outputs.available }}'
		|| refreshJob?.needs !== 'benchmark-input'
		|| !refreshJob.if?.includes("needs.benchmark-input.outputs.available == 'true'")
		|| !refreshJob.if.includes('!cancelled()')
		|| freshnessCheck?.env?.BENCHMARK_RUN !== '${{ github.event.workflow_run.id }}'
		|| freshnessCheck.env?.BENCHMARK_ATTEMPT !== '${{ github.event.workflow_run.run_attempt }}'
		|| freshnessCheck.env?.BENCHMARK_CONCLUSION !== '${{ github.event.workflow_run.conclusion }}'
		|| !['success) name=benchmark-evidence', 'benchmark-attempt-$BENCHMARK_RUN-$BENCHMARK_ATTEMPT',
			'/runs/$BENCHMARK_RUN/artifacts?', '.expired == false', '.size_in_bytes > 0', 'length == 1']
			.every(check => freshnessCheck.run?.includes(check))) {
		fail('Benchmarks must refresh only from successful canonical producer runs and trigger Docs only with evidence from that exact attempt');
	} else ok('Benchmarks and Docs skip automatic work without a successful producer or an exact benchmark artifact');
	const refreshSteps = refreshJob?.steps ?? [];
	const refreshCheckout = refreshSteps.findIndex(({ uses }) => uses?.startsWith('actions/checkout@'));
	const refreshAction = refreshSteps.findIndex(({ uses }) => uses === docsAction);
	const refreshPreflight = refreshSteps.findIndex(({ run }) => run === "grep -q '^  revision:' .github/actions/build-docs/action.yml");
	const triggeringRevision = "${{ github.event_name == 'workflow_run' && github.event.workflow_run.head_sha || github.sha }}";
	const refreshRevision = '${{ env.DOCS_REVISION }}';
	const downloadsWorkflow = read('package-downloads.yml');
	const downloads = (downloadsWorkflow ? Bun.YAML.parse(downloadsWorkflow) : null) as {
		jobs?: { collect?: { steps?: DocsStep[] } };
	} | null;
	const downloadsCheckout = downloads?.jobs?.collect?.steps?.find(({ uses }) => uses?.startsWith('actions/checkout@'));
	// These jobs validate independently adopted worker releases through historical annotated tags.
	for (const [caller, checkout] of [
		['package-downloads.yml collect', downloadsCheckout],
		['pr.yml docs-suite', docsJob?.steps?.[docsCheckout]],
		['docs.yml build', refreshSteps[refreshCheckout]],
	] as const) {
		if (!checkout || checkout.if || checkout['continue-on-error']
			|| String(checkout.with?.['fetch-depth']) !== '0' || checkout.with?.['persist-credentials'] !== false) {
			fail(`${caller}: checkout must fetch complete history and tags without persisting credentials`);
		} else ok(`${caller} provides historical worker tags to release validation`);
	}
	const proofRevision = '${{ inputs.revision }}';
	if (refreshJob?.env?.DOCS_REVISION !== triggeringRevision || refreshCheckout < 0
		|| refreshSteps[refreshCheckout]?.with?.ref !== refreshRevision
		|| refreshSteps[refreshCheckout]?.with?.['persist-credentials'] !== false
		|| refreshPreflight <= refreshCheckout || refreshAction <= refreshPreflight
		|| refreshSteps[refreshPreflight]?.if || refreshSteps[refreshPreflight]?.['continue-on-error']
		|| refreshSteps[refreshAction]?.with?.revision !== refreshRevision
		|| refreshSteps[refreshAction]?.if || refreshSteps[refreshAction]?.['continue-on-error']
		|| docsBuild.inputs?.revision?.default !== '${{ github.sha }}'
		|| actionSteps[0]?.with?.revision !== undefined || docsJob?.steps?.[docsCheckout]?.with?.ref !== undefined
		|| ![docsHeadCheck, docsProofCommand, 'bun run docs:build'].every((command) =>
			docsSteps.find((step) => step.run?.trim() === command)?.env?.DOCS_PLAYGROUND_REVISION === proofRevision)) {
		fail('Docs must use one triggering revision for its checkout, verified source, offline proof and static build, preserving the PR revision default');
	} else ok('Docs binds refresh checkout, proof and static output to exactly one triggering revision');
	if (docsJob?.name || docsJob?.needs !== 'changes' || docsJob?.['continue-on-error']
		|| docsCheckout < 0 || actionSteps.length !== 1 || actionSteps[0]?.if || actionSteps[0]?.['continue-on-error']
		|| docsActionIndex <= docsCheckout
		|| !docsWorkflow?.includes(`uses: ${docsAction}`) || /^(  push|  pull_request):/mu.test(docsWorkflow)
		|| docsBuild.runs?.using !== 'composite'
		|| orderedDocsSteps.some((index, i) => index < 0 || (i > 0 && index <= orderedDocsSteps[i - 1]!))
		|| !docsSteps.slice((orderedDocsSteps.at(-1) ?? -1) + 1).some((step) =>
			step.uses?.startsWith('actions/upload-artifact@') && !step.if && !step['continue-on-error']
			&& step.with?.path === 'apps/docs/dist/' && step.with['if-no-files-found'] === 'error')) {
		fail('Docs certification must keep the exact docs-suite job, run the shared browser and static build action once, and retain its artifact');
	} else ok('Docs shares one checked browser and static build across certification and snapshot refreshes');
	const sharedToolbox = Bun.YAML.parse(readFileSync(join(ROOT, toolboxAction, 'action.yml'), 'utf8')) as typeof docsBuild;
	const sharedSteps = sharedToolbox.runs?.steps ?? [];
	const cacheSupport = sharedSteps.findIndex((step) => step.id === 'toolbox-cache');
	const cacheRestore = sharedSteps.findIndex((step) => step.id === 'toolbox-cache-restore');
	const sharedBuildIndex = sharedSteps.findIndex((step) => step.id === 'toolbox-build');
	const artifact = docsSteps.findIndex((step) => step.uses?.startsWith('actions/upload-artifact@'));
	const cacheSave = docsSteps.findIndex((step) => step.uses?.startsWith('actions/cache/save@'));
	const writer = "github.event_name == 'push' && github.ref == format('refs/heads/{0}', github.event.repository.default_branch) && inputs.revision == github.sha";
	const host = "github.repository == 'CartagoGit/yampdf' && runner.environment == 'github-hosted' && runner.os == 'Linux' && runner.arch == 'X64'";
	const docsToolbox = docsSteps.find(({ id }) => id === 'toolbox');
	const previewToolboxes = (workflow.jobs['preview-suite']?.steps ?? []).filter(({ uses }) => uses === toolboxAction);
	const restore = sharedSteps[cacheRestore];
	const save = docsSteps[cacheSave];
	const hasExactCacheArgs = (step: DocsStep | undefined, source: string): boolean =>
		step?.with?.path === `\${{ steps.${source}.outputs.path }}`
		&& step.with.key === `\${{ steps.${source}.outputs.key }}` && !Object.hasOwn(step.with, 'restore-keys');
	if (docsBuild.inputs?.['toolbox-layer-cache']?.default !== 'false'
		|| actionSteps[0]?.with?.['toolbox-layer-cache'] !== 'true'
		|| refreshSteps[refreshAction]?.with?.['toolbox-layer-cache'] !== undefined
		|| docsToolbox?.with?.['cache-mode'] !== "\${{ inputs.toolbox-layer-cache == 'true' && 'export' || 'off' }}"
		|| docsToolbox.with.revision !== '${{ inputs.revision }}'
		|| sharedToolbox.runs?.using !== 'composite' || sharedToolbox.inputs?.['cache-mode']?.default !== 'off'
		|| previewToolboxes.length !== 1 || !isToolboxReader(previewToolboxes[0]!)
		|| previewToolboxes[0]?.with?.['build-native-worker'] !== 'true'
		|| sharedToolbox.inputs?.['build-native-worker']?.default !== 'false'
		|| sharedSteps[sharedBuildIndex]?.env?.BUILD_NATIVE_WORKER !== '${{ inputs.build-native-worker }}'
		|| !sharedSteps[sharedBuildIndex]?.run?.includes('trap join_native_worker EXIT')
		|| cacheSupport < 0 || cacheRestore <= cacheSupport || sharedBuildIndex <= cacheRestore
		|| cacheSave <= artifact || artifact <= (orderedDocsSteps.at(-1) ?? -1)
		|| sharedSteps[cacheSupport]?.['continue-on-error'] !== true
		|| sharedSteps[cacheSupport]?.if !== `(inputs.cache-mode == 'read' || inputs.cache-mode == 'export') && ${host}`
		|| sharedSteps[cacheSupport]?.env?.TOOLBOX_CACHE_WRITER !== `\${{ inputs.cache-mode == 'export' && inputs.source-prefix == '' && ${writer} }}`
		|| !restore?.uses?.startsWith('actions/cache/restore@')
		|| restore.if !== "steps.toolbox-cache.outputs.key != ''" || restore['continue-on-error'] !== true
		|| sharedSteps.some(({ uses }) => uses?.startsWith('actions/cache/save@'))
		|| sharedSteps[sharedBuildIndex]?.if || sharedSteps[sharedBuildIndex]?.['continue-on-error']
		|| !sharedSteps[sharedBuildIndex]?.run?.trim().endsWith('\nbun run toolbox build')
		|| save?.if !== `success() && github.repository == 'CartagoGit/yampdf' && ${writer} && steps.toolbox.outputs.exported == 'true'`
		|| save['continue-on-error'] !== true || !hasExactCacheArgs(restore, 'toolbox-cache') || !hasExactCacheArgs(save, 'toolbox')) {
		fail('The shared toolbox must have a cold fallback, exact read-only certification clients, and only the verified Docs cache writer');
	} else ok('Docs, Core, Preview and bindings share exact toolbox restoration with one verified writer');
	const offline = workflow.jobs['offline-platform-suite'];
	const offlineMatrix = offline?.strategy?.matrix?.include ?? [];
	const offlineAcl = offline?.steps?.filter(({ uses }) => uses === windowsCacheAclAction);
	if (offlineAcl?.length !== 1 || offlineAcl[0]?.if !== "matrix.platform == 'windows-x64'"
		|| offlineAcl[0]?.['continue-on-error']) {
		fail('pr.yml: the Windows offline platform must run the shared cache ACL test');
	}
	const expectedPlatformRunners = [
		'linux-arm64=ubuntu-24.04-arm',
		'macos-arm64=macos-15',
		'windows-x64=windows-2025',
	];
	const actualPlatformRunners = offlineMatrix
		.map(({ platform, runner }) => `${platform ?? ''}=${runner ?? ''}`).sort();
	if (offline?.if !== "needs.changes.outputs.offlinePlatform == 'true'") {
		fail('pr.yml: offline-platform-suite must consume the cumulative offlinePlatform selection');
	}
	if (offline?.name !== 'Offline PDF-only worker (${{ matrix.platform }})') {
		fail('pr.yml: offline-platform-suite must keep the display name aligned with exact matrix receipt matching');
	}
	const platformSurface = SURFACES.find(({ name }) => name === 'offlinePlatform') as { workflowJobNames?: readonly string[] } | undefined;
	const declaredReceipts = platformSurface?.workflowJobNames ?? [];
	const expectedReceipts = expectedPlatformRunners.map((entry) => `Offline PDF-only worker (${entry.split('=')[0]})`).sort();
	if (declaredReceipts.join(',') !== expectedReceipts.join(',')) {
		fail('certification.script.ts: offlinePlatform receipts must match all declared matrix names');
	}
	if (offline?.strategy?.['fail-fast'] !== false
		|| actualPlatformRunners.join(',') !== expectedPlatformRunners.sort().join(',')) {
		fail('pr.yml: offline-platform-suite must run all three declared native platform runners with fail-fast disabled');
	}
	const requiresAllLegs = offline?.steps?.some((step) =>
		step.if === '${{ strategy.job-total != 3 }}' && step.run?.trim() === 'exit 1');
	if (!requiresAllLegs) fail('pr.yml: offline-platform-suite must fail when a native matrix leg is missing');
	const nativeCache = offline?.steps?.filter(({ uses }) => uses?.startsWith('actions/cache@')) ?? [];
	const cache = nativeCache[0];
	const cachePrefix = 'cargo-offline-${{ runner.os }}-${{ runner.arch }}-stable-';
	const restoreKeys = cache?.with?.['restore-keys'];
	if (nativeCache.length !== 1 || cache?.if || cache?.['continue-on-error']
		|| cache?.with?.key !== `${cachePrefix}\${{ hashFiles('product/yampdf/core/Cargo.lock') }}`
		|| typeof restoreKeys !== 'string' || restoreKeys.trim() !== cachePrefix) {
		fail('pr.yml: offline-platform-suite must hash the lockfile and restore only the matching OS/architecture/stable Cargo cache');
	} else ok('pr.yml scopes offline native Cargo fallback to matching OS, architecture and stable channel');
	const offlineCommand = 'cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --exact --test-threads=1';
	if (!offline?.steps?.some((step) => !step.if && !step['continue-on-error'] && step.run?.trim() === offlineCommand)) {
		fail('pr.yml: offline-platform-suite must run the exact locked PDF-only worker contract test');
	}
	const lockCommand = 'cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test managed_engine_lock_spec';
	if (!offline?.steps?.some((step) => !step.if && !step['continue-on-error'] && step.run?.trim() === lockCommand)) {
		fail('pr.yml: every offline-platform-suite runner must run the managed engine lock lifecycle tests');
	}
	const offlineText = jobsOf(pr).find(([name]) => name === 'offline-platform-suite')?.[1] ?? '';
	if (['fetch-engine', 'toolbox build', 'upload-artifact'].some((token) => offlineText.toLowerCase().includes(token.toLowerCase()))) {
		fail('pr.yml: offline-platform-suite must not provision renderers, Sass, Docker or artifacts');
	}
	const mcp = workflow.jobs['mcp-suite'];
	const buildMcpWorker = 'cargo build --locked --release --manifest-path product/yampdf/core/Cargo.toml --bin yampdf-worker';
	const mcpTests = 'bun test apps/external-mcp/tests/ --timeout 60000';
	const workerBuildIndex = mcp?.steps?.findIndex((step) => step.run?.trim() === buildMcpWorker) ?? -1;
	const mcpTestIndex = mcp?.steps?.findIndex((step) => step.run?.trim() === mcpTests) ?? -1;
	if (workerBuildIndex < 0 || mcpTestIndex <= workerBuildIndex) {
		fail('pr.yml: mcp-suite must build the native worker before running its functional tests');
	}
	const mcpText = jobsOf(pr).find(([name]) => name === 'mcp-suite')?.[1] ?? '';
	if (['fetch-engine', 'toolbox build', 'upload-artifact'].some((token) => mcpText.toLowerCase().includes(token))) {
		fail('pr.yml: mcp-suite must avoid browser, toolbox and artifact provisioning');
	}
	for (const [path, expected] of [
		['docker/toolbox/Dockerfile', ['bindings', 'core', 'docs', 'preview']],
		['product/yampdf/core/src/pdf/pdf_service.rs', ['bindings', 'core', 'docs', 'mcp', 'offlinePlatform', 'preview']],
		['product/yampdf/bindings/ts/src/index.ts', ['bindings', 'docs', 'preview']],
		['releases/components.json', ['bindings', 'core', 'docs', 'preview']],
		['apps/preview/src/client/app.ui.tsx', ['docs', 'preview']],
		['apps/external-mcp/src/server.script.ts', ['mcp']],
		['assets/languages/python.svg', ['docs', 'preview']],
		['assets/languages/css3.svg', ['docs', 'preview']],
		['assets/branding/logo.png', ['docs', 'preview']],
		['libs/native/platform-package.service.ts', ['bindings', 'preview']],
		['libs/capabilities/sdk-source.registry.ts', ['docs', 'mcp', 'preview']],
		['libs/capabilities/operation-field-metadata.service.spec.ts', []],
		['docs/quality.md', []],
	] as const) {
		const candidate = evaluateCumulativeCertification({
			candidateSha: 'candidate', sourceRun: '2.1', surfaces: SURFACES, jobResults: [],
			commits: [{ sha: 'base', parents: [], changedPaths: [] },
				{ sha: 'candidate', parents: ['base'], changedPaths: [path] }],
			retainedRecords: SURFACES.map(({ name, requiredJobNames }) => ({
				surface: name, sha: 'base', sourceRun: '1.1', coveredCommits: ['base'], requiredJobNames,
				jobResults: requiredJobNames.map((job) => ({ name: job, sha: 'base', result: 'success', sourceRun: '1.1' })),
			})),
		});
		const selected = candidate.surfaces.filter((surface) => surface.selected).map((surface) => surface.name);
		if (selected.join(',') !== expected.join(',')) fail(`pr.yml: ${path} selects ${selected}; expected ${expected}`);
	}
	const cancelled = scenario('cancelled-functional-then-docs');
	const complete = scenario('complete-functional-then-docs');
	const missing = scenario('missing-record');
	if (cancelled.code !== 1 || !cancelled.output.includes('candidate-job-not-success:core-suite:cancelled')) {
		fail('cancelled-functional-then-docs: skipped certification of cancelled functional work');
	} else ok('cancelled-functional-then-docs requires the cancelled suites');
	if (complete.code !== 0 || !complete.exactCandidate) {
		fail('complete-functional-then-docs: missing exact-candidate inherited evidence');
	} else ok('complete-functional-then-docs records exact-candidate inherited evidence');
	if (missing.code !== 1 || !missing.output.includes('complete-ancestor-record-missing')) {
		fail('missing-record: skipped jobs were allowed without ancestor evidence');
	} else ok('missing-record requires the selected suites');
	const partial = scenario('partial-surface-failure');
	const partialAudit = partial.audit as { candidateSha?: string; sourceRun?: string; covered?: boolean; advancedRecords?: { surface?: string; sha?: string; sourceRun?: string }[] } | null;
	const partialIsValid = partial.code === 1 && partial.auditUpload && partialAudit?.candidateSha !== undefined
		&& partialAudit.sourceRun === '2.1' && partialAudit.covered === false
		&& Boolean(partialAudit.advancedRecords?.some((entry) => entry.surface === 'core'
			&& entry.sha === partialAudit.candidateSha && entry.sourceRun === '2.1'));
	if (!partialIsValid) {
		fail('partial-surface-failure: omitted exact partial audit evidence or overrode failed Preview');
	} else ok('partial-surface-failure retains exact successful surface evidence while final CI stays failed');
	if (!rejectsSkippedMcp(scenario('skipped-mcp'))) {
		fail('skipped-mcp: selected MCP coverage advanced without a successful exact-candidate job');
	} else ok('skipped-mcp cannot advance the MCP surface or certify the candidate');
	if (!checksRunnerOnly(pr)) {
		fail('runner-only: exact bindings certification, refusal of a skipped job or unconditional runner test ordering failed');
	} else ok('runner-only selects only bindings-tier1, rejects a skipped job, and runs the runner contract after engine and native core setup');
	const gateFailure = scenario('gate-failure');
	if (gateFailure.code !== 1 || gateFailure.auditUpload
		|| (gateFailure.audit as { diagnostics?: string[] } | null)?.diagnostics?.includes('gate:failure') !== true) {
		fail('gate-failure: uploaded ineligible evidence or omitted partial failure audit');
	} else ok('gate-failure records diagnostics but cannot upload/reuse any surface');
}

// The certified release dispatcher selects changed components. A provider
// must never subscribe directly to a push or an unverified Release event.
for (const name of readdirSync(WF).filter((file) => /\.ya?ml$/u.test(file))) {
	const source = read(name);
	if (!source) continue;
	const workflow = Bun.YAML.parse(source) as { on?: unknown };
	const trigger = workflow.on;
	const events = typeof trigger === 'string' ? [trigger]
		: Array.isArray(trigger) ? trigger : Object.keys(trigger ?? {});
	if (events.includes('schedule')) fail(name + ' must use a release, input change or manual recovery event');
	if (name.startsWith('publish-') && (events.length !== 1 || events[0] !== 'workflow_dispatch')) {
		fail(name + ' must only accept workflow_dispatch from the release dispatcher or exact recovery');
	}
}

// 2. Extended checks: release + declared matrix + package smoke + bench.
const nightly = read('nightly.yml');
if (nightly) {
	if (!/release:\s*\n\s*types: \[published\]/u.test(nightly) || !nightly.includes("startsWith(github.event.release.tag_name, 'v')")) {
		fail('nightly.yml must follow numeric project releases');
	}
	const support = JSON.parse(readFileSync(join(ROOT, 'docs/planning/support-matrix.json'), 'utf8')) as {
		ciTiers?: { nightly?: { platform?: string; runner?: string; runtimes?: string[] } };
	};
	const coverage = support.ciTiers?.nightly;
	const workflow = Bun.YAML.parse(nightly) as {
		jobs?: Record<string, { 'runs-on'?: unknown; strategy?: { matrix?: { runtime?: string[] } } }>;
	};
	const jobs = Object.values(workflow.jobs ?? {});
	const runtimes = workflow.jobs?.['tier1-matrix']?.strategy?.matrix?.runtime ?? [];
	if (!runtimes.length || JSON.stringify(runtimes) !== JSON.stringify(coverage?.runtimes)) {
		fail('nightly.yml: Tier-1 runtimes differ from the nightly support matrix');
	} else ok('nightly.yml covers the declared nightly Tier-1 runtimes');
	if (!nightly.includes('bun run package') || !nightly.includes('bun run smoke')) fail('nightly.yml: package + clean-install smoke missing');
	if (!nightly.includes('upload-artifact')) fail('nightly.yml: artifacts not retained');
	if (!coverage?.platform || !coverage.runner || !jobs.length || jobs.some((job) => job['runs-on'] !== coverage.runner)) {
		fail('nightly.yml: runners differ from the platform declared for nightly coverage');
	} else ok(`nightly.yml uses ${coverage.runner} for ${coverage.platform}. macOS and Windows are outside the nightly runs`);
}

// 3. Release level: owner-gated dispatch only, dry-run artifacts, NO publication.
const release = read('release.yml');
if (release) {
	if (!release.includes('workflow_dispatch')) fail('release.yml: must be workflow_dispatch (human decision)');
	if (/^\s*push:|^\s*schedule:/m.test(release)) fail('release.yml: must NOT trigger on push/schedule');
	else ok('release.yml is owner-gated (dispatch only)');
	if (!release.includes('bun run package') || !release.includes('bun run smoke')) fail('release.yml: dry-run must build + smoke the final package');
	if (!release.includes('THIRD-PARTY.md')) fail('release.yml: license inventory check missing');
}

// 4. No registry publication ANYWHERE (owner gate).
let publicationClean = true;
for (const name of ['pr.yml', 'nightly.yml', 'release.yml']) {
	const t = read(name);
	if (!t) continue;
	if (/npm publish|twine upload|cargo publish|gem push|nuget push|apt-get.*publish/i.test(t)) {
		fail(`${name}: contains a registry publication step — publication is owner-gated`);
		publicationClean = false;
	}
}
if (publicationClean) ok('no automated registry publication in any workflow');

// 4b. The toolbox image is NOT published: every JOB that consumes it MUST
// build it first (fresh GitHub runners have no yampdf-toolbox image). Two
// reviewer findings: core-suite ran the qpdf fixtures without the image, and
// a file-level check hid nightly's bench job lacking it while tier1 built it.
// Consumers: worker-parity, PHP bindings, and every qpdf-oracle gate
// (fixtures / pdf-parity / planner-parity / parity bench).
function jobsOf(t: string): Array<[string, string]> {
	const jobs: Array<[string, string]> = [];
	let inJobs = false, cur: string | null = null, buf: string[] = [];
	for (const line of t.split('\n')) {
		if (/^jobs:\s*$/.test(line)) { inJobs = true; continue; }
		if (!inJobs) continue;
		if (/^\S/.test(line)) break; // next top-level key ends the jobs map
		const m = /^  ([A-Za-z0-9_-]+):\s*$/.exec(line);
		if (m && m[1] !== undefined) { if (cur) jobs.push([cur, buf.join('\n')]); cur = m[1]; buf = []; }
		else if (cur) buf.push(line);
	}
	if (cur) jobs.push([cur, buf.join('\n')]);
	return jobs;
}

const RUST_ALL_TARGETS_COMMAND = 'cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml';
const RUST_CORE_TEST_COMMAND = 'cargo test --locked --profile ci-test --manifest-path product/yampdf/core/Cargo.toml -- --test-threads=1';
const RELEASE_PROFILE_CHECKS = ['bun run test:engine:status', 'bun run test:fixtures', 'bun run test:pdf'];

function rustAllTargetsProblems(job: string): string[] {
	const code = job.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n');
	const compileAt = code.indexOf(RUST_ALL_TARGETS_COMMAND);
	if (compileAt < 0) return [`core-suite never runs ${RUST_ALL_TARGETS_COMMAND}`];
	const firstCoreTest = code.indexOf(RUST_CORE_TEST_COMMAND);
	if (firstCoreTest < 0) return [`core-suite never runs ${RUST_CORE_TEST_COMMAND}`];
	if (compileAt > firstCoreTest) return ['core-suite runs cargo test before all-target compilation'];
	return RELEASE_PROFILE_CHECKS.filter((command) => !code.includes(`run: ${command}`))
		.map((command) => `core-suite never runs release-profile check ${command}`);
}

const prCoreJob = pr ? jobsOf(pr).find(([name]) => name === 'core-suite')?.[1] ?? null : null;
if (!prCoreJob) {
	fail('pr.yml is missing core-suite for the all-target compile gate');
} else {
	const problems = rustAllTargetsProblems(prCoreJob);
	for (const problem of problems) fail(`pr.yml ${problem}`);
	if (problems.length === 0) ok('pr.yml compiles every Rust target before core tests');
	const mutationProblems = rustAllTargetsProblems(prCoreJob.replaceAll(RUST_ALL_TARGETS_COMMAND, ''));
	if (mutationProblems.length === 0) fail('workflow audit self-probe: accepted core-suite without all-target compilation');
	else ok('workflow audit rejects a core-suite missing all-target compilation');
	const withoutParity = rustAllTargetsProblems(prCoreJob.replace('run: bun run test:pdf', 'run: echo skipped'));
	if (withoutParity.length === 0) fail('workflow audit self-probe: accepted core-suite without release-profile PDF parity');
}

function indentOf(line: string): number {
	return line.match(/^ */)?.[0].length ?? 0;
}

function stepsOf(job: string): string[] {
	const lines = job.split('\n');
	const stepsAt = lines.findIndex((line) => /^\s+steps:\s*$/.test(line));
	if (stepsAt < 0) return [];
	const stepsIndent = indentOf(lines[stepsAt] ?? '');
	const stepIndent = stepsIndent + 2;
	const steps: string[] = [];
	let current: string[] | null = null;
	for (const line of lines.slice(stepsAt + 1)) {
		if (line.trim() === '') {
			if (current) current.push(line);
			continue;
		}
		const indent = indentOf(line);
		if (indent <= stepsIndent) break;
		if (indent === stepIndent && /^\s*-\s+/.test(line)) {
			if (current) steps.push(current.join('\n'));
			current = [line];
		} else if (current) {
			current.push(line);
		}
	}
	if (current) steps.push(current.join('\n'));
	return steps;
}

function shellCommands(lines: string[]): string[] {
	const commands: string[] = [];
	let pending = '';
	for (const line of lines) {
		const trimmed = line.trim();
		if (trimmed === '' || trimmed.startsWith('#')) continue;
		const continued = /\\\s*$/.test(trimmed);
		const fragment = trimmed.replace(/\\\s*$/, '').trim();
		pending = pending === '' ? fragment : `${pending} ${fragment}`;
		if (!continued) {
			commands.push(pending);
			pending = '';
		}
	}
	if (pending !== '') commands.push(pending);
	return commands;
}

function runCommandsOf(step: string): string[] {
	const lines = step.split('\n');
	const commands: string[] = [];
	for (let index = 0; index < lines.length; index++) {
		const line = lines[index] ?? '';
		const match = /^(\s*)(?:-\s*)?run:\s*(.*)$/.exec(line);
		if (!match) continue;
		const value = match[2]?.trim() ?? '';
		if (!/^[|>]/.test(value)) {
			if (value !== '') commands.push(...shellCommands([value]));
			continue;
		}
		const runIndent = match[1]?.length ?? 0;
		const body: string[] = [];
		let next = index + 1;
		for (; next < lines.length; next++) {
			const bodyLine = lines[next] ?? '';
			if (bodyLine.trim() !== '' && indentOf(bodyLine) <= runIndent) break;
			body.push(bodyLine);
		}
		if (value.startsWith('>')) {
			const folded = body.map((bodyLine) => bodyLine.trim()).filter((bodyLine) => bodyLine !== '' && !bodyLine.startsWith('#')).join(' ');
			if (folded !== '') commands.push(folded);
		} else {
			commands.push(...shellCommands(body));
		}
		index = next - 1;
	}
	return commands;
}

function withBlockOf(step: string): string | null {
	const lines = step.split('\n');
	const withAt = lines.findIndex((line) => /^\s+with:\s*$/.test(line));
	if (withAt < 0) return null;
	const withIndent = indentOf(lines[withAt] ?? '');
	const body: string[] = [];
	for (const line of lines.slice(withAt + 1)) {
		if (line.trim() !== '' && indentOf(line) <= withIndent) break;
		body.push(line);
	}
	return body.join('\n');
}

const RELEASE_ENGINE_SUITE = /tools\/scripts\/release\/engine\/tests(?:\/|\b)/;
const releaseEngineActionPath = '.github/actions/release-engine-checks';
const RELEASE_ENGINE_GATE_COMMAND = /^bun test tools\/scripts\/release\/engine\/tests\/ --timeout [1-9]\d*(?: --parallel=[1-9]\d*)?$/;

interface ReleaseGateStep {
	uses?: string;
	run?: string;
	shell?: string;
	if?: unknown;
	'continue-on-error'?: unknown;
	with?: Record<string, unknown>;
}

interface ReleaseGateJob {
	steps?: readonly ReleaseGateStep[];
	needs?: readonly string[];
	if?: unknown;
	'continue-on-error'?: unknown;
}

interface ReleaseGateAction {
	runs?: { using?: string; steps?: readonly ReleaseGateStep[] };
}

function usesReleaseEngineAction({ uses }: ReleaseGateStep): boolean {
	return Boolean(uses && (uses.startsWith('./') || uses.startsWith('$/'))
		&& posix.normalize(uses.slice(2)).replace(/\/$/, '') === releaseEngineActionPath);
}

function releaseEngineGateProblems(
	action: ReleaseGateAction,
	jobs: Record<string, ReleaseGateJob>,
	callerCount: number,
): string[] {
	const problems: string[] = [];
	const actionSteps = action.runs?.steps ?? [];
	const command = actionSteps[0];
	if (action.runs?.using !== 'composite' || actionSteps.length !== 1 || !command
		|| command.shell !== 'bash' || !RELEASE_ENGINE_GATE_COMMAND.test(command.run ?? '')
		|| Object.keys(command).some((key) => !['name', 'run', 'shell'].includes(key))) {
		problems.push('Release Engine action must run the complete suite in one unconditional Bash step');
	}
	const gate = jobs.gate;
	const gateSteps = gate?.steps ?? [];
	const call = gateSteps.findIndex(usesReleaseEngineAction);
	const checkout = gateSteps.slice(0, Math.max(call, 0)).reverse().find(({ uses }) => uses?.startsWith('actions/checkout@'));
	const checkoutOverride = ['ref', 'repository', 'path'].some((key) => Object.hasOwn(checkout?.with ?? {}, key));
	if (callerCount !== 1 || call < 0 || !gate || gate.if !== undefined || gate['continue-on-error'] !== undefined
		|| gateSteps[call]?.if !== undefined || gateSteps[call]?.['continue-on-error'] !== undefined
		|| !checkout || checkoutOverride || checkout.if !== undefined || checkout['continue-on-error'] !== undefined
		|| !jobs.ci?.needs?.includes('gate')) {
		problems.push('Release Engine action must run once after exact checkout in the unconditional gate required by ci');
	}
	return problems;
}

function releaseEngineJobProblems(job: string, compositeCommand?: string): string[] {
	const steps = stepsOf(job);
	const releaseCommands = compositeCommand ? [compositeCommand] : [];
	for (const step of steps) {
		for (const command of runCommandsOf(step)) {
			for (const executable of command.split(/\s*(?:&&|\|\||;|\|)\s*/)) {
				if (RELEASE_ENGINE_SUITE.test(executable)) releaseCommands.push(executable);
			}
		}
	}
	if (releaseCommands.length === 0) return [];

	const problems: string[] = [];
	const checkoutSteps = steps.filter((step) => /^\s*(?:-\s*)?uses:\s*actions\/checkout@[^\s]+/m.test(step));
	if (checkoutSteps.length === 0) {
		problems.push('runs the Release Engine suite but has no actions/checkout step');
	}
	for (const checkout of checkoutSteps) {
		const withBlock = withBlockOf(checkout);
		if (!withBlock || !/^\s*fetch-depth:\s*['"]?0['"]?\s*(?:#.*)?$/m.test(withBlock)) {
			problems.push('the Release Engine checkout must declare fetch-depth: 0 in its own with block');
		}
		if (!withBlock || !/^\s*fetch-tags:\s*['"]?true['"]?\s*(?:#.*)?$/im.test(withBlock)) {
			problems.push('the Release Engine checkout must declare fetch-tags: true in its own with block');
		}
	}
	for (const command of releaseCommands) {
		const timeouts = [...command.matchAll(/(?:^|\s)--timeout(?:=|\s+)(\d+)\b/g)];
		const last = timeouts[timeouts.length - 1]?.[1];
		if (last === undefined || !Number.isSafeInteger(Number(last)) || Number(last) < 60000) {
			problems.push(`Release Engine command has no valid numeric timeout of at least 60000 ms: ${command}`);
		}
	}
	return problems;
}

function syntheticReleaseWorkflow(checkout: string[], command: string): string {
	return [
		'jobs:',
		'  release-probe:',
		'    runs-on: ubuntu-latest',
		'    steps:',
		'      - uses: actions/checkout@v7',
		'        with:',
		...checkout.map((line) => `          ${line}`),
		'      - name: Release Engine',
		`        run: ${command}`,
	].join('\n');
}

function syntheticReleaseProblems(workflow: string): string[] {
	const job = jobsOf(workflow)[0]?.[1];
	return job === undefined ? ['synthetic job was not parsed'] : releaseEngineJobProblems(job);
}

const releaseGateAction = Bun.YAML.parse(readFileSync(join(ROOT, releaseEngineActionPath, 'action.yml'), 'utf8')) as ReleaseGateAction;
const releaseGateJobs = pr ? (Bun.YAML.parse(pr) as { jobs: Record<string, ReleaseGateJob> }).jobs : {};
let releaseGateCallerCount = 0;
for (const filename of new Bun.Glob('.github/{workflows,actions}/**/*.{yml,yaml}').scanSync({ cwd: ROOT, onlyFiles: true })) {
	const definition = Bun.YAML.parse(readFileSync(join(ROOT, filename), 'utf8')) as
		| (ReleaseGateAction & { jobs?: Record<string, ReleaseGateJob> })
		| undefined;
	const jobs = Object.values(definition?.jobs ?? {});
	releaseGateCallerCount += jobs.flatMap(({ steps }) => steps ?? []).filter(usesReleaseEngineAction).length;
	releaseGateCallerCount += (definition?.runs?.steps ?? []).filter(usesReleaseEngineAction).length;
}
const releaseGateProblems = releaseEngineGateProblems(releaseGateAction, releaseGateJobs, releaseGateCallerCount);
for (const problem of releaseGateProblems) fail(problem);
if (!releaseGateProblems.length) ok('Release Engine composite is confined to the mandatory gate');

const releaseGateFixture = {
	gate: { steps: [{ uses: 'actions/checkout@v7' }, { uses: `./${releaseEngineActionPath}` }] },
	ci: { needs: ['gate'] },
};
if (!releaseEngineGateProblems(releaseGateAction, releaseGateFixture, 2).length
	|| !releaseEngineGateProblems(releaseGateAction, {
		...releaseGateFixture, gate: { ...releaseGateFixture.gate, if: false },
	}, 1).length
	|| !releaseEngineGateProblems(releaseGateAction, {
		...releaseGateFixture,
		gate: { steps: [{ uses: 'actions/checkout@v7', with: { ref: 'main' } }, releaseGateFixture.gate.steps[1]!] },
	}, 1).length
	|| !releaseEngineGateProblems({
		runs: { using: 'composite', steps: [{ shell: 'bash', run: 'bun test tools/scripts/release/engine/tests/ --timeout 60000 --test-name-pattern partial' }] },
	}, releaseGateFixture, 1).length) {
	fail('workflow audit self-probe: an altered Release Engine action or caller was accepted');
} else ok('workflow audit rejects duplicate or conditional callers, overridden checkout, and partial Release Engine tests');

for (const name of ['pr.yml', 'nightly.yml', 'release.yml']) {
	const workflow = read(name);
	if (!workflow) continue;
	for (const [job, body] of jobsOf(workflow)) {
		const compositeCommand = name === 'pr.yml' && job === 'gate' ? releaseGateAction.runs?.steps?.[0]?.run : undefined;
		for (const problem of releaseEngineJobProblems(body, compositeCommand)) {
			fail(`${name} job '${job}': ${problem}`);
		}
	}
}

const shallowReleaseProblems = syntheticReleaseProblems(syntheticReleaseWorkflow(
	['fetch-depth: 1'],
	'bun test tools/scripts/release/engine/tests/ --timeout 60000',
));
if (!shallowReleaseProblems.some((problem) => problem.includes('fetch-depth')) || !shallowReleaseProblems.some((problem) => problem.includes('fetch-tags'))) {
	fail('workflow audit self-probe: a shallow, tagless Release Engine checkout was accepted');
} else ok('workflow audit rejects a shallow, tagless Release Engine checkout');

const unboundedReleaseProblems = syntheticReleaseProblems(syntheticReleaseWorkflow(
	['fetch-depth: 0', 'fetch-tags: true'],
	'bun test tools/scripts/release/engine/tests/',
));
if (!unboundedReleaseProblems.some((problem) => problem.includes('timeout'))) {
	fail('workflow audit self-probe: a Release Engine command without a timeout was accepted');
} else ok('workflow audit rejects a Release Engine command without a timeout');

const validReleaseProblems = syntheticReleaseProblems(syntheticReleaseWorkflow(
	['fetch-depth: 0', 'fetch-tags: true'],
	'bun test tools/scripts/release/engine/tests/ --timeout 60000',
));
if (validReleaseProblems.length !== 0) {
	fail(`workflow audit self-probe: a correct Release Engine job was rejected (${validReleaseProblems.join('; ')})`);
} else ok('workflow audit accepts a correctly configured Release Engine job');

const NEEDS_TOOLBOX = /test:worker|worker-parity|php (?:product\/yampdf\/)?bindings\/php|test:fixtures|test:pdf|test:planner|test:parity|fixtures\.script|pdf-parity|planner-parity|parity\.script|yampdf-toolbox/i;
const PREVIEW_TOOLBOX_TESTS = /^bun test apps\/preview\/tests(?:\/[^\s]*)?(?:\s|$)/;
const TOOLBOX_BUILD = /^bun run toolbox build$/;

function previewToolboxProblem(workflow: string): string | null {
	const job = jobsOf(workflow).find(([name]) => name === 'preview-suite')?.[1] ?? '';
	let ready = false;
	for (const step of stepsOf(job)) {
		const commands = runCommandsOf(step);
		if (!ready && commands.some((command) => PREVIEW_TOOLBOX_TESTS.test(command))) {
			return "pr.yml job 'preview-suite': run bun run toolbox build in an earlier step before preview tests";
		}
		if (!/^\s*if:/m.test(step) && !/^\s*continue-on-error:/m.test(step)
			&& (commands.some((command) => TOOLBOX_BUILD.test(command)) || step.includes(`uses: ${toolboxAction}\n`))) {
			ready = true;
		}
	}
	return null;
}

if (pr) {
	const problem = previewToolboxProblem(pr);
	if (problem) fail(problem);
	else ok('pr.yml preview-suite builds the toolbox before projection tests');

	const withoutBuild = pr.replace(/^\s*run: bun run toolbox build\s*$/gm, '').replaceAll(`uses: ${toolboxAction}`, '');
	if (!previewToolboxProblem(withoutBuild)?.includes("job 'preview-suite'")) {
		fail('workflow audit self-probe: preview-suite accepted projection tests without a toolbox build');
	} else ok('workflow audit rejects preview-suite without its toolbox build');
}

for (const name of ['pr.yml', 'nightly.yml', 'release.yml']) {
	const t = read(name);
	if (!t) continue;
	for (const [job, body] of jobsOf(t)) {
		// Comments are not commands: judge only executable/config lines.
		const code = body.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
		if (NEEDS_TOOLBOX.test(code) && !/bun run toolbox build/.test(code) && !code.includes(`uses: ${toolboxAction}`)) {
			fail(`${name} job '${job}': consumes the toolbox (PHP/worker-parity/qpdf oracle) but never builds the image — a fresh runner would fail`);
		}
	}
}
ok('every toolbox-consuming JOB builds the image first');

const windowsCacheAcl = read('../actions/verify-native-windows-cache/action.yml');
if (windowsCacheAcl) {
	const { runs } = Bun.YAML.parse(windowsCacheAcl) as {
		runs?: { using?: string; steps?: Array<{ shell?: string; run?: string; if?: string; 'continue-on-error'?: boolean | string }> };
	};
	const step = runs?.steps?.[0];
	if (runs?.using !== 'composite' || runs.steps?.length !== 1 || step?.shell !== 'pwsh' || step.if
		|| step['continue-on-error'] || !step.run?.includes('io::user_cache_service::tests::native_windows_acl_refuses_other_user_write_access -- --exact')
		|| !step.run.includes('exit $LASTEXITCODE') || !step.run.includes("'1 passed; 0 failed'")) {
		fail('the shared Windows cache ACL action must require the exact test to execute once and pass');
	}
}

const nativeConsumer = read('native-consumer.yml');
if (nativeConsumer) {
	const matrixTargets = NATIVE_CONSUMER_PLATFORMS.filter(({ target }) => target !== 'windows-x64')
		.every(({ target }) => nativeConsumer.includes(`runtime_target: ${target}`));
	const installEnv = /name: Install one SDK and provision the matching worker[\s\S]*?YAMPDF_EXPECTED_TARGET: \$\{\{ matrix\.runtime_target \}\}[\s\S]*?YAMPDF_NO_SANDBOX: \$\{\{ matrix\.no_sandbox \}\}/.test(nativeConsumer);
	const windowsEnv = /name: Install one SDK and provision the matching worker[\s\S]*?YAMPDF_EXPECTED_TARGET: windows-x64[\s\S]*?YAMPDF_NO_SANDBOX: '0'/.test(nativeConsumer);
	const paths = nativeConsumerPaths(nativeConsumer);
	const workflow = Bun.YAML.parse(nativeConsumer) as {
		jobs?: Record<string, { steps?: Array<{ name?: string; uses?: string; if?: string; 'continue-on-error'?: boolean | string }> }>;
	};
	const steps = workflow.jobs?.['windows-renderer']?.steps ?? [];
	const provision = steps.findIndex(({ name }) => name === 'Provision and verify the pinned browser');
	const aclStep = steps[provision + 1];
	if (provision < 0 || aclStep?.uses !== windowsCacheAclAction || aclStep.if || aclStep['continue-on-error']
		|| !nativeConsumer.includes("      - '.github/actions/verify-native-windows-cache/action.yml'")
		|| !matchesNativeConsumerPath('product/yampdf/core/src/io/user_cache_service.rs', paths)) {
		fail('native-consumer.yml: the Windows job must verify the shared cache ACL immediately after provisioning');
	}
	const triggers = ['product/yampdf/core/toolchain/dart-sass.json', 'product/yampdf/core/src/styles/styles_service.rs',
		'product/yampdf/core/src/io/verified_download_service.rs', 'product/yampdf/bindings/ts/src/client.service.ts',
		'libs/app-shell/preview-chrome.component.tsx', 'apps/preview/tests/design.spec.ts', 'assets/languages/python.svg', 'bun.lock']
		.every((path) => matchesNativeConsumerPath(path, paths));
	const exactReceipts = (nativeConsumer.match(/name: Record exact native consumer proof/gu) ?? []).length === 2
		&& nativeConsumer.includes('java-installed.log') && nativeConsumer.includes('java-environment.log')
		&& (nativeConsumer.match(/consumer-\$\{\{ github.sha \}\}-\$\{\{ github.run_attempt \}\}/gu) ?? []).length === 2;
	if (!matrixTargets || !installEnv || !windowsEnv || !triggers || !exactReceipts) fail('native-consumer.yml: install-step platform environment or Sass, proxy and language icon trigger contract is incomplete');
	else ok('native-consumer.yml preserves per-platform install environment and Sass, proxy and language icon trigger coverage');
}

const registryCandidate = read('registry-candidate.yml');
if (registryCandidate) {
	const stage = new Map(jobsOf(registryCandidate)).get('stage-candidate') ?? '';
	const workflow = Bun.YAML.parse(registryCandidate) as {
		jobs?: Record<string, { steps?: Array<{
			id?: string; uses?: string; run?: string; if?: string; env?: Record<string, string>;
			with?: Record<string, string>; 'working-directory'?: string;
			'continue-on-error'?: boolean | string;
		}> }>;
	};
	const steps = workflow.jobs?.['stage-candidate']?.steps ?? [];
	const provenance = steps.findIndex(({ id }) => id === 'provenance');
	const tooling = steps.findIndex(({ id }) => id === 'tooling');
	const nativeSetup = steps.findIndex(({ uses }) => uses?.startsWith('actions/setup-node@'));
	const rustSetup = steps.findIndex(({ uses }) => uses?.startsWith('dtolnay/rust-toolchain@'));
	const source = steps.findIndex(({ id }) => id === 'source');
	const cachedToolbox = steps.findIndex(({ uses }) => uses === toolboxAction);
	const coldToolbox = steps.findIndex(({ run }) => run === 'bun run toolbox build');
	const build = steps.findIndex(({ env }) => env?.CANDIDATE_PATH !== undefined);
	const manualRoute = "${{ github.event_name == 'workflow_dispatch' && inputs.release_orchestrated != true && github.workflow_ref == format('{0}/.github/workflows/registry-candidate.yml@{1}', github.repository, github.ref) }}";
	if (source <= tooling || cachedToolbox <= source || coldToolbox <= source || build <= Math.max(cachedToolbox, coldToolbox)
		|| steps[source]?.if || steps[source]?.['continue-on-error']
		|| steps[source]?.env?.CANDIDATE_COMMIT !== '${{ steps.provenance.outputs.commit }}'
		|| steps[source]?.env?.MANUAL_CACHE !== manualRoute
		|| !steps[source]?.run?.includes('git -C "$candidate" checkout --detach "$CANDIDATE_COMMIT"')
		|| steps[cachedToolbox]?.if !== "steps.source.outputs.manual_cache == 'true'"
		|| steps[cachedToolbox]?.with?.['cache-mode'] !== 'read'
		|| steps[cachedToolbox]?.with?.['source-prefix'] !== '.cache/yampdf/registry-source/'
		|| steps[coldToolbox]?.if !== "steps.source.outputs.manual_cache != 'true'"
		|| steps[coldToolbox]?.['working-directory'] !== '${{ steps.source.outputs.path }}'
		|| steps[build]?.env?.CANDIDATE_PATH !== '${{ steps.source.outputs.path }}') {
		fail('registry-candidate.yml: build the exact candidate toolbox and confine layer restoration to manual read-only staging');
	} else ok('registry-candidate.yml uses read-only toolbox layers for direct dispatch and a cold build for workflow calls');
	const readiness = steps.findIndex(step => step.id === 'python-worker-release');
	if (readiness <= Math.max(cachedToolbox, coldToolbox) || readiness >= build
		|| steps[readiness]?.if !== "steps.tooling.outputs.python_worker_release == 'true'"
		|| steps[readiness]?.['continue-on-error']
		|| steps[readiness]?.env?.WORKER_WAIT_STARTED_MS !== '${{ steps.tooling.outputs.worker_wait_started_ms }}'
		|| steps[readiness]?.env?.CERTIFIED_COMMIT !== '${{ steps.provenance.outputs.commit }}'
		|| !steps[readiness]?.run?.includes('worker-release-readiness.service.ts "$CERTIFIED_COMMIT"')
		|| steps[build]?.env?.PYTHON_WORKER_TAG !== '${{ steps.python-worker-release.outputs.tag }}') {
		fail('registry-candidate.yml: verify Python workers after toolbox preparation and before packaging within the original polling budget');
	}
	const preflight = steps[tooling];
	const requiredPreflight = [
		'echo "worker_wait_started_ms=$(date +%s%3N)" >> "$GITHUB_OUTPUT"',
		`commit=$(jq -er '.commit' "$provenance")`,
		`component=$(jq -er '.component' "$provenance")`,
		'required=(package.json bun.lock tools/scripts/package/registry-candidate.script.ts)',
		'if [[ "$component" == python ]] && git cat-file -e "$commit:product/yampdf/bindings/python/src/yampdf/worker_assets.py"',
		'if [[ "$python_worker_release" != true ]]; then\n  required+=(product/yampdf/core/Cargo.toml)',
		'ts) required+=(tools/scripts/package/prepare-npm-candidate.script.ts) ;;',
		'java) required+=(product/yampdf/bindings/java/pom.xml) ;;',
		'for path in "${required[@]}"; do',
		'if ! git cat-file -e "$commit:$path" 2>/dev/null || [[ "$(git cat-file -t "$commit:$path")" != blob ]]; then',
		'echo "python_worker_release=$python_worker_release" >> "$GITHUB_OUTPUT"',
	];
	if (provenance < 0 || tooling <= provenance || nativeSetup <= tooling || rustSetup <= tooling || build <= tooling
		|| preflight?.if || preflight?.['continue-on-error']
		|| requiredPreflight.some((line) => !preflight?.run?.includes(line))
		|| steps[build]?.env?.PYTHON_WORKER_RELEASE !== '${{ steps.tooling.outputs.python_worker_release }}'
		|| !steps[build]?.run?.includes('python_worker_release="$PYTHON_WORKER_RELEASE"')) {
		fail('registry-candidate.yml: check exact component build entry points at the verified commit before provisioning tools or dependencies');
	} else ok('registry-candidate.yml preflights exact historical tooling and shares the selected Python build path');
	const buildCommands = steps[build]?.run ?? '';
	const workerDownload = buildCommands.indexOf(`gh release download "$tag" --dir "$worker_inputs" --pattern 'worker-assets.json' --pattern 'yampdf-worker-*'`);
	const engineOptIn = buildCommands.indexOf('if [[ -n "$NPM_ENGINE_ARTIFACT" ]]; then');
	const enginePreparation = buildCommands.indexOf('bun tools/scripts/package/prepare-preview-npm-candidate.script.ts');
	const coldPreparation = buildCommands.indexOf('bun tools/scripts/package/prepare-npm-candidate.script.ts');
	const candidateVerification = buildCommands.indexOf('"--verify-component=$component"');
	const engineDownload = steps.findIndex(step => step.with?.name === '${{ inputs.npm_engine_artifact }}');
	const nativePreparation = workerDownload >= 0 && workerDownload < engineOptIn && engineOptIn < enginePreparation
		&& enginePreparation < coldPreparation && coldPreparation < candidateVerification
		&& buildCommands.includes('test "$commit" = "$GITHUB_SHA"')
		&& buildCommands.includes('test "$tag" = "$NPM_PROJECT_TAG"')
		&& engineDownload > source && engineDownload < build
		&& steps[engineDownload]?.uses === 'actions/download-artifact@v8'
		&& steps[engineDownload]?.if === "inputs.npm_engine_artifact != ''"
		&& steps[engineDownload]?.with?.path === '${{ runner.temp }}/npm-engine-manager'
		&& !steps[engineDownload]?.with?.['run-id'] && !steps[engineDownload]?.with?.['github-token'];
	const dependencySeed = /docker run "\$\{docker_args\[@\]\}" yampdf-toolbox bash -euc '\s+if \[\[ "\$1" != ts \]\]; then\s+bun install --frozen-lockfile\s+fi[\s\S]*?' seed "\$component" "\$python_worker_release"\s+git -C "\$candidate" diff --quiet HEAD --/.exec(stage);
	if (!dependencySeed || dependencySeed.index >= stage.indexOf('--network none')) {
		fail('registry-candidate.yml: seed the frozen candidate workspace before offline packaging or receipt verification');
	} else ok('registry-candidate.yml seeds frozen workspace dependencies in the exact checkout before offline candidate verification');
	const offlineVerification = /docker run "\$\{docker_args\[@\]\}" --network none yampdf-toolbox[^\n]*\n\s*bun tools\/scripts\/package\/registry-candidate\.script\.ts "--verify-component=\$component"/.test(stage);
	if (!nativePreparation || !offlineVerification) {
		fail('registry-candidate.yml: prepare npm with verified release workers on the native runner and verify receipts offline');
	} else ok('registry-candidate.yml keeps native npm preparation and offline receipt verification');
}

const npmPublisher = read('publish-npm.yml');
const packagedPreview = read('preview-sdk-proof.yml');
if (npmPublisher && packagedPreview) {
	type Job = {
		needs?: readonly string[] | string;
		uses?: string; if?: string;
		with?: Record<string, string>; permissions?: Record<string, string>;
	};
	const { jobs } = Bun.YAML.parse(npmPublisher) as { jobs: Record<string, Job> };
	const proof = jobs['packaged-preview-proof'];
	const publisher = jobs['publish-npm'];
	const admission = jobs['admitted-candidate'];
	const recovery = jobs['recover-candidate'];
	const { permissions } = Bun.YAML.parse(packagedPreview) as { permissions: Record<string, string> };
	const usesExactCandidate = proof?.uses === './.github/workflows/preview-sdk-proof.yml'
		&& proof.needs === 'admitted-candidate' && admission?.needs?.includes('registry-candidate')
		&& admission.needs.includes('recover-candidate')
		&& jobs['registry-candidate']?.needs?.includes('attach-worker-assets')
		&& proof.with?.npm_candidate_artifact === '${{ needs.admitted-candidate.outputs.artifact_name }}';
	const readOnly = [permissions, proof?.permissions].every((grants) => grants
		&& Object.values(grants).every((grant) => grant === 'read'));
	if (!usesExactCandidate || !readOnly || recovery?.permissions
		|| !recovery?.if?.includes("github.ref == 'refs/heads/main' && inputs.recover_unpublished")
		|| !publisher?.needs?.includes('packaged-preview-proof')
		|| !publisher.if?.includes("needs.packaged-preview-proof.result == 'success'")) {
		fail('publish-npm.yml: require a read-only packaged Preview proof using the exact candidate before publishing');
	} else ok('publish-npm.yml gates registry writes on the packaged Preview proof of the same candidate');
}

const dormantPublisherFailures = auditRegistryRehearsalWorkflows(Object.fromEntries(
	rehearsalWorkflowNames.map(name => [name, read(name) ?? '']),
));
if (dormantPublisherFailures.length) dormantPublisherFailures.forEach(fail);
else ok('dormant publisher workflows reuse exact candidates with read-only authority and offline rehearsal');

// 5. The monolithic validate.yml is retired.
if (existsSync(join(WF, 'validate.yml'))) fail('validate.yml still present — the tiered set replaces it (duplicate heavy PR suite)');
else ok('monolithic validate.yml retired');

console.log(failures === 0 ? 'CI WORKFLOWS AUDIT PASS' : `CI WORKFLOWS AUDIT: ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
