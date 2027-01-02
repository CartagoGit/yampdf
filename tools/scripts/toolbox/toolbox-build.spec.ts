import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { toolboxBuildArgs } from './toolbox.script.ts';

const root = join(import.meta.dir, '../../..');

test('the shared toolbox supplies pinned OpenSSL 3 headers for the signing worker', () => {
	const dockerfile = readFileSync(join(root, 'docker/toolbox/Dockerfile'), 'utf8');
	const base = dockerfile.split('\nFROM toolbox-base AS ')[0]!.replace(/\\\n\s*/gu, ' ');
	const headers = base.split('\n').find(line =>
		line.startsWith('RUN apt-get update ') && line.includes(' libssl-dev='));
	expect(headers).toBeDefined();
	expect(headers).toContain(`ssl_version="$(apt-cache policy libssl3 | awk '/Candidate:/ { print $2 }')"`);
	const install = headers!.split(' && ').find(step => step.startsWith('apt-get install '));
	const packages = install?.split(/\s+/u);
	expect(base.indexOf(' pkg-config ')).toBeGreaterThan(0);
	expect(base.indexOf(' pkg-config ')).toBeLessThan(base.indexOf(headers!));
	expect(packages).toContain('libssl3="$ssl_version"');
	expect(packages).toContain('libssl-dev="$ssl_version"');
	expect(headers).toContain("pkg-config --exists 'openssl >= 3' 'openssl < 4'");
	expect(headers).toContain('test -r /usr/include/openssl/ssl.h');
});

test('local layer cache passes the standard build arguments and loads the image', () => {
	const standard = toolboxBuildArgs(root, []);
	expect(standard.slice(0, 3)).toEqual(['build', '-t', 'yampdf-toolbox']);
	expect(standard.filter((arg) => arg === '--build-arg')).toHaveLength(4);
	expect(standard.at(-1)).toBe(join(root, 'docker/toolbox'));
	expect(toolboxBuildArgs(root, ['--local-cache-from=/tmp/layers with spaces'])).toEqual([
		'buildx', 'build', '--builder', 'default', '--load', '--progress=plain',
		'--cache-from', 'type=local,src=/tmp/layers with spaces', ...standard.slice(1),
	]);
	expect(toolboxBuildArgs(root, ['--local-cache-to=/tmp/layers'])).toEqual([
		'buildx', 'build', '--builder', 'default', '--load', '--progress=plain',
		'--cache-to', 'type=local,dest=/tmp/layers,mode=min', ...standard.slice(1),
	]);
});

test('the Ruby qualification target retains its unmodified build', () => {
	const standard = toolboxBuildArgs(root, []);
	expect(toolboxBuildArgs(root, ['--target=ruby-qualification'])).toEqual([
		'build', '-t', 'yampdf-toolbox:ruby-qualification',
		'--target', 'ruby-qualification', ...standard.slice(3),
	]);
	expect(toolboxBuildArgs(root, [], 'custom-toolbox')[2]).toBe('custom-toolbox');
});

const invalidOptions = [
	['--local-cache-from=relative'],
	['--local-cache-to=/tmp/layers,mode=max'],
	['--local-cache-to=/tmp/\nlayers'],
	['--local-cache-to=/tmp/layers\n'],
	['--local-cache-to=/tmp/"layers"'],
	['--local-cache-from=/tmp/one', '--local-cache-from=/tmp/two'],
	['--target=ruby-qualification', '--local-cache-to=/tmp/layers'],
];
test.each(invalidOptions.map((args) => ({ args })))('rejects invalid cache options $args', ({ args }) => {
	expect(() => toolboxBuildArgs(root, args)).toThrow('Invalid toolbox build option');
});

const action = Bun.YAML.parse(readFileSync(join(root, '.github/actions/build-toolbox/action.yml'), 'utf8')) as {
	runs: { steps: { id?: string; run?: string }[] };
};
const build = action.runs.steps.find(({ id }) => id === 'toolbox-build')!.run!;
const mockBun = `
du() {
	if [[ $OVERSIZED_EXPORT == true ]]; then printf '%s\\t%s\\n' 3000000 "$2"; else command du "$@"; fi
}
bun() {
	printf '%s\\n' "$4"
	if [[ $4 == --local-cache-to=* ]]; then
		mkdir -p "$TOOLBOX_CACHE_PATH"
		touch "$TOOLBOX_CACHE_PATH/index.json"
	fi
	if [[ -n $4 && $CACHED_BUILD_FAIL == true ]]; then return 7; fi
	if [[ -z $4 && $COLD_BUILD_FAIL == true ]]; then return 8; fi
}
`;

test.each([
	{ scenario: 'cold when unsupported', supported: false, hit: '', writer: false, index: false, calls: [''] },
	{ scenario: 'cold on read-only miss', supported: true, hit: 'false', writer: false, index: false, calls: [''] },
	{ scenario: 'import exact hit', supported: true, hit: 'true', writer: false, index: true, calls: ['from'] },
	{ scenario: 'cold on missing index', supported: true, hit: 'true', writer: true, index: false, calls: [''] },
	{ scenario: 'cold on partial restore', supported: true, hit: 'false', writer: true, index: true, calls: [''] },
	{ scenario: 'export trusted miss', supported: true, hit: 'false', writer: true, index: false, calls: ['to'], exported: true },
	{ scenario: 'oversized export is not saved', supported: true, hit: '', writer: true, index: false, calls: ['to'], oversized: true },
	{ scenario: 'cold fallback on failed import', supported: true, hit: 'true', writer: false, index: true, calls: ['from', ''], cacheFailed: true },
	{ scenario: 'cold fallback on failed export with a partial index', supported: true, hit: '', writer: true, index: false, calls: ['to', ''], cacheFailed: true },
	{ scenario: 'cold failure fails certification', supported: false, hit: '', writer: false, index: false, calls: [''], coldFailed: true },
])('$scenario', ({ supported, hit, writer, index, calls, exported, oversized, cacheFailed, coldFailed }) => {
	const temp = mkdtempSync(join(tmpdir(), 'yampdf-toolbox-test-'));
	try {
		const layers = join(temp, 'layers');
		const output = join(temp, 'output');
		writeFileSync(output, '');
		if (index) {
			mkdirSync(layers);
			writeFileSync(join(layers, 'index.json'), '{}');
		}
		const shell = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', mockBun + build], {
			env: {
				...process.env,
				GITHUB_OUTPUT: output,
				TOOLBOX_CACHE_PATH: supported ? layers : '',
				TOOLBOX_CACHE_HIT: hit,
				TOOLBOX_CACHE_WRITER: String(writer),
				OVERSIZED_EXPORT: String(oversized ?? false),
				CACHED_BUILD_FAIL: String(cacheFailed ?? false),
				COLD_BUILD_FAIL: String(coldFailed ?? false),
			},
			encoding: 'utf8',
		});
		expect(shell.stderr).toBe('');
		expect(shell.status).toBe(coldFailed ? 8 : 0);
		const invocations = shell.stdout.split('\n').slice(0, -1)
			.filter((line) => line === '' || line.startsWith('--local-cache-'));
		expect(invocations).toEqual(calls.map((direction) => direction ? `--local-cache-${direction}=${layers}` : ''));
		expect(readFileSync(output, 'utf8')).toBe(exported ? 'exported=true\n' : '');
	} finally {
		rmSync(temp, { recursive: true, force: true });
	}
});

test('Maven mirrors are bounded and only pinned bytes reach extraction', () => {
	const dockerfile = readFileSync(join(root, 'docker/toolbox/Dockerfile'), 'utf8');
	const command = dockerfile.split('ARG MAVEN_SHA512=')[1]!.split('\nRUN ')[1]!.split('    && tar -xzf')[0]!.trimEnd().slice(0, -1);
	const temp = mkdtempSync(join(tmpdir(), 'yampdf-maven-'));
	try {
		const digest = new Bun.CryptoHasher('sha512').update('verified').digest('hex');
		const download = (success: number, payload = 'verified') => spawnSync('sh', ['-c', `
			MAVEN_VERSION=3 MAVEN_SHA512=${digest} calls=0
			curl() {
				calls=$((calls+1))
				while [ "$#" -gt 3 ]; do shift; done
				echo "$1"
				printf '%s' '${payload}' > "$3"
				[ "$calls" -eq ${success} ]
			}
			${command.replaceAll('/tmp/maven.tar.gz', 'archive')}
		`], { cwd: temp, encoding: 'utf8' });
		const primary = download(1);
		expect(primary.status).toBe(0);
		expect(primary.stdout).toStartWith('https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3/apache-maven-3-bin.tar.gz');
		expect(primary.stdout).not.toContain('downloads.apache.org');
		const fallback = download(3);
		expect(fallback.status).toBe(0);
		expect(fallback.stdout).toContain('https://downloads.apache.org/');
		expect(fallback.stdout).toContain('https://archive.apache.org/');
		expect(download(1, 'corrupt').status).not.toBe(0);
		expect(download(0).status).not.toBe(0);
	} finally {
		rmSync(temp, { recursive: true, force: true });
	}
});

test.each([
	{ hit: false, worker: 0, toolbox: 0 },
	{ hit: true, worker: 0, toolbox: 0 },
	{ hit: true, worker: 17, toolbox: 0 },
	{ hit: false, worker: 0, toolbox: 23 },
	{ hit: false, worker: 17, toolbox: 23 },
])('Preview joins both builds on hit=$hit worker=$worker toolbox=$toolbox', ({ hit, worker, toolbox }) => {
	const scratch = mkdtempSync(join(tmpdir(), 'yampdf-preview-prerequisites-'));
	try {
		if (hit) writeFileSync(join(scratch, 'index.json'), '{}');
		const result = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', `
			bun() {
				local own=worker peer=toolbox status=${worker}
				if [[ "$*" == "run toolbox build${hit ? ' --local-cache-from=.' : ''}" ]]; then
					own=toolbox peer=worker status=${toolbox}
				elif [[ "$*" != "run build" ]]; then
					return 99
				fi
				touch "$own.started"
				for i in {1..100}; do
					if [[ -f "$peer.started" ]]; then
						echo "$own" > "$own.finished"
						return "$status"
					fi
					sleep .01
				done
				return 98
			}
			${build}
		`], {
			cwd: scratch, timeout: 5000,
			env: { ...process.env, BUILD_NATIVE_WORKER: 'true', TOOLBOX_CACHE_PATH: '.', TOOLBOX_CACHE_HIT: String(hit), TOOLBOX_CACHE_WRITER: 'false' },
		});
		expect(result.status).toBe(worker || toolbox);
		for (const name of ['worker', 'toolbox']) {
			expect(readFileSync(join(scratch, name + '.finished'), 'utf8').trim()).toBe(name);
		}
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
});

test('CI setup steps and the toolbox use one exact Bun version after checkout', () => {
	const pin = 'docker/toolbox/.bun-version';
	const read = (file: string) => readFileSync(join(root, file), 'utf8');
	const version = read(pin).trim();
	expect(version).toMatch(/^\d+\.\d+\.\d+$/u);
	expect(read('docker/toolbox/README.md')).toContain('bun-v' + version + '/LICENSE.md');
	const dockerfile = read('docker/toolbox/Dockerfile');
	expect(dockerfile).toContain('COPY .bun-version /tmp/yampdf-bun-version');
	expect(dockerfile).toContain('BUN_VERSION="$(cat /tmp/yampdf-bun-version)"');
	expect(dockerfile).toMatch(/^ARG BUN_SHA256=[a-f0-9]{64}$/mu);
	expect(dockerfile).toContain('test "$(bun --version)" = "$BUN_VERSION"');

	type Step = { uses?: string; with?: Record<string, string> };
	type Job = { steps?: Step[] };
	const files = readdirSync(join(root, '.github'), { recursive: true, encoding: 'utf8' })
		.filter(file => /\.ya?ml$/u.test(file));
	const checked = new Set<string>();
	for (const file of files) {
		const yaml = read(join('.github', file));
		if (!yaml.includes('oven-sh/setup-bun@')) continue;
		const workflow = Bun.YAML.parse(yaml) as { jobs?: Record<string, Job>; runs?: Job };
		const jobs = workflow.runs ? [workflow.runs] : Object.values(workflow.jobs ?? {});
		for (const { steps = [] } of jobs) {
			let checkout: Step | undefined;
			for (const step of steps) {
				if (step.uses?.startsWith('actions/checkout@')) checkout = step;
				if (!step.uses?.startsWith('oven-sh/setup-bun@')) continue;
				expect(step.with?.['bun-version-file']).toBe(pin);
				expect(step.with?.['bun-version']).toBeUndefined();
				if (!workflow.runs) expect(checkout).toBeDefined();
				const sparse = checkout?.with?.['sparse-checkout'];
				if (sparse) expect(sparse.split(/\s+/u)).toContain('docker/toolbox');
				checked.add(file.replaceAll('\\', '/'));
			}
		}
	}
	expect(checked.has('workflows/pr.yml')).toBe(true);
	expect(checked.has('actions/build-docs/action.yml')).toBe(true);
});
