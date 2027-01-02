import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

interface Step {
	readonly id?: string;
	readonly shell?: string;
	readonly run?: string;
	readonly if?: string;
	readonly 'continue-on-error'?: boolean;
	readonly env?: Record<string, string>;
}

const action = Bun.YAML.parse(readFileSync(
	new URL('../../../.github/actions/build-docs/action.yml', import.meta.url), 'utf8',
)) as { runs: { steps: readonly Step[] } };
const workflow = Bun.YAML.parse(readFileSync(
	new URL('../../../.github/workflows/pr.yml', import.meta.url), 'utf8',
)) as { jobs: { 'preview-suite': { env: Record<string, string> }; gate: { steps: readonly Step[] } } };

const steps = action.runs.steps;
const provision = steps.find(step => step.run === 'bun run fetch-engine');
const selection = steps.find(step => step.id === 'docs-render-sandbox')!;
const renderCommands = [
	'bun test apps/docs/tests/ libs/app-shell/tests/ tools/scripts/docs/playground-output.spec.ts tools/scripts/toolbox/toolbox-build.spec.ts --bail',
	'bun run docs:build',
];
const tokens = ['GH_TOKEN', 'GITHUB_TOKEN', 'NODE_AUTH_TOKEN', 'ACTIONS_RUNTIME_TOKEN', 'ACTIONS_ID_TOKEN_REQUEST_TOKEN'];
const sandboxVariables = ['YAMPDF_NO_SANDBOX', 'YAMPDF_CHROMIUM_SYSTEM_SANDBOX'];

test('both native Docs render steps use the selected sandbox mode without inheriting action tokens', () => {
	expect(provision).toBeDefined();
	expect(steps.indexOf(selection)).toBeGreaterThan(steps.indexOf(provision!));
	expect(selection.shell).toBe('bash');
	expect(selection.if).toBeUndefined();
	expect(selection['continue-on-error']).toBeUndefined();
	expect(selection.env?.HOSTED_LINUX).toBe("${{ runner.environment == 'github-hosted' && runner.os == 'Linux' }}");
	const renderSteps = steps.filter(step => sandboxVariables.some(name => Object.hasOwn(step.env ?? {}, name)));
	expect(renderSteps.map(step => step.run)).toEqual(renderCommands);
	for (const step of renderSteps) {
		expect(steps.indexOf(step)).toBeGreaterThan(steps.indexOf(selection));
		expect(step.if).toBeUndefined();
		expect(step['continue-on-error']).toBeUndefined();
		expect(step.env?.YAMPDF_NO_SANDBOX).toBe("${{ steps.docs-render-sandbox.outputs.mode == 'preview' && '1' || '0' }}");
		expect(step.env?.YAMPDF_CHROMIUM_SYSTEM_SANDBOX).toBe("${{ steps.docs-render-sandbox.outputs.mode == 'system' && '1' || '0' }}");
		for (const token of tokens) expect(step.env?.[token]).toBe('');
	}
	expect(workflow.jobs['preview-suite'].env.YAMPDF_NO_SANDBOX).toBe('1');
	expect(workflow.jobs.gate.steps.some(step => !step.if && !step['continue-on-error']
		&& step.run === 'bun test tools/scripts/ci/ --bail')).toBe(true);
});

const probe = {
	ready: "printf '%s\\n' '<html><body>yampdf-docs-sandbox-probe</body></html>'",
	blocked: "printf '%s\\n' 'No usable sandbox!' >&2; exit 1",
	broken: "printf '%s\\n' 'libnss3.so: cannot open shared object file' >&2; exit 1",
};

for (const fixture of [
	{ name: 'keep Chromium sandboxed when the default sandbox works', fallback: true, helper: true, normal: 'ready', system: 'broken', expected: 'default' },
	{ name: 'prefer the trusted system helper on a restricted hosted runner', fallback: true, helper: true, normal: 'blocked', system: 'ready', expected: 'system' },
	{ name: 'match Preview only when both sandboxed modes are rejected on hosted Linux', fallback: true, helper: true, normal: 'blocked', system: 'blocked', expected: 'preview' },
	{ name: 'avoid running an untrusted helper', fallback: true, helper: false, normal: 'blocked', system: 'broken', expected: 'preview' },
	{ name: 'avoid combining the system helper with the native root exception', fallback: true, helper: true, uid: 0, normal: 'blocked', system: 'broken', expected: 'preview' },
	{ name: 'avoid combining the system helper with the native container exception', fallback: true, helper: true, container: true, normal: 'blocked', system: 'broken', expected: 'preview' },
	{ name: 'reject the Preview fallback outside hosted Linux', fallback: false, helper: false, normal: 'blocked', system: 'ready', expected: null },
	{ name: 'fail instead of hiding a normal Chromium startup error', fallback: true, helper: true, normal: 'broken', system: 'ready', expected: null },
	{ name: 'fail instead of hiding a system Chromium startup error', fallback: true, helper: true, normal: 'blocked', system: 'broken', expected: null },
] as const) {
	test(fixture.name, () => {
		const directory = mkdtempSync(join(tmpdir(), 'yampdf-docs-render-contract-'));
		try {
			const chrome = join(directory, 'chrome fixture');
			const output = join(directory, 'github-output');
			writeFileSync(chrome, `#!/bin/bash
set -euo pipefail
for token in ${tokens.join(' ')}; do [[ ! -v $token ]] || exit 11; done
[[ " $* " != *' --no-sandbox '* ]] || exit 12
case "${'\$'}{HOME##*/}" in
	default) [[ ! -v CHROME_DEVEL_SANDBOX ]]; ${probe[fixture.normal]} ;;
	system) [[ "$CHROME_DEVEL_SANDBOX" == /opt/google/chrome/chrome-sandbox ]]; ${probe[fixture.system]} ;;
	*) exit 13 ;;
esac
`, { mode: 0o700 });
			writeFileSync(output, '');
			const result = Bun.spawnSync(['bash', '-euo', 'pipefail', '-c', `
bun() {
	[[ "$*" == 'run fetch-engine verify' ]]
	jq -cn --arg path "$CHROME_FIXTURE" '{path:$path}'
}
id() {
	[[ "$*" == '-u' ]]
	printf '%s\n' '${'uid' in fixture ? fixture.uid : 1001}'
}
stat() {
	if [[ "$1" == '-L' ]]; then
		[[ '${'container' in fixture && fixture.container}' == true ]]
	elif [[ "$2" == '%F:%u:%a' ]]; then
		printf '%s\\n' 'directory:0:755'
	else
		printf '%s\\n' '${fixture.helper ? 'regular file:0:0:4755' : 'symbolic link:1000:1000:777'}'
	fi
}
${selection.run}
`], {
				env: {
					PATH: process.env.PATH,
					TMPDIR: directory,
					GITHUB_OUTPUT: output,
					CHROME_FIXTURE: chrome,
					HOSTED_LINUX: String(fixture.fallback),
					...Object.fromEntries(tokens.map(token => [token, 'synthetic-token'])),
				},
			});
			expect(result.exitCode, result.stderr.toString()).toBe(fixture.expected === null ? 1 : 0);
			expect(readFileSync(output, 'utf8')).toBe(fixture.expected === null ? '' : `mode=${fixture.expected}\n`);
		} finally {
			rmSync(directory, { recursive: true, force: true });
		}
	});
}
