#!/usr/bin/env bun
// Generate or verify Go, .NET and Java public API snapshots in the pinned toolbox.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { productPaths } from '../../../../libs/native/product-path.helper.ts';
import { parseJavaToolchainPin } from '../../../../libs/native/java-toolchain.helper.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const PRODUCT = productPaths(ROOT);
const CACHE = join(ROOT, '.cache/yampdf/sdk-api-snapshot');
const CHECK = process.argv.slice(2);
if (CHECK.some((argument) => argument !== '--check') || CHECK.length > 1) {
	throw new Error('usage: bun tools/scripts/release/engine/sdk-api-snapshot.script.ts [--check]');
}
if (!PRODUCT.bindings.go || !PRODUCT.bindings.dotnet || !PRODUCT.bindings.java) {
	throw new Error('Go, .NET and Java bindings must be registered before generating SDK API snapshots');
}

mkdirSync(join(CACHE, 'empty-nuget'), { recursive: true });
mkdirSync(join(CACHE, 'home'), { recursive: true });
const containerCache = '/work/.cache/yampdf/sdk-api-snapshot';
const goSnapshot = `${containerCache}/go-api.snapshot.json`;
const dotnetSnapshot = `${containerCache}/dotnet-api.snapshot.json`;
const javaSnapshot = `${containerCache}/java-api.snapshot.json`;
const sdkProject = `/work/${relativeToRoot(join(PRODUCT.bindings.dotnet, 'src/YamPdf.csproj'))}`;
const toolProject = '/work/tools/dotnet/api-snapshot/ApiSnapshot.csproj';
const sdkIntermediate = `${containerCache}/obj/dotnet-sdk/`;
const toolIntermediate = `${containerCache}/obj/dotnet-tool/`;
const sdkOutput = `${containerCache}/bin/dotnet-sdk/`;
const toolOutput = `${containerCache}/bin/dotnet-tool/`;
const emptyFeed = `${containerCache}/empty-nuget`;
const packageCache = `${containerCache}/nuget`;
const javaSdkClasses = `${containerCache}/java/sdk-classes`;
const javaToolClasses = `${containerCache}/java/tool-classes`;
const javaSourceRoot = `/work/${relativeToRoot(PRODUCT.bindings.java)}`;
const toolboxJavaVersion = /ARG JAVA_RELEASE=(\d+\.\d+\.\d+\.\d+)/.exec(readFileSync(join(ROOT, 'docker/toolbox/Dockerfile'), 'utf8'))?.[1];
const javaPom = readFileSync(join(PRODUCT.bindings.java, 'pom.xml'), 'utf8');
const { jacksonCoreSha256: jacksonSha } = parseJavaToolchainPin(javaPom);
if (!toolboxJavaVersion) throw new Error('toolbox must pin the Java toolchain');

const command = [
	'go -C /work/tools/go/api-snapshot run ./cmd/apisnap -output ' + goSnapshot,
	`dotnet restore ${sdkProject} --source ${emptyFeed} --packages ${packageCache} -p:NuGetAudit=false -p:BaseIntermediateOutputPath=${sdkIntermediate} -p:MSBuildProjectExtensionsPath=${sdkIntermediate}`,
	`dotnet build ${sdkProject} --configuration Release --no-restore --nologo -p:NuGetAudit=false -p:BaseIntermediateOutputPath=${sdkIntermediate} -p:MSBuildProjectExtensionsPath=${sdkIntermediate} -p:OutputPath=${sdkOutput}`,
	`dotnet restore ${toolProject} --source ${emptyFeed} --packages ${packageCache} -p:NuGetAudit=false -p:BaseIntermediateOutputPath=${toolIntermediate} -p:MSBuildProjectExtensionsPath=${toolIntermediate}`,
	`dotnet build ${toolProject} --configuration Release --no-restore --nologo -p:NuGetAudit=false -p:BaseIntermediateOutputPath=${toolIntermediate} -p:MSBuildProjectExtensionsPath=${toolIntermediate} -p:OutputPath=${toolOutput}`,
	`dotnet ${toolOutput}ApiSnapshot.dll ${sdkOutput}YamPdf.dll > ${dotnetSnapshot}`,
	'test "$(javac -version 2>&1)" = "javac $JAVA_EXPECTED_VERSION"',
	'printf "%s  /opt/yampdf/java/jackson-core.jar\\n" "$JACKSON_CORE_SHA256" | sha256sum --check -',
	'rm -rf -- "$JAVA_SDK_CLASSES" "$JAVA_TOOL_CLASSES"',
	'mkdir -p "$JAVA_SDK_CLASSES" "$JAVA_TOOL_CLASSES"',
	'javac --release 17 -proc:none -cp /opt/yampdf/java/jackson-core.jar -d "$JAVA_SDK_CLASSES" "$JAVA_SOURCE_ROOT/src/main/java/io/yampdf/InlinePdfLimitsConstant.java" "$JAVA_SOURCE_ROOT/src/main/java/io/yampdf/YamPdfException.java" "$JAVA_SOURCE_ROOT/src/main/java/io/yampdf/WorkerEnvironmentConstant.java" "$JAVA_SOURCE_ROOT/src/main/java/io/yampdf/WorkerTransportService.java" "$JAVA_SOURCE_ROOT/src/main/java/io/yampdf/YamPdfClient.java"',
	'javac --release 17 -proc:none -cp /opt/yampdf/java/jackson-core.jar -d "$JAVA_TOOL_CLASSES" /work/tools/java/api-snapshot/ApiSnapshot.java',
	`java -cp "$JAVA_TOOL_CLASSES:$JAVA_SDK_CLASSES:/opt/yampdf/java/jackson-core.jar" ApiSnapshot "$JAVA_SDK_CLASSES" > ${javaSnapshot}`,
].join('\n');
const uid = process.getuid?.() ?? 1000;
const gid = process.getgid?.() ?? 1000;
const env = [
	`HOME=${containerCache}/home`,
	`DOTNET_CLI_HOME=${containerCache}/home`,
	'DOTNET_CLI_TELEMETRY_OPTOUT=1',
	'DOTNET_GENERATE_ASPNET_CERTIFICATE=false',
	'DOTNET_NOLOGO=1',
	'DOTNET_SKIP_FIRST_TIME_EXPERIENCE=1',
	`NUGET_PACKAGES=${packageCache}`,
	`GOCACHE=${containerCache}/go-cache`,
	`GOMODCACHE=${containerCache}/go-mod-cache`,
	'GOPROXY=off',
	'GOSUMDB=off',
	'GOTOOLCHAIN=local',
	`JAVA_EXPECTED_VERSION=${toolboxJavaVersion}`,
	`JACKSON_CORE_SHA256=${jacksonSha}`,
	`JAVA_SOURCE_ROOT=${javaSourceRoot}`,
	`JAVA_SDK_CLASSES=${javaSdkClasses}`,
	`JAVA_TOOL_CLASSES=${javaToolClasses}`,
];
const result = spawnSync('/usr/bin/docker', [
	'run', '--rm', '--network=none', '--user', `${uid}:${gid}`,
	'-v', `${ROOT}:/work`, '-w', '/work',
	...env.flatMap((entry) => ['-e', entry]),
	'yampdf-toolbox:latest', 'bash', '-euc', command,
], { cwd: ROOT, encoding: 'utf8', stdio: 'inherit', timeout: 300_000 });
if (result.error || result.status !== 0) {
	throw new Error(`SDK API snapshot toolbox failed: ${result.error ?? `exit ${result.status ?? result.signal}`}`);
}

const generated = [
	[join(PRODUCT.bindings.go, 'api.snapshot.json'), readFileSync(join(CACHE, 'go-api.snapshot.json'), 'utf8')],
	[join(PRODUCT.bindings.dotnet, 'api.snapshot.json'), readFileSync(join(CACHE, 'dotnet-api.snapshot.json'), 'utf8')],
	[join(PRODUCT.bindings.java, 'api.snapshot.json'), `${JSON.stringify(JSON.parse(readFileSync(join(CACHE, 'java-api.snapshot.json'), 'utf8')), null, 2)}\n`],
] as const;
for (const [path, contents] of generated) {
	if (CHECK.length === 1) {
		if (readFileSync(path, 'utf8') !== contents) throw new Error(`SDK API snapshot is stale: ${path}`);
	} else {
		writeFileSync(path, contents);
	}
}

function relativeToRoot(path: string): string {
	return path.slice(ROOT.length + 1).replaceAll('\\', '/');
}
