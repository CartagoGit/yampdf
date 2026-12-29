import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const dockerfile = readFileSync(join(import.meta.dir, '../../../docker/toolbox/Dockerfile'), 'utf8');
const layer = dockerfile.split(/^FROM toolbox-base AS toolbox$/m)[1] ?? '';
const tools = ['deno', 'micromamba', 'rattler-build'] as const;

function pin(name: string): string {
	const matches = [...layer.matchAll(new RegExp(`^ARG ${name}=(\\S+)$`, 'gm'))];
	expect(matches).toHaveLength(1);
	return matches[0]![1]!;
}

function version(tool: typeof tools[number]): string {
	return pin(`${tool.toUpperCase().replaceAll('-', '_')}_VERSION`);
}

test('the final toolbox layer pins and verifies each official download before extraction', () => {
	for (const tool of tools) expect(version(tool)).toMatch(/^\d+\.\d+\.\d+$/);
	expect(pin('MICROMAMBA_BUILD')).toMatch(/^\d+$/);
	expect(layer).toContain("--proto '=https' --proto-redir '=https'");
	expect(layer).toContain('printf \'%s  %s\\n\' "$2" "$1" | sha256sum --check -');
	const downloads = [...layer.matchAll(/^fetch (\S+) "\$([A-Z0-9_]+)" "https:\/\/([^"]+)"$/gm)];
	const expected = [
		['deno.zip', 'DENO_SHA256', 'github.com/denoland/deno/releases/download/v${DENO_VERSION}/', 'unzip -q deno.zip'],
		['LICENSE.md', 'DENO_LICENSE_SHA256', 'raw.githubusercontent.com/denoland/deno/v${DENO_VERSION}/', 'install -Dm 644 LICENSE.md'],
		['micromamba.tar.bz2', 'MICROMAMBA_SHA256', 'github.com/mamba-org/micromamba-releases/releases/download/${MICROMAMBA_VERSION}-${MICROMAMBA_BUILD}/', 'python3 -m tarfile -e micromamba.tar.bz2'],
		['rattler.tar.gz', 'RATTLER_BUILD_SHA256', 'github.com/prefix-dev/rattler-build/releases/download/v${RATTLER_BUILD_VERSION}/', 'tar -xzf rattler.tar.gz'],
	] as const;
	expect(downloads).toHaveLength(expected.length);
	for (const [file, digest, source, use] of expected) {
		const download = downloads.find((entry) => entry[1] === file);
		expect(download?.[2]).toBe(digest);
		expect(download?.[3]?.startsWith(source)).toBe(true);
		expect(pin(digest)).toMatch(/^[a-f0-9]{64}$/);
		expect(layer.indexOf(use)).toBeGreaterThan(download!.index!);
	}
});

const probe = `set -eu
cd /tmp
for tool in deno micromamba rattler-build; do
	test -x "/usr/local/bin/$tool"
	test -n "$(find "/usr/local/share/doc/$tool" -type f -size +0c -print -quit)"
	"$tool" --version | head -1
done
for tool in php composer bun node; do command -v "$tool" >/dev/null; done
cat > probe.ts <<'TS'
try {
	Deno.env.get('HOME');
	throw Error('unexpected env grant');
} catch (error) {
	if (!(error instanceof Deno.errors.NotCapable)) throw error;
}
console.log(6 * 7);
TS
test "$(deno run --cached-only --no-prompt probe.ts)" = 42
test -s /usr/local/share/doc/micromamba/mamba/LICENSE
cat > recipe.yaml <<'YAML'
package:
  name: yampdf-local-probe
  version: "1.0"
build:
  script:
    - mkdir -p "$PREFIX/share"
    - echo verified > "$PREFIX/share/channel-proof"
YAML
rattler-build build --recipe recipe.yaml --output-dir /tmp/dist --test skip >/dev/null
micromamba create --no-rc --offline --yes -r /tmp/mamba -p /tmp/probe --override-channels -c file:///tmp/dist yampdf-local-probe=1.0 >/dev/null
test "$(cat /tmp/probe/share/channel-proof)" = verified
`;

test.skipIf(process.env.YAMPDF_TEST_CHANNEL_TOOLCHAINS !== '1')('the built toolbox runs the pinned tools with no network or host mounts', () => {
	const output = execFileSync('/usr/bin/docker', [
		'run', '--rm', '--pull=never', '--network=none', '--read-only', '--user', `${process.getuid!()}:${process.getgid!()}`,
		'--tmpfs', '/tmp:rw,exec,nosuid,size=160m', '-e', 'HOME=/tmp', '-e', 'DENO_NO_UPDATE_CHECK=1',
		process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox', 'timeout', '20s', 'sh', '-ec', probe,
	], { encoding: 'utf8', timeout: 25_000 });
	const [deno, mamba, rattler] = output.trim().split('\n');
	expect(deno?.split(' ')[1]).toBe(version('deno'));
	expect(mamba).toBe(version('micromamba'));
	expect(rattler).toBe(`rattler-build ${version('rattler-build')}`);
}, 30_000);
