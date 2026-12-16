import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const workflow = Bun.YAML.parse(readFileSync(
	new URL('../../../.github/workflows/preview-sdk-proof.yml', import.meta.url), 'utf8',
)) as { jobs: { 'package-execution': { steps: { name?: string; run?: string }[] } } };

const steps = workflow.jobs['package-execution'].steps;
const prepare = steps.find(({ name }) => name === 'Prepare and install SDKs from the certified release tree')?.run;

test('the packaged Preview workflow has valid Bash in every runnable step', () => {
	const runnable = steps.filter((step) => typeof step.run === 'string');
	expect(runnable.length).toBeGreaterThan(0);
	for (const { name, run } of runnable) {
		const input = run!.replace(/\$\{\{[\s\S]*?\}\}/gu, 'action-value');
		const syntax = Bun.spawnSync(['bash', '-n'], { stdin: Buffer.from(input) });
		expect(syntax.exitCode, `${name}: ${syntax.stderr.toString()}`).toBe(0);
	}
});

// The real preparation block runs against private paths and executes the real
// child Bash program. Stubs stand in for Git, package tooling, and Docker.
const stubs = String.raw`
git() { :; }
cargo() { [[ "$1" == fetch ]]; }
bun() {
	case "$*" in
		*"--verify-component="*|*"--prepare-component="*)
			[[ "$YAMPDF_RELEASE_WORKER_DIR" == /release-workers ]]
			[[ "$PROOF_DOCKER_NETWORK" == none ]]
			printf '%s\n' "$2"
			;;
	esac
}
export -f cargo bun
docker() {
	[[ "$1" == run ]]
	local worker_environment= worker_mount= network=
	while [[ "$1" != yampdf-toolbox ]]; do
		case "$1" in
			YAMPDF_RELEASE_WORKER_DIR=/release-workers) worker_environment=true ;;
			"$RUNNER_TEMP/yampdf-proof-workers:/release-workers:ro") worker_mount=true ;;
			--network) shift; network=$1 ;;
		esac
		shift
	done
	shift
	if [[ "$network" == none ]]; then
		[[ "$worker_environment" == true && "$worker_mount" == true ]]
		PROOF_DOCKER_NETWORK=none YAMPDF_RELEASE_WORKER_DIR=/release-workers "$@"
	else
		[[ -z "$worker_environment" && -z "$worker_mount" ]]
		"$@"
	fi
}
`;

for (const dotnet of [false, true]) {
	test(`offline preparation receives certified worker inputs (.NET enabled: ${dotnet})`, () => {
		expect(prepare).toBeDefined();
		const scratch = mkdtempSync(join(tmpdir(), 'yampdf preview proof '));
		try {
			const workspace = join(scratch, 'workspace');
			const capability = join(scratch, 'yampdf-proof-source/product/yampdf/bindings/dotnet');
			mkdirSync(workspace);
			mkdirSync(capability, { recursive: true });
			writeFileSync(join(capability, 'capability.json'), JSON.stringify({
				languages: [{ sdkExecution: { runtime: dotnet ? 'dotnet' : 'unsupported' } }],
			}));
			const result = Bun.spawnSync(['bash', '-euc', `${stubs}\n${prepare}`], {
				cwd: workspace,
				env: {
					PATH: process.env.PATH,
					PROJECT_COMMIT: 'synthetic-revision',
					GITHUB_WORKSPACE: workspace,
					RUNNER_TEMP: scratch,
					NPM_CANDIDATE_ARTIFACT: '',
				},
			});
			expect(result.exitCode, result.stderr.toString()).toBe(0);
			expect(result.stdout.toString().trim().split('\n')).toEqual([
				'--verify-component=ts',
				'--prepare-component=python',
				'--prepare-component=php',
				...(dotnet ? ['--prepare-component=dotnet'] : []),
			]);
		} finally {
			rmSync(scratch, { recursive: true, force: true });
		}
	});
}

const runProof = steps.find(({ name }) => name === 'Run selected SDK Preview and browser proofs')?.run;
const fakeBun = `#!/usr/bin/env bash
set -eu
if [[ "$1" == test ]]; then
  [[ -z "\${GH_TOKEN+x}" ]]
  for argument; do
    case "$argument" in
      --reporter-outfile=*) printf '%s\\n' sample-junit > "\${argument#*=}" ;;
    esac
  done
  printf '%s\\n' test-output
  exit "$TEST_STATUS"
fi
shift
while (( $# )); do
  if [[ "$1" == --record-junit ]]; then
    [[ -z "\${GH_TOKEN+x}" ]]
    [[ -f "$2" ]]
    printf '%s\\n' "$2" > "$RUNNER_TEMP/recorded-junit-path"
    exit 0
  fi
  shift
done
`;

test.each([0, 7])('the packaged step forwards JUnit only after bun test exits zero (status %i)', (status) => {
	expect(runProof).toBeDefined();
	const scratch = mkdtempSync(join(tmpdir(), 'yampdf preview junit '));
	try {
		const fakeBin = join(scratch, 'bin');
		mkdirSync(fakeBin);
		writeFileSync(join(fakeBin, 'bun'), fakeBun, { mode: 0o755 });
		const result = Bun.spawnSync(['bash', '--noprofile', '--norc', '-eo', 'pipefail', '-c', runProof!], {
			cwd: scratch,
			env: {
				PATH: `${fakeBin}:${process.env.PATH}`,
				GITHUB_WORKSPACE: scratch,
				RUNNER_TEMP: scratch,
				PROJECT_COMMIT: 'synthetic-revision',
				PROJECT_TAG: 'v0.33.0-alpha.1',
				PROMOTION_PR: '42',
				GH_TOKEN: 'synthetic',
				TEST_STATUS: String(status),
			},
		});
		expect(result.exitCode, result.stderr.toString()).toBe(status);
		expect(readFileSync(join(scratch, 'preview-sdk-test.log'), 'utf8')).toBe('test-output\n');
		const recorded = join(scratch, 'recorded-junit-path');
		if (status === 0) {
			expect(readFileSync(recorded, 'utf8').trim()).toBe(join(scratch, 'preview-sdk-junit.xml'));
		} else {
			expect(() => readFileSync(recorded)).toThrow();
		}
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
});
