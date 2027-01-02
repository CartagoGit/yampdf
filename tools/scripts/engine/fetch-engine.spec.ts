import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { CACHE_FIXTURE_SOURCES } from '../cache/repository-cache-fixture.helper.ts';

const script = 'tools/scripts/engine/fetch-engine.script.ts';
const root = resolve(import.meta.dir, '../../..');

test.skipIf(process.platform === 'win32')('engine verification rejects a foreign build and surfaces failed process launches and status checks', () => {
	const fixture = mkdtempSync(join(tmpdir(), 'yampdf-engine-host-'));
	try {
		for (const path of [script, 'releases/components.json', 'libs/native/product-path.helper.ts',
			...CACHE_FIXTURE_SOURCES,
			'tools/scripts/ci/rust-all-targets.script.ts', 'tools/scripts/rust/cargo-cache.service.ts',
			'tools/scripts/rust/cargo-route.service.ts', 'tools/scripts/toolbox/toolbox.script.ts',
			'libs/native/platform-package.service.ts', 'libs/native/java-toolchain.helper.ts']) {
			const target = join(fixture, path);
			mkdirSync(dirname(target), { recursive: true });
			copyFileSync(join(root, path), target);
		}
		const core = productPaths(fixture).core;
		const canonical = join(core, 'target', 'release', 'yampdf-engine');
		const tools = join(fixture, 'bin');
		const cargoLog = join(fixture, 'cargo.log');
		mkdirSync(core, { recursive: true });
		mkdirSync(tools);
		writeFileSync(join(tools, 'rustc'), '#!/bin/sh\nprintf "host: x86_64-unknown-linux-gnu\\n"\n', { mode: 0o700 });
		writeFileSync(join(tools, 'cargo'), `#!/bin/sh
while [ "$#" -gt 0 ] && [ "$1" != --target-dir ]; do shift; done
[ "$#" -eq 2 ] || exit 20
target="$2/release"
mkdir -p "$target"
printf 'build\\n' >> "$YAMPDF_TEST_CARGO_LOG"
printf '#!/bin/sh\\nprintf "native engine\\\\n"\\n' > "$target/yampdf-engine"
chmod 755 "$target/yampdf-engine"
`, { mode: 0o700 });
		const invoke = (command?: string, target?: string) => spawnSync(process.execPath, [script, ...(command ? [command] : [])], {
			cwd: fixture, encoding: 'utf8', env: { ...process.env, PATH: `${tools}:${process.env.PATH}`, CI: 'true',
				CARGO_BUILD_TARGET: target, CARGO_TARGET_DIR: undefined, RUSTC: undefined, YAMPDF_TEST_CARGO_LOG: cargoLog },
		});

		const foreign = invoke('verify', 'aarch64-unknown-linux-gnu');
		expect(foreign.status).toBe(1);
		expect(foreign.stderr).toContain('Unset CARGO_BUILD_TARGET=aarch64-unknown-linux-gnu');
		expect(existsSync(canonical)).toBeFalse();
		expect(existsSync(cargoLog)).toBeFalse();
		const native = invoke('verify');
		expect({ status: native.status, out: native.stdout, error: native.stderr }).toEqual({ status: 0, out: 'native engine\n', error: '' });
		expect(readFileSync(cargoLog, 'utf8')).toBe('build\n');

		writeFileSync(canonical, '#!/yampdf-fixture/no-such-interpreter\n');
		for (const command of ['verify', 'pin', 'status']) {
			const failed = invoke(command);
			expect(failed.status).toBe(1);
			expect(failed.stdout).toBe('');
			expect(failed.stderr).toContain(`Engine manager ${command} could not run`);
		}
		writeFileSync(canonical, '#!/bin/sh\nkill -TERM "$$"\n');
		const signalled = invoke('verify');
		expect(signalled.status).toBe(1);
		expect(signalled.stderr).toContain('SIGTERM');

		writeFileSync(canonical, '#!/bin/sh\nif [ "$1" = status ]; then echo "status failed" >&2; exit 23; fi\necho \'{"path":"/browser"}\'\n');
		const failedStatus = invoke();
		expect(failedStatus.status).toBe(23);
		expect(failedStatus.stdout).toBe('');
		expect(failedStatus.stderr).toBe('status failed\n');
		expect(readFileSync(cargoLog, 'utf8')).toBe('build\n');
	} finally {
		rmSync(fixture, { recursive: true, force: true });
	}
});
