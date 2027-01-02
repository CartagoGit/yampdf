import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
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
git() {
	if [[ "$*" == *'rev-parse --verify HEAD' ]]; then
		if [[ "$2" == "$RUNNER_TEMP/yampdf-proof-source" ]]; then
			printf '%s\n' "$PROJECT_COMMIT"
		elif [[ -v WORKSPACE_COMMIT ]]; then
			printf '%s\n' "$WORKSPACE_COMMIT"
		fi
	fi
	if [[ "$*" == *' diff --quiet '* && -v DIRTY_SOURCE && "$DIRTY_SOURCE" == true ]]; then
		return 1
	fi
}
cargo() { [[ "$1" == fetch ]]; }
bun() {
	if [[ "$*" == "install --frozen-lockfile" && "$PWD" == "$RUNNER_TEMP/yampdf-proof-source" ]]; then
		[[ ! -v PROOF_DOCKER_NETWORK || "$PROOF_DOCKER_NETWORK" != none ]]
		mkdir -p "$PWD/node_modules"
		touch "$PWD/node_modules/workspace-seeded"
		printf '%s\n' 'candidate workspace installed' >> "$PREPARATION_TRACE"
		return 0
	fi
	if [[ "$*" == "run fetch-engine" ]]; then
		local kind=workspace cache="$PWD/.cache/yampdf/engine"
		if [[ "$PWD" == "$RUNNER_TEMP/yampdf-proof-source" ]]; then kind=candidate; fi
		mkdir -p "$cache/synthetic-browser"
		printf '%s\n' "$kind browser" > "$cache/synthetic-browser/browser"
		printf '%s\n' '{}' > "$cache/engine.lock.json"
		printf '%s\n' "$kind browser provisioned" >> "$PREPARATION_TRACE"
		return 0
	fi
	if [[ "$1" == */prepare-npm-candidate.script.ts || "$1" == */prepare-preview-npm-candidate.script.ts ]]; then
		[[ "$PWD" == "$RUNNER_TEMP/yampdf-proof-source" ]]
		if [[ "$1" == */prepare-preview-npm-candidate.script.ts ]]; then
			[[ "$#" == 2 ]]
			local binary="$PWD/product/yampdf/core/target/release/yampdf-engine"
			local sha
			sha=$(sha256sum -- "$binary" | cut -d ' ' -f 1)
			[[ "$2" == "--staged-engine-sha256=$sha" && -x "$binary" ]]
			printf '%s\n' 'verified staged engine' >> "$PREPARATION_TRACE"
		else
			[[ "$#" == 1 ]]
			if [[ -v PREPARATION_TRACE ]]; then printf '%s\n' 'cold npm engine preparation' >> "$PREPARATION_TRACE"; fi
		fi
		mkdir -p "$PWD/node_modules"
		touch "$PWD/node_modules/workspace-seeded"
		if [[ -v PREPARATION_TRACE ]]; then
			local cache="$PWD/.cache/yampdf/engine"
			mkdir -p "$cache/synthetic-browser"
			printf '%s\n' 'candidate browser' > "$cache/synthetic-browser/browser"
			printf '%s\n' '{}' > "$cache/engine.lock.json"
			printf '%s\n' 'candidate npm preparation' >> "$PREPARATION_TRACE"
		fi
		return 0
	fi
	if [[ "$1" == run && "$2" == fetch-engine && "$3" == verify ]]; then
		local cache="$PWD/.cache/yampdf/engine"
		local engine="$cache/synthetic-browser/browser"
		[[ ! -L "$cache" && -f "$cache/engine.lock.json" && -f "$engine" ]] || return 1
		jq -cn --arg path "$engine" '{ok:true,path:$path}'
		return 0
	fi
	case "$*" in
		*"--verify-component="*|*"--prepare-component="*)
			[[ "$YAMPDF_RELEASE_WORKER_DIR" == /release-workers ]]
			[[ "$PROOF_DOCKER_NETWORK" == none ]]
			[[ -f "$PWD/node_modules/workspace-seeded" ]]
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
		(cd "$RUNNER_TEMP/yampdf-proof-source" && PROOF_DOCKER_NETWORK=none YAMPDF_RELEASE_WORKER_DIR=/release-workers "$@")
	else
		[[ -z "$worker_environment" && -z "$worker_mount" ]]
		(cd "$RUNNER_TEMP/yampdf-proof-source" && "$@")
	fi
}
`;

for (const dotnet of [false, true]) {
	test(`offline preparation receives certified worker inputs (.NET enabled: ${dotnet})`, () => {
		expect(prepare).toBeDefined();
		const scratch = mkdtempSync(join(tmpdir(), 'yampdf preview proof '));
		try {
			const workspace = join(scratch, 'workspace');
			const sourceCache = join(scratch, 'yampdf-proof-source/.cache/yampdf/engine');
			const sourceEngine = join(sourceCache, 'synthetic-browser');
			const capability = join(scratch, 'yampdf-proof-source/product/yampdf/bindings/dotnet');
			mkdirSync(workspace);
			mkdirSync(sourceEngine, { recursive: true });
			writeFileSync(join(scratch, 'yampdf-proof-source/bun.lock'), '{}');
			writeFileSync(join(sourceEngine, 'browser'), 'synthetic verified browser bytes\n');
			const activation = JSON.stringify({ version: 'synthetic', binarySha256: 'synthetic' });
			writeFileSync(join(sourceCache, 'engine.lock.json'), activation);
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
					GITHUB_ENV: join(scratch, 'github-env'),
					NPM_CANDIDATE_ARTIFACT: '',
				},
			});
			expect(result.exitCode, result.stderr.toString()).toBe(0);
			const copiedCache = join(workspace, '.cache/yampdf/engine');
			const copiedEngine = join(copiedCache, 'synthetic-browser/browser');
			expect(readFileSync(copiedEngine, 'utf8')).toBe('synthetic verified browser bytes\n');
			expect(readFileSync(join(copiedCache, 'engine.lock.json'), 'utf8')).toBe(activation);
			expect(readFileSync(join(scratch, 'github-env'), 'utf8')).toContain(`YAMPDF_PROOF_ENGINE=${copiedEngine}`);
			const existing = Bun.spawnSync(['bash', '-euc', `${stubs}\n${prepare}`], {
				cwd: workspace,
				env: { PATH: process.env.PATH, PROJECT_COMMIT: 'synthetic-revision', GITHUB_WORKSPACE: workspace,
					RUNNER_TEMP: scratch, GITHUB_ENV: join(scratch, 'github-env-existing'), NPM_CANDIDATE_ARTIFACT: '' },
			});
			expect(existing.exitCode).not.toBe(0);
			expect(existing.stderr.toString()).toContain('Refusing to replace an existing Preview engine cache');
			rmSync(join(workspace, '.cache/yampdf/engine'), { recursive: true, force: true });
			symlinkSync(join(scratch, 'yampdf-proof-source/.cache/yampdf/engine'), join(workspace, '.cache/yampdf/engine'), 'dir');
			const symlink = Bun.spawnSync(['bash', '-euc', `${stubs}\n${prepare}`], {
				cwd: workspace,
				env: { PATH: process.env.PATH, PROJECT_COMMIT: 'synthetic-revision', GITHUB_WORKSPACE: workspace,
					RUNNER_TEMP: scratch, GITHUB_ENV: join(scratch, 'github-env-symlink'), NPM_CANDIDATE_ARTIFACT: '' },
			});
			expect(symlink.exitCode).not.toBe(0);
			expect(symlink.stderr.toString()).toContain('Refusing to replace an existing Preview engine cache');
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

for (const scenario of ['exact', 'historical', 'bad-checksum', 'occupied-source', 'dirty-source'] as const) {
	test(`packaged Preview npm candidate uses the right engine source (${scenario})`, () => {
		const scratch = mkdtempSync(join(tmpdir(), 'yampdf preview npm candidate '));
		try {
			const workspace = join(scratch, 'workspace');
			const source = join(scratch, 'yampdf-proof-source');
			const artifact = join(scratch, 'yampdf-preview-npm-candidate');
			const cachePath = '.cache/yampdf/engine';
			const trace = join(scratch, 'preparation-trace');
			mkdirSync(workspace);
			mkdirSync(join(source, 'releases'), { recursive: true });
			mkdirSync(artifact);
			writeFileSync(trace, '');
			writeFileSync(join(source, 'bun.lock'), '{}');
			writeFileSync(join(source, 'releases/state.json'), JSON.stringify({ versions: { ts: '0.1.0' } }));
			const archive = 'yampdf-0.1.0.tgz';
			const contents = { [archive]: 'synthetic tarball', 'receipt.json': '{}' };
			for (const [file, value] of Object.entries(contents)) writeFileSync(join(artifact, file), value);
			writeFileSync(join(artifact, 'SHA256SUMS'), Object.entries(contents).map(([file, value]) => {
				const hash = createHash('sha256').update(scenario === 'bad-checksum' ? 'other bytes' : value).digest('hex');
				return `${hash}  ${file}\n`;
			}).join(''));
			if (scenario === 'occupied-source') mkdirSync(join(source, cachePath), { recursive: true });
			const result = Bun.spawnSync(['bash', '-euc', `${stubs}\n${prepare}`], {
				cwd: workspace,
				env: { PATH: process.env.PATH, GITHUB_WORKSPACE: workspace, RUNNER_TEMP: scratch,
					GITHUB_ENV: join(scratch, 'github-env'), NPM_CANDIDATE_ARTIFACT: 'same-run',
					PROJECT_COMMIT: 'synthetic-revision', WORKSPACE_COMMIT: scenario === 'historical' ? 'newer-revision' : 'synthetic-revision',
					DIRTY_SOURCE: String(scenario === 'dirty-source'), PREPARATION_TRACE: trace },
			});
			if (scenario === 'dirty-source') {
				expect(result.exitCode).not.toBe(0);
				expect(result.stderr.toString()).toContain('changed the certified source tree');
				expect(result.stdout.toString()).not.toContain('--verify-component=ts');
				return;
			}
			if (scenario === 'bad-checksum' || scenario === 'occupied-source') {
				expect(result.exitCode).not.toBe(0);
				expect(readFileSync(trace, 'utf8')).toBe('');
				expect(result.stderr.toString()).toContain(scenario === 'bad-checksum' ? 'did NOT match' : 'existing candidate engine cache');
				return;
			}
			expect(result.exitCode, result.stderr.toString()).toBe(0);
			expect(readFileSync(trace, 'utf8').trim()).toBe(scenario === 'exact'
				? 'workspace browser provisioned\ncandidate workspace installed' : 'candidate workspace installed\ncandidate browser provisioned');
			for (const checkout of [workspace, source]) {
				expect(readFileSync(join(checkout, cachePath, 'synthetic-browser/browser'), 'utf8').trim())
					.toBe(scenario === 'exact' ? 'workspace browser' : 'candidate browser');
			}
			const stagedArchive = join(source, '.cache/yampdf/registry-candidates/synthetic-revision/ts', archive);
			expect(readFileSync(stagedArchive, 'utf8')).toBe(contents[archive]);
			expect(result.stdout.toString()).toContain('--verify-component=ts');
		} finally {
			rmSync(scratch, { recursive: true, force: true });
		}
	});
}

for (const scenario of ['exact', 'historical', 'missing', 'occupied', 'dirty'] as const) {
	test(`standalone packaged Preview reuses only a fresh exact engine (${scenario})`, () => {
		const scratch = mkdtempSync(join(tmpdir(), 'yampdf preview engine '));
		try {
			const workspace = join(scratch, 'workspace');
			const source = join(scratch, 'yampdf-proof-source');
			const engine = 'product/yampdf/core/target/release/yampdf-engine';
			const trace = join(scratch, 'trace');
			const workspaceEngine = join(workspace, engine);
			const staged = join(source, engine);
			mkdirSync(join(workspace, 'product/yampdf/core/target/release'), { recursive: true });
			mkdirSync(source);
			writeFileSync(join(source, 'bun.lock'), '{}');
			writeFileSync(trace, '');
			if (scenario !== 'missing') writeFileSync(workspaceEngine, 'exact engine executable', { mode: 0o755 });
			if (scenario === 'occupied') {
				mkdirSync(join(source, 'product/yampdf/core/target/release'), { recursive: true });
				writeFileSync(staged, 'previous stage');
			}
			const result = Bun.spawnSync(['bash', '-euc', `${stubs}\n${prepare}`], {
				cwd: workspace,
				env: {
					PATH: process.env.PATH, GITHUB_WORKSPACE: workspace, RUNNER_TEMP: scratch,
					GITHUB_ENV: join(scratch, 'github-env'), NPM_CANDIDATE_ARTIFACT: '',
					PROJECT_COMMIT: 'synthetic-revision', WORKSPACE_COMMIT: scenario === 'historical' ? 'newer-revision' : 'synthetic-revision',
					DIRTY_SOURCE: String(scenario === 'dirty'), PREPARATION_TRACE: trace,
				},
			});
			if (scenario === 'missing' || scenario === 'occupied' || scenario === 'dirty') {
				expect(result.exitCode).not.toBe(0);
				expect(readFileSync(trace, 'utf8')).toBe('');
				if (scenario === 'occupied') expect(readFileSync(staged, 'utf8')).toBe('previous stage');
				return;
			}
			expect(result.exitCode, result.stderr.toString()).toBe(0);
			const traceOutput = readFileSync(trace, 'utf8');
			expect(traceOutput).toContain('candidate npm preparation');
			expect(traceOutput.includes('verified staged engine')).toBe(scenario === 'exact');
			expect(traceOutput.includes('cold npm engine preparation')).toBe(scenario === 'historical');
			if (scenario === 'exact') expect(readFileSync(staged, 'utf8')).toBe('exact engine executable');
			else expect(existsSync(staged)).toBe(false);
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

for (const [toolbox, core] of [[0, 0], [17, 0], [0, 23]] as const) {
	test(`Preview overlaps cold prerequisites and joins both (toolbox ${toolbox}, core ${core})`, () => {
		const start = prepare!.indexOf('bun run toolbox build');
		const end = prepare!.indexOf('engine_cache=', start);
		expect(start).toBeGreaterThan(0);
		expect(end).toBeGreaterThan(start);
		const scratch = mkdtempSync(join(tmpdir(), 'preview-builds-'));
		try {
			const result = Bun.spawnSync(['bash', '-euc', `
				bun() {
					local own=core peer=toolbox status=${core}
					if [[ "$*" == "run toolbox build" ]]; then
						own=toolbox peer=core status=${toolbox}
					else
						[[ "$*" == "run build" ]] || return 99
					fi
					touch "$own.started"
					for i in {1..100}; do
						if [[ -f "$peer.started" ]]; then
							touch "$own.finished"
							return "$status"
						fi
						sleep .01
					done
					return 98
				}
				${prepare!.slice(start, end)}
				[[ -f core.finished && -f toolbox.finished ]]
			`], { cwd: scratch });
			expect(result.exitCode, result.stderr.toString()).toBe(toolbox || core);
			for (const name of ['core', 'toolbox']) expect(existsSync(join(scratch, name + '.finished'))).toBe(true);
		} finally {
			rmSync(scratch, { recursive: true, force: true });
		}
	});
}
