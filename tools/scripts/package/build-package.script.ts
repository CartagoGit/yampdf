#!/usr/bin/env bun
// YamPdf package builder — Linux x64 aggregate and C/C++ SDK archives.
// Tools convention §3.1. Produces dist/yampdf-linux-x64-<version>-slim.tar.gz
// with the NATIVE Rust worker + C ABI library (no bun needed at install), the
// neutral contract schema, Python/PHP/TS bindings, pinned Dart Sass, LICENSE, THIRD-PARTY.md,
// SHA256SUMS and a README. Slim ships WITHOUT a bundled HTML runtime: installed
// consumers may provision the verified pin on first HTML render; source/explicit
// legacy layouts remain pinned, and cold offline rendering fails honestly.
// Full variant (bundled engine) is deferred pending Chrome-for-Testing
// redistribution license review (docs/packaging.md).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync, copyFileSync, existsSync, renameSync, rmSync, readdirSync, statSync, symlinkSync } from 'node:fs';
import { basename, join, dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadReleasePolicy } from '../release/engine/planner.service.ts';
import { compileMcpCapabilityCatalog } from '../../../apps/external-mcp/src/catalog.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { chromeToolchain } from '../../../libs/native/chrome-toolchain.helper.ts';
import { parseJavaToolchainPin } from '../../../libs/native/java-toolchain.helper.ts';
import { NATIVE_NOTICE_PATHS, nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
import { cargoHostTarget, nativeNoticeMembers, readLockedCargoGraph, stageNativeNoticeMembers, verifyNativeNoticeArchive } from './native-notices.service.ts';
import { NATIVE_CORE_SBOM_FILE, nativeCoreSbom } from './native-sbom.service.ts';
import { assertSdkVersionsMatchLedger, requireArchiveReleaseVersion } from './release-metadata.service.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const PRODUCT = productPaths(ROOT);
const CORE = PRODUCT.core;
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string };
const compatibility = JSON.parse(readFileSync(join(ROOT, 'releases/compatibility.json'), 'utf8')) as {
	contractVersion: number;
	abiVersion: number;
	workerProtocolVersion: number;
	components: Record<string, { version: string }>;
};
const { contractVersion, workerProtocolVersion } = compatibility;
const releaseLedger = JSON.parse(readFileSync(join(ROOT, 'releases/state.json'), 'utf8')) as {
	versions: Record<string, string>;
};
assertSdkVersionsMatchLedger(compatibility.components, releaseLedger.versions);
const { lifecycleStage } = loadReleasePolicy(ROOT);
const args = process.argv.slice(2);
if (args.length > 1 || (args[0] && !['--signing', '--native-sdk'].includes(args[0]))) {
	throw new Error('usage: build-package.script.ts [--signing | --native-sdk]');
}
const nativeSdk = args.includes('--native-sdk');
const signing = args.includes('--signing');
const coreVersion = requireArchiveReleaseVersion(compatibility.components.core?.version, 'Native SDK core');
const VERSION = nativeSdk ? coreVersion : requireArchiveReleaseVersion(pkg.version, 'Slim archive');
const TARGET = 'linux-x64';
if (nativeTargetForCurrentRuntime()?.id !== `${TARGET}-glibc`) {
	throw new Error('The slim SDK archive build requires Linux x86-64 glibc');
}
const chromeTarget = chromeToolchain.targets[`${TARGET}-glibc`];
if (!chromeTarget) throw new Error(`Missing Chrome headless shell pin for ${TARGET}`);
const variant = signing ? 'slim-signing' : 'slim';
const NAME = nativeSdk ? `yampdf-native-sdk-${TARGET}-glibc-${VERSION}` : `yampdf-${TARGET}-${VERSION}-${variant}`;
const DIST = join(ROOT, 'dist');
const STAGE = join(DIST, NAME);

function run(cmd: string, args: string[], cwd = ROOT): void {
	const r = spawnSync(cmd, args, { cwd, stdio: 'inherit' });
	if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.error ?? r.status})`);
}

function capture(cmd: string, args: string[]): string {
	const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
	if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.status}): ${r.stderr}`);
	return r.stdout.trim();
}

function verifySha256(path: string, expected: string, label: string): void {
	const actual = createHash('sha256').update(readFileSync(path)).digest('hex');
	if (actual !== expected) throw new Error(`${label} SHA-256 mismatch: ${actual}`);
}

function copyDir(src: string, dest: string, filter?: (p: string) => boolean): void {
	mkdirSync(dest, { recursive: true });
	for (const e of readdirSync(src)) {
		const s = join(src, e); const d = join(dest, e);
		if (filter && !filter(s)) continue;
		if (statSync(s).isDirectory()) copyDir(s, d, filter);
		else copyFileSync(s, d);
	}
}

function copyMcpNotices(metaPath: string): void {
	const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as { inputs: Record<string, unknown> };
	const seen = new Set<string>();
	for (const input of Object.keys(meta.inputs)) {
		const segments = resolve(ROOT, input).split(sep);
		const modules = segments.lastIndexOf('node_modules');
		if (modules === -1) continue;
		const nameIndex = modules + 1;
		const end = nameIndex + (segments[nameIndex]?.startsWith('@') ? 2 : 1);
		const directory = segments.slice(0, end).join(sep);
		if (seen.has(directory)) continue;
		seen.add(directory);
		const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')) as { name: string; version: string };
		const names = readdirSync(directory).filter((name) => /^(?:licen[cs]e|notice|copying)(?:[. _-]|$)/i.test(name));
		if (names.length === 0) throw new Error(`Missing notices for bundled dependency ${manifest.name}`);
		const target = join(STAGE, 'licenses/mcp', `${manifest.name}@${manifest.version}`);
		mkdirSync(target, { recursive: true });
		for (const name of names) copyFileSync(join(directory, name), join(target, name));
	}
}

const source = nativeSdk ? {
	commit: capture('git', ['rev-parse', 'HEAD']),
	tree: capture('git', ['rev-parse', 'HEAD^{tree}']),
} : null;
if (nativeSdk) run('git', ['diff', '--quiet', 'HEAD', '--'], ROOT);

rmSync(STAGE, { recursive: true, force: true });
mkdirSync(STAGE, { recursive: true });

// 1. Native Rust core: worker binary + engine manager + C ABI library + header.
// Nothing is compiled with bun here — the core is Rust.
console.log('building native Rust core (cargo --release)…');
run('cargo', ['build', '--locked', '--release', ...(nativeSdk ? ['--lib', '--bin', 'yampdf-engine'] : [])], CORE);
const REL = join(CORE, 'target/release');
let worker = join(REL, 'yampdf-worker');
if (signing) {
	const signingTarget = join(CORE, 'target', 'package-signing');
	run('cargo', ['build', '--locked', '--release', '--features', 'pdf-signatures',
		'--bin', 'yampdf-worker', '--target-dir', signingTarget], CORE);
	worker = join(signingTarget, 'release', 'yampdf-worker');
}
if (!nativeSdk) copyFileSync(worker, join(STAGE, 'yampdf-worker'));
copyFileSync(join(REL, 'yampdf-engine'), join(STAGE, 'yampdf-engine'));
copyFileSync(join(REL, 'libyampdf.so'), join(STAGE, 'libyampdf.so'));
mkdirSync(join(STAGE, 'include'), { recursive: true });
copyFileSync(join(CORE, 'include/yampdf.h'), join(STAGE, 'include/yampdf.h'));
const cmake = join(STAGE, 'lib/cmake/YamPdf');
mkdirSync(cmake, { recursive: true });
copyFileSync(join(CORE, 'cmake/YamPdfConfig.cmake'), join(cmake, 'YamPdfConfig.cmake'));
const cmakeVersion = readFileSync(join(CORE, 'cmake/YamPdfConfigVersion.cmake.in'), 'utf8');
writeFileSync(join(cmake, 'YamPdfConfigVersion.cmake'), cmakeVersion.replace('@YAMPDF_CORE_VERSION@', coreVersion));

// 2. Contract of record (the neutral schema); the implementation is Rust.
mkdirSync(join(STAGE, 'core/contract'), { recursive: true });
copyFileSync(join(CORE, 'contract/job.schema.json'), join(STAGE, 'core/contract/job.schema.json'));
copyFileSync(join(ROOT, 'releases/compatibility.json'), join(STAGE, 'core/contract/compatibility.json'));

async function stageAggregate() {
	// 3. Bindings, including the built Node entrypoints and declarations.
	console.log('building TypeScript ESM/CJS package and declarations…');
	run('bun', [join(ROOT, 'tools/scripts/package/build-ts-binding.script.ts')]);
	copyDir(PRODUCT.bindings.python, join(STAGE, 'bindings/python'), (p) => !p.includes('__pycache__'));
	copyDir(PRODUCT.bindings.php, join(STAGE, 'bindings/php'));
	if (PRODUCT.bindings.go) {
		copyDir(PRODUCT.bindings.go, join(STAGE, 'bindings/go'));
	}
	if (PRODUCT.bindings.dotnet) {
		copyDir(PRODUCT.bindings.dotnet, join(STAGE, 'bindings/dotnet'), (path) => !['bin', 'obj'].includes(basename(path)));
	}
	const javaSourceRoot = PRODUCT.bindings.java;
	let packagedJavaVersion: string | null = null;
	let jacksonVersion = 'not bundled';
	if (javaSourceRoot) {
		if (!existsSync(join(javaSourceRoot, 'pom.xml')) || !existsSync(join(javaSourceRoot, 'src/main/java/io/yampdf/YamPdfClient.java'))) {
			throw new Error(`Java Release Engine component has incomplete source at ${javaSourceRoot}`);
		}
		const javaStage = join(STAGE, 'bindings/java');
		copyDir(javaSourceRoot, javaStage, (path) => !path.includes('/src/test') && !path.includes('/target'));
		const javaPomPath = join(javaStage, 'pom.xml');
		const javaPom = readFileSync(javaPomPath, 'utf8');
		const pomVersion = /<artifactId>yampdf-java<\/artifactId>\s*<version>([^<]+)<\/version>/.exec(javaPom)?.[1];
		if (!pomVersion || !/^\d+\.\d+\.\d+-SNAPSHOT$/.test(pomVersion)) throw new Error('Java source POM must retain its explicit SNAPSHOT version until Maven publication is approved');
		const javaVersion = requireArchiveReleaseVersion(compatibility.components.java?.version, 'Java archive');
		packagedJavaVersion = javaVersion;
		const javaLib = join(javaStage, 'lib');
		const javaBuild = join(javaStage, '.build');
		const javaClasses = join(javaBuild, 'classes');
		const { jacksonCoreVersion: jacksonPin, jacksonCoreSha256: jacksonSha } = parseJavaToolchainPin(javaPom);
		jacksonVersion = jacksonPin;
		mkdirSync(javaClasses, { recursive: true });
		mkdirSync(javaLib, { recursive: true });
		mkdirSync(join(javaLib, 'licenses/jackson-core'), { recursive: true });
		const compile = spawnSync('/usr/bin/docker', [
			'run', '--rm', '--network=none', '--user', `${process.getuid!()}:${process.getgid!()}`,
			'-v', `${STAGE}:${STAGE}`, '-w', javaStage,
			'-e', `JAVA_VERSION=${javaVersion}`,
			'-e', `CORE_VERSION=${coreVersion}`,
			'-e', `JACKSON_VERSION=${jacksonPin}`,
			'yampdf-toolbox', 'bash', '-euc',
			`printf 'Manifest-Version: 1.0\\nImplementation-Version: %s\\nYamPdf-Core-Version: %s\\n\\n' "$JAVA_VERSION" "$CORE_VERSION" > .build/MANIFEST.MF
javac --release 17 -proc:none -cp /opt/yampdf/java/jackson-core.jar -d .build/classes src/main/java/io/yampdf/*.java
cp -r src/main/resources/. .build/classes/
jar --create --file lib/yampdf-java.jar --manifest .build/MANIFEST.MF -C .build/classes .
cp /opt/yampdf/java/jackson-core.jar "lib/jackson-core-$JACKSON_VERSION.jar"
cp /opt/yampdf/java/licenses/jackson-core/LICENSE lib/licenses/jackson-core/LICENSE
cp /opt/yampdf/java/licenses/jackson-core/NOTICE lib/licenses/jackson-core/NOTICE`,
		], { cwd: ROOT, encoding: 'utf8', timeout: 180_000 });
		if (compile.status !== 0) throw new Error(`Java 17 archive build failed: ${compile.error ?? compile.stderr}`);
		verifySha256(join(javaLib, `jackson-core-${jacksonVersion}.jar`), jacksonSha, 'Jackson Core JAR');
		rmSync(javaBuild, { recursive: true, force: true });
		if (!existsSync(join(javaLib, 'licenses/jackson-core/LICENSE')) || !existsSync(join(javaLib, 'licenses/jackson-core/NOTICE'))) {
			throw new Error('Jackson Core LICENSE/NOTICE missing from toolbox image');
		}
	}
	copyDir(PRODUCT.bindings.ts, join(STAGE, 'bindings/ts'), (p) => !p.includes('node_modules') && !p.includes('/test'));
	symlinkSync('../../yampdf-worker', join(STAGE, 'bindings/ts/yampdf-worker'));
	symlinkSync('../../libyampdf.so', join(STAGE, 'bindings/ts/libyampdf.so'));
	copyFileSync(join(PRODUCT.bindings.ts, '..', 'README.md'), join(STAGE, 'bindings/README.md'));

	// The optional guide bundles its protocol server but still calls the packaged Rust worker.
	const mcpRoot = join(STAGE, 'mcp');
	mkdirSync(mcpRoot, { recursive: true });
	const mcpMeta = join(DIST, `${NAME}-mcp-build.json`);
	try {
		run('bun', ['build', 'apps/external-mcp/src/server.script.ts', '--target=node', '--format=esm',
			'--outfile', join(mcpRoot, 'server.mjs'), `--metafile=${mcpMeta}`]);
		copyMcpNotices(mcpMeta);
	} finally {
		rmSync(mcpMeta, { force: true });
	}
	const mcpCatalog = await compileMcpCapabilityCatalog(ROOT);
	writeFileSync(join(mcpRoot, 'catalog.json'), `${JSON.stringify(mcpCatalog, null, 2)}\n`);
	copyFileSync(join(ROOT, 'apps/external-mcp/README.md'), join(mcpRoot, 'README.md'));


	// 4. The one toolbox is the source of the checksum-pinned native Dart Sass
	// runtime. Copy its actual files; consumers never need Bun, Node or Docker to
	// compile Sass. The toolbox pin and files are checked again at runtime.
	const sassManifest = JSON.parse(readFileSync(join(CORE, 'toolchain/dart-sass.json'), 'utf8')) as {
		version: string;
		targets: Record<string, {
			url: string; archiveSha256: string;
			runtimePath: string; runtimeBytes: number; runtimeSha256: string;
			snapshotPath: string; snapshotBytes: number; snapshotSha256: string;
			licensePath: string; licenseBytes: number; licenseSha256: string;
		}>;
	};
	const sassPin = sassManifest.targets['linux-x64-glibc'];
	if (!sassPin) throw new Error('Dart Sass manifest has no Linux x64 glibc target');
	const sassRoot = join(STAGE, 'runtime/dart-sass/src');
	mkdirSync(sassRoot, { recursive: true });
	const sassContainer = capture('/usr/bin/docker', ['create', 'yampdf-toolbox']);
	try {
		run('/usr/bin/docker', ['cp', `${sassContainer}:/opt/dart-sass/src/.`, sassRoot]);
	} finally {
		run('/usr/bin/docker', ['rm', '-f', sassContainer]);
	}
	for (const [memberPath, expectedBytes, expectedSha256, label] of [
		[sassPin.runtimePath, sassPin.runtimeBytes, sassPin.runtimeSha256, 'Dart runtime'],
		[sassPin.snapshotPath, sassPin.snapshotBytes, sassPin.snapshotSha256, 'Dart Sass snapshot'],
		[sassPin.licensePath, sassPin.licenseBytes, sassPin.licenseSha256, 'Dart Sass license'],
	] as const) {
		const file = join(sassRoot, basename(memberPath));
		const actualBytes = readFileSync(file);
		if (actualBytes.byteLength !== expectedBytes) throw new Error(`${label} size mismatch: ${actualBytes.byteLength}`);
		verifySha256(file, expectedSha256, label);
	}
	mkdirSync(join(STAGE, 'core/toolchain'), { recursive: true });
	copyFileSync(join(CORE, 'toolchain/dart-sass.json'), join(STAGE, 'core/toolchain/dart-sass.json'));
	return { javaSourceRoot, packagedJavaVersion, jacksonVersion, sassManifest, sassPin };
}

const aggregate = nativeSdk ? null : await stageAggregate();
if (source) {
	mkdirSync(join(STAGE, 'core/toolchain'), { recursive: true });
	for (const manifest of ['chrome-headless-shell.json', 'dart-sass.json']) {
		copyFileSync(join(CORE, 'toolchain', manifest), join(STAGE, 'core/toolchain', manifest));
	}
	writeFileSync(join(STAGE, 'native-sdk.json'), JSON.stringify({
		schemaVersion: 1, kind: 'yampdf-native-sdk', version: coreVersion, abiVersion: compatibility.abiVersion,
		target: `${TARGET}-glibc`, source,
	}, null, 2) + '\n');
}

// 5. License + third-party inventory + checksums + README.
copyFileSync(join(ROOT, 'LICENSE'), join(STAGE, 'LICENSE'));
const cargoManifest = join(CORE, 'Cargo.toml');
const cargoTarget = cargoHostTarget();
const cargo = readLockedCargoGraph(cargoManifest, cargoTarget);
const coreSbom = nativeCoreSbom(cargoManifest, cargo, {
	version: coreVersion, target: cargoTarget,
	librarySha256: createHash('sha256').update(readFileSync(join(STAGE, 'libyampdf.so'))).digest('hex'),
});
writeFileSync(join(STAGE, NATIVE_CORE_SBOM_FILE), JSON.stringify(coreSbom, null, 2) + '\n');
const signingCargo = signing ? readLockedCargoGraph(cargoManifest, cargoTarget, ['pdf-signatures']) : null;
const nativeNotices = nativeNoticeMembers(cargoManifest, signingCargo ?? cargo);
stageNativeNoticeMembers(STAGE, nativeNotices);
const coreDeps = cargo.resolve.nodes.find((node) => node.id === cargo.resolve.root)?.deps;
const jpegId = coreDeps?.find((dep) => dep.name === 'jpeg_encoder')?.pkg;
const jpeg = cargo.packages.find((dep) => dep.id === jpegId);
if (!jpeg?.license) throw new Error('Locked JPEG encoder license metadata is missing');
const jpegNotices = 'licenses/jpeg-encoder';
mkdirSync(join(STAGE, jpegNotices), { recursive: true });
for (const notice of ['LICENSE-MIT', 'LICENSE-APACHE', 'LICENSE-IJG']) {
	copyFileSync(join(dirname(jpeg.manifest_path), notice), join(STAGE, jpegNotices, notice));
}
const jpegDecoderId = coreDeps?.find((dep) => dep.name === 'jpeg_decoder')?.pkg;
const jpegDecoder = cargo.packages.find((dep) => dep.id === jpegDecoderId);
if (!jpegDecoder?.license) throw new Error('Locked JPEG decoder license metadata is missing');
const jpegDecoderNotices = 'licenses/jpeg-decoder';
mkdirSync(join(STAGE, jpegDecoderNotices), { recursive: true });
for (const notice of ['LICENSE-MIT', 'LICENSE-APACHE']) {
	copyFileSync(join(dirname(jpegDecoder.manifest_path), notice), join(STAGE, jpegDecoderNotices, notice));
}

function signingNotices(): string {
	if (!signingCargo) return '';
	const standardIds = new Set(cargo.packages.map((dependency) => dependency.id));
	const standardDirectIds = new Set(coreDeps?.map((dependency) => dependency.pkg));
	const feature = signingCargo;
	const featureDirect = feature.resolve.nodes.find((node) => node.id === feature.resolve.root)?.deps ?? [];
	const signingDirectIds = new Set(featureDirect.filter((dependency) => !standardDirectIds.has(dependency.pkg))
		.map((dependency) => dependency.pkg));
	return feature.packages.filter((dependency) => !standardIds.has(dependency.id) || signingDirectIds.has(dependency.id))
		.map((dependency) => {
			const directory = dirname(dependency.manifest_path);
			const notices = readdirSync(directory).filter((entry) => /^(?:LICENSE|COPYING|NOTICE)(?:$|[-.])/iu.test(entry));
			if (!dependency.license || notices.length === 0) throw new Error(`Missing notice for signing dependency ${dependency.name}`);
			const location = `licenses/signing/${dependency.name}-${dependency.version}`;
			mkdirSync(join(STAGE, location), { recursive: true });
			for (const notice of notices) copyFileSync(join(directory, notice), join(STAGE, location, notice));
			return `| ${dependency.name} ${dependency.version} | Optional signing dependency | ${dependency.license} | ${location}/ |\n`;
		}).join('');
}

const THIRD_PARTY = `# Third-party components (${nativeSdk ? 'native SDK' : variant} package)

${aggregate ? 'This distribution bundles the pinned Dart Sass runtime and the optional MCP guide. See `licenses/mcp/` for the guide dependencies.' : 'The C ABI library and engine helper use the same locked native dependency graph. Browser and Sass runtimes are provisioned separately.'} See [native build dependency source notices](${NATIVE_NOTICE_PATHS.readme}) for the locked native sources covered by that inventory. The table lists additional runtime and build dependencies.

| Component | Role | License | How obtained |
|---|---|---|---|
| chrome-headless-shell (Chrome for Testing) | HTML engine, NOT bundled | Google Chrome for Testing terms — redistribution under review | verified first-use provisioning on managed installed targets, or an explicit approved browser; source checkouts use the pinned fetch script (pin ${chromeToolchain.version}, SHA-256 verified) |
| lopdf | merge, split, inspect, and imposition, statically linked | MIT | crates.io dependency locked in core/Cargo.lock |
| jpeg-encoder ${jpeg.version} | rendered RGB image encoding, statically linked | ${jpeg.license} | [locked crates.io dependency](https://crates.io/crates/jpeg-encoder/${jpeg.version}); upstream notices in ${jpegNotices}/ |
| jpeg-decoder ${jpegDecoder.version} | lossy-candidate fidelity checks, statically linked | ${jpegDecoder.license} | [locked crates.io dependency](https://crates.io/crates/jpeg-decoder/${jpegDecoder.version}); upstream notices in ${jpegDecoderNotices}/ |
${aggregate ? `| Dart Sass ${aggregate.sassManifest.version} | SCSS/Sass compilation, bundled under runtime/dart-sass/src | MIT | [official release archive](${aggregate.sassPin.url}), SHA-256 ${aggregate.sassPin.archiveSha256}; runtime file hashes are checked against core/toolchain/dart-sass.json |\n` : ''}${aggregate?.javaSourceRoot ? `| Jackson Core ${aggregate.jacksonVersion} | Java worker JSON transport | Apache-2.0 | checksum-pinned in the toolbox Dockerfile; JAR and LICENSE/NOTICE are bundled under bindings/java/lib/ |\n` : ''}${signing ? signingNotices() : ''}| Rust toolchain | compile-time only | MIT/Apache-2.0 | build machine |

The ${nativeSdk ? 'yampdf-engine and libyampdf.so' : 'yampdf-worker and libyampdf.so'} are compiled from YamPdf's
BSD-3-Clause Rust core (statically linked Rust deps: serde MIT/Apache-2.0,
lopdf MIT, tungstenite MIT, ureq MIT/Apache-2.0, sha2 MIT/Apache-2.0, zip
MIT, base64 MIT/Apache-2.0, jpeg-encoder and jpeg-decoder, whose licenses are listed above). This software is based in part on the
work of the Independent JPEG Group. No GPL components. No Bun runtime embedded. Engine/license review
for a FULL package (bundled runtime) is tracked in docs/packaging.md.
`;
writeFileSync(join(STAGE, 'THIRD-PARTY.md'), THIRD_PARTY);
const signingReadme = signing
	? '\n## Optional signing worker\nThe worker includes signature verification and explicit local signing. Signing needs an operator-owned YAMPDF_SIGNER_CONFIG. This archive contains no signing identities or configuration. OpenSSL 3 shared libraries must be installed locally.\n'
	: '';
const README = source ? `# YamPdf C and C++ SDK ${coreVersion}

This SDK targets Linux x86-64 glibc. It exports ABI ${compatibility.abiVersion} and
uses the shared C ABI from both C99 and C++11.

\`\`\`cmake
find_package(YamPdf CONFIG REQUIRED)
target_link_libraries(my_target PRIVATE YamPdf::YamPdf)
\`\`\`

Pass the extracted SDK directory as \`-DCMAKE_PREFIX_PATH\` when configuring your
project, and include \`<yampdf.h>\`. Run \`sha256sum --check SHA256SUMS\` from the
SDK directory to verify the extracted files.

For HTML rendering, \`./yampdf-engine ensure managed\` prepares the pinned browser
in your user cache. The library uses the verified activation and can reuse it
with \`YAMPDF_OFFLINE=1\`. SCSS/Sass uses the separately managed runtime. The
runtime pin manifests are in \`core/toolchain/\`.

See the [CMake example](https://github.com/CartagoGit/yampdf/tree/${source.commit}/product/yampdf/core/tests/fixtures/native-sdk)
and [packaging guide](https://github.com/CartagoGit/yampdf/blob/${source.commit}/docs/packaging.md)
for version selection and ownership. \`native-sdk.json\` identifies the core
version, target and source. \`native-core.cdx.json\` records the locked native
dependency graph and the library digest.
` : `# YamPdf ${VERSION} — ${TARGET} ${variant} SDK (${lifecycleStage}, contract v${contractVersion})

## Layout
- yampdf-worker      Rust worker (protocol v${workerProtocolVersion}, stdin JSON jobs -> framed PDF)
- yampdf-engine      native engine manager (status/ensure/pin)
- libyampdf.so       Rust core C ABI (available to the TS native client on Bun)
- include/yampdf.h   C header for the ABI
- lib/cmake/YamPdf   CMake package config and exact SDK version
- ${NATIVE_CORE_SBOM_FILE}   CycloneDX inventory for the native C ABI library
- core/contract/     neutral contract schema (implementation is Rust)
- bindings/ts|python|php   functional wrappers over the worker; TS includes ESM, CJS and declarations
- bindings/go|dotnet|java  Git-only worker SDK source distributions
- bindings/java      Java 17 worker SDK (archive version ${aggregate?.packagedJavaVersion ?? 'not included'}; source POM remains 0.1.0-SNAPSHOT), bundled with an offline archive-local JAR consumer path
- runtime/dart-sass/src/   pinned Dart runtime, Sass snapshot and MIT license
- LICENSE, THIRD-PARTY.md, licenses/, SHA256SUMS

## Requirements (slim = no bundled HTML runtime)
- Engine: the first valid HTML render in an installed layout provisions the
  exact verified browser pin (${chromeToolchain.version}) in the private user cache.
  Later calls reuse the verified activation. No browser is bundled.
  YAMPDF_ENGINE is an optional approved override. Explicit pinned/offline render
  policies never download; a cold cache returns ENGINE_UNAVAILABLE. Recognized
  source checkouts and explicit legacy layouts retain their pinned default.
  Never a PATH search, never a download on import or for pure PDF operations.
- Pure PDF operations (merge, split, inspect, and compose) run in the native
  core. SCSS/Sass compilation uses the pinned package-local Dart Sass runtime.
  The installed worker uses neither Docker nor Bun.
- TS binding: Node >=18 ESM or CommonJS with declarations (Bun remains optional
  for direct native FFI calls). Python: >=3.8 stdlib. PHP: >=7.4 (no artificial upper bound).

${signingReadme}## Smoke
  ./yampdf-worker <<< '{"contractVersion":0,"operation":"render","html":"<p>hi</p>","size":"A5"}' > frame.bin
`;
writeFileSync(join(STAGE, 'README.md'), README);

// Checksums over every shipped file (relative paths).
const files: string[] = [];
(function walk(d: string) {
	for (const e of readdirSync(d)) {
		const p = join(d, e);
		if (statSync(p).isDirectory()) walk(p); else files.push(relative(STAGE, p));
	}
})(STAGE);
files.sort();
if (nativeSdk) {
	const expected = [
		'LICENSE', 'README.md', 'THIRD-PARTY.md', 'native-sdk.json', NATIVE_CORE_SBOM_FILE,
		'yampdf-engine', 'libyampdf.so', 'include/yampdf.h',
		'lib/cmake/YamPdf/YamPdfConfig.cmake', 'lib/cmake/YamPdf/YamPdfConfigVersion.cmake',
		'core/contract/job.schema.json', 'core/contract/compatibility.json',
		'core/toolchain/chrome-headless-shell.json', 'core/toolchain/dart-sass.json',
		...nativeNotices.keys(),
		...['LICENSE-MIT', 'LICENSE-APACHE', 'LICENSE-IJG'].map((file) => `${jpegNotices}/${file}`),
		...['LICENSE-MIT', 'LICENSE-APACHE'].map((file) => `${jpegDecoderNotices}/${file}`),
	].sort();
	if (files.length !== expected.length || files.some((path, index) => path !== expected[index])) {
		throw new Error('Native SDK archive has unexpected or missing members');
	}
}
const sums = spawnSync('sha256sum', files, { cwd: STAGE, encoding: 'utf8' });
if (sums.status !== 0) { console.error('sha256sum failed'); process.exit(1); }
writeFileSync(join(STAGE, 'SHA256SUMS'), sums.stdout);

// 6. TAR.
const tarPath = join(DIST, `${NAME}.tar.gz`);
const pendingTar = `${tarPath}.${process.pid}.tmp`;
try {
	const reproducible = nativeSdk ? ['--sort=name', '--mtime=@0', '--owner=0', '--group=0', '--numeric-owner'] : [];
	run('tar', [...reproducible, '-czf', pendingTar, '-C', DIST, NAME]);
	verifyNativeNoticeArchive(pendingTar, NAME, nativeNotices, readFileSync(join(ROOT, 'LICENSE')));
	renameSync(pendingTar, tarPath);
} finally {
	rmSync(pendingTar, { force: true });
}
const size = (statSync(tarPath).size / 1024 / 1024).toFixed(1);
console.log(`built ${tarPath} (${size} MB)`);
console.log(nativeSdk ? `native SDK: ${statSync(tarPath).size} bytes, source ${source?.commit}`
	: 'slim: engine NOT bundled (license review pending for full).');
