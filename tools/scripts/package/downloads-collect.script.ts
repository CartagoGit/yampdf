import { parseArgs } from 'node:util';
import { collectDownloadSnapshot } from '../../../libs/package-downloads/downloads.service.ts';
import { resolvePackageIdentities } from '../../../libs/package-downloads/downloads.registry.ts';

const usage = 'Usage: bun tools/scripts/package/downloads-collect.script.ts [--days 1..90]';

export function requestedWindow(days: number, now = new Date()): { start: string; end: string } {
	if (!Number.isSafeInteger(days) || days < 1 || days > 90) throw new RangeError('--days must be an integer from 1 to 90');
	const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 86_400_000);
	const start = new Date(end.getTime() - (days - 1) * 86_400_000);
	return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

export async function collectFromRepository(args: readonly string[], root = process.cwd(), now = new Date()) {
	const { values, positionals } = parseArgs({ args: [...args], allowPositionals: true, options: { days: { type: 'string' }, help: { type: 'boolean' } } });
	if (values.help) return usage;
	if (positionals.length) throw new Error(usage);
	const days = values.days === undefined ? 30 : Number(values.days);
	if (!Number.isSafeInteger(days) || days < 1 || days > 90) throw new RangeError('--days must be an integer from 1 to 90');
	const packages = resolvePackageIdentities(root);
	const typescript = packages.find(({ componentId }) => componentId === 'ts');
	const projectReleaseIdentity = typescript?.projectReleaseTag && typescript.projectReleaseCommit && typescript.projectReleaseIdentitySource
		? { tag: typescript.projectReleaseTag, commit: typescript.projectReleaseCommit, source: typescript.projectReleaseIdentitySource }
		: null;
	return collectDownloadSnapshot(packages, requestedWindow(days, now), { now: () => now, projectReleaseIdentity });
}

if (import.meta.main) {
	try {
		const result = await collectFromRepository(process.argv.slice(2));
		console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
