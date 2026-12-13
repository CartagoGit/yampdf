import { spawnSync } from 'node:child_process';
import componentCatalog from '../../../releases/components.json';
import distribution from '../../../releases/distribution.json';
import { githubRepository } from '../release/engine/release-publication.service.ts';
import { parseReleaseTag, ROOT } from '../release/engine/registry.helper.ts';
import type { ComponentDef } from '../release/engine/registry.helper.ts';
import type { CommandRunner } from '../release/release.script.ts';

const workflow = 'registry-candidate.yml';
const components: Readonly<Record<string, ComponentDef>> = componentCatalog.components;
const formats: Readonly<Record<string, { readonly format: string; readonly plannedRegistry?: string }>> = distribution.candidateFormats;
const usage = `Usage: bun run distribution -- <plan|stage> --component=ID --tag=TAG --promotion=PR

plan   Print the registry destination and exact staging inputs. Works offline.
stage  Dispatch the existing read-only Registry candidate workflow via GitHub CLI.

Components: ${Object.keys(formats).join(', ')}
Use an existing annotated component tag and the merged release PR number.`;

interface DistributionPlan {
	readonly workflow: string;
	readonly destination: string;
	readonly format: string;
	readonly version: string;
	readonly inputs: { readonly component: string; readonly tag: string; readonly promotion: string };
}

const commandRunner: CommandRunner = (command, args, cwd = ROOT) => {
	const result = spawnSync(command, args, { cwd, encoding: 'utf8' });
	return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? String(result.error ?? '') };
};

function inputsFor(flags: readonly string[]): DistributionPlan {
	const inputs = new Map<string, string>();
	for (const flag of flags) {
		const [, key, value] = /^--(component|tag|promotion)=(\S+)$/u.exec(flag) ?? [];
		if (!key || !value) throw new Error(`Unknown distribution argument: ${flag.split('=', 1)[0]}`);
		if (inputs.has(key)) throw new Error(`Duplicate --${key}`);
		inputs.set(key, value);
	}
	const component = inputs.get('component');
	const tag = inputs.get('tag');
	const promotion = inputs.get('promotion');
	if (!component || !tag || !promotion) throw new Error('Supply --component, --tag and --promotion');
	if (!Object.hasOwn(formats, component) || !Object.hasOwn(components, component)) {
		throw new Error(`Unknown registry component: ${component}`);
	}
	const definition = components[component]!;
	const format = formats[component]!;
	const parsedTag = parseReleaseTag(tag);
	const nestedGoPrefix = definition.goModuleRepository ? `${definition.path}/v` : undefined;
	if (!parsedTag || !definition.tagPrefix || (parsedTag.prefix !== definition.tagPrefix && parsedTag.prefix !== nestedGoPrefix)
		|| parsedTag.version === '0.0.0') throw new Error(`Expected an exact component tag starting with ${definition.tagPrefix}`);
	if (!/^[1-9]\d*$/u.test(promotion) || !Number.isSafeInteger(Number(promotion))) {
		throw new Error('Supply a positive merged promotion PR number');
	}
	const destination = definition.registry ?? format.plannedRegistry;
	if (!destination) throw new Error(`No registry destination configured for ${component}`);
	return { workflow, destination, format: format.format, version: parsedTag.version, inputs: { component, tag, promotion } };
}

function runCommand(runner: CommandRunner, command: string, args: readonly string[]): string {
	const result = runner(command, args, ROOT);
	if (result.status !== 0) throw new Error(`${command} ${args[0]} failed: ${result.stderr.trim()}`);
	return result.stdout.trim();
}

export function distributionOperator(argv: readonly string[], runner = commandRunner): string {
	const [action, ...flags] = argv[0] === '--' ? argv.slice(1) : argv;
	if (!action || (action === '--help' && flags.length === 0)) return usage;
	if (action !== 'plan' && action !== 'stage') throw new Error(`Unknown distribution action: ${action}\n${usage}`);
	const plan = inputsFor(flags);
	if (action === 'plan') return JSON.stringify(plan, null, 2);

	const repository = githubRepository(runCommand(runner, 'git', ['remote', 'get-url', 'origin']));
	const ref = runCommand(runner, 'gh', ['repo', 'view', repository, '--json', 'defaultBranchRef', '--jq', '.defaultBranchRef.name']);
	if (!ref || ref === 'null') throw new Error(`Cannot determine the default branch of ${repository}`);
	return runCommand(runner, 'gh', [
		'workflow', 'run', plan.workflow, '--repo', repository, '--ref', ref,
		...Object.entries(plan.inputs).flatMap(([key, value]) => ['--raw-field', `${key}=${value}`]),
	]);
}

if (import.meta.main) {
	try {
		const output = distributionOperator(process.argv.slice(2));
		console.log(output || 'Registry candidate staging dispatched. Check the Registry candidate workflow in GitHub Actions.');
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
