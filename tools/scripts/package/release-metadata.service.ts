import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tryParseVersion } from '../release/engine/version.helper.ts';

/** Require a canonical release identity before using it as archive metadata. */
export function requireArchiveReleaseVersion(value: unknown, name: string): string {
	if (typeof value !== 'string' || !tryParseVersion(value)) {
		throw new Error(`${name} requires a canonical Release Engine version`);
	}
	return value;
}

/** Validate that local SDK package metadata reflects Release Engine state. */
export function assertSdkVersionsMatchLedger(
	components: Record<string, { version: string } | undefined>,
	versions: Record<string, string>,
): void {
	for (const id of ['go', 'dotnet', 'java']) {
		const ledgerVersion = versions[id] ?? '0.0.0';
		const packagedVersion = components[id]?.version;
		if (packagedVersion !== ledgerVersion) {
			throw new Error(`${id} package metadata is ${packagedVersion ?? '(missing)'}; release ledger says ${ledgerVersion}`);
		}
	}
}

function requireRuntimeConstraint(value: unknown, runtime: string): string {
	if (typeof value !== 'string' || value.length === 0 || value !== value.trim() || /[`\u0000-\u001f\u007f]/u.test(value)) {
		throw new Error(`The slim archive requires a single-line ${runtime} runtime constraint`);
	}
	return value;
}

/** Read the metadata shipped in the aggregate SDK, independently of registry status. */
export function slimArchiveSdkMetadata(stage: string, packagedJavaVersion: string | null) {
	const bindings = join(stage, 'bindings');
	const ts = JSON.parse(readFileSync(join(bindings, 'ts/package.json'), 'utf8')) as { engines?: { node?: unknown } };
	const python = Bun.TOML.parse(readFileSync(join(bindings, 'python/pyproject.toml'), 'utf8')) as {
		project?: { 'requires-python'?: unknown };
	};
	const php = JSON.parse(readFileSync(join(bindings, 'php/composer.json'), 'utf8')) as { require?: { php?: unknown } };

	const optionalBindings: string[] = ([
		['go/go.mod', '- bindings/go       Go worker SDK source'],
		['dotnet/src/YamPdf.csproj', '- bindings/dotnet   .NET worker SDK source'],
	] as const).filter(([manifest]) => statSync(join(bindings, manifest), { throwIfNoEntry: false })?.isFile())
		.map(([, line]) => line);
	if (packagedJavaVersion !== null) {
		const version = requireArchiveReleaseVersion(packagedJavaVersion, 'Java archive');
		if (!statSync(join(bindings, 'java/lib/yampdf-java.jar'), { throwIfNoEntry: false })?.isFile()) {
			throw new Error('Java archive metadata requires the staged YamPdf JAR');
		}
		optionalBindings.push(`- bindings/java     Java worker SDK source and offline JAR (archive version ${version})`);
	}
	return {
		node: requireRuntimeConstraint(ts.engines?.node, 'Node'),
		python: requireRuntimeConstraint(python.project?.['requires-python'], 'Python'),
		php: requireRuntimeConstraint(php.require?.php, 'PHP'),
		optionalBindings,
	};
}
