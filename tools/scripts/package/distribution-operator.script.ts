import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import catalog from '../../../releases/components.json';
import distribution from '../../../releases/distribution.json';
import { tryParseVersion } from '../release/engine/version.helper.ts';

const repository = 'CartagoGit/yampdf';
const workflow = 'registry-candidate.yml';
const branch = 'develop';
const usage = 'Usage: bun run distribution -- COMPONENT VERSION MERGED_PR [--stage]\n'
	+ '       bun run distribution -- COMPONENT VERSION MERGED_PR --candidate DIRECTORY --commit SHA\n'
	+ `Components: ${Object.keys(distribution.candidateFormats).join(', ')}\n`
	+ 'The default prints the staging plan. --stage requests the read-only GitHub Actions registry candidate.\n'
	+ '--candidate verifies a local candidate and prints an offline release asset plan.';

type Component = keyof typeof distribution.candidateFormats;
const runWorkflow = (args: readonly string[]): string => execFileSync('gh', args, {
	encoding: 'utf8', timeout: 30_000, stdio: ['ignore', 'pipe', 'inherit'],
}).trim();

export function runDistribution(args: readonly string[], dispatch = runWorkflow) {
	const { values, positionals } = parseArgs({
		args: [...args], allowPositionals: true,
		options: {
			stage: { type: 'boolean' }, help: { type: 'boolean' },
			candidate: { type: 'string' }, commit: { type: 'string' },
		},
	});
	if (values.help) return usage;
	if (positionals.length !== 3) throw new Error(usage);
	const [component, version, promotion] = positionals as [string, string, string];
	if (!Object.hasOwn(distribution.candidateFormats, component)) throw new Error(`Unsupported distribution component: ${component}`);
	const id = component as Component;
	const parsedVersion = tryParseVersion(version);
	if (!parsedVersion || version === '0.0.0') throw new Error('Supply an exact component release version');
	if (!/^[1-9]\d*$/u.test(promotion) || !Number.isSafeInteger(Number(promotion))) {
		throw new Error('Supply the merged develop-to-main promotion PR number');
	}

	const { tagPrefix } = catalog.components[id];
	const tag = `${tagPrefix}${version}`;
	const plan = {
		repository, workflow, branch, component, version, tag, promotion: Number(promotion),
		format: distribution.candidateFormats[id].format,
	};
	if (values.candidate !== undefined || values.commit !== undefined) {
		if (values.stage || !values.candidate || !values.commit) {
			throw new Error('Supply --candidate and --commit together without --stage');
		}
		const { candidate, commit } = values;
		return import('./registry-candidate.script.ts')
			.then(({ planRegistryReleaseAssets }) => planRegistryReleaseAssets(candidate, { ...plan, commit }))
			.then((attachment) => ({ action: 'attachment-plan', ...plan, attachment }));
	}
	if (!values.stage) return { action: 'plan', ...plan };

	const run = dispatch(['workflow', 'run', workflow, '--repo', repository, '--ref', branch,
		'-f', `component=${component}`, '-f', `tag=${tag}`, '-f', `promotion=${promotion}`]);
	return { action: 'stage', ...plan, ...(run && { run }) };
}

if (import.meta.main) {
	try {
		const result = await runDistribution(process.argv.slice(2));
		console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
