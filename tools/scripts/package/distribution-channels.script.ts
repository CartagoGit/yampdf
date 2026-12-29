import { parseArgs } from 'node:util';
import distribution from '../../../releases/distribution.json';
import { resolvePackageDistributions } from '../../../libs/package-downloads/downloads.registry.ts';

const channels = distribution.secondaryChannels;
const components = new Set(Object.values(channels).map(row => row.component));
const usage = `Usage: bun tools/scripts/package/distribution-channels.script.ts [--json] [--component ${[...components].join('|')}]
Read-only local distribution plan. See docs/distribution-channels.md for owner setup.`;

export function channelPlan(args: readonly string[]): string {
	const { values } = parseArgs({ args: [...args], allowPositionals: false, options: {
		help: { type: 'boolean' }, json: { type: 'boolean' }, component: { type: 'string' },
	} });
	if (values.help) return usage;
	if (values.component !== undefined && !components.has(values.component)) throw new Error(usage);
	const rows = resolvePackageDistributions().flatMap(({ identity: { componentId }, secondaryChannels }) => {
		if (values.component && componentId !== values.component) return [];
		return (secondaryChannels ?? []).map(channel => {
			const definition = channels[channel.id];
			return {
				...definition, ...channel,
				nextStep: channel.status === 'verified' ? null : definition.nextStep,
			};
		});
	});
	if (values.json) return JSON.stringify(rows, null, 2);
	return rows.map(row => [
		`${row.component} · ${row.title} · ${row.packageName} · ${row.status}`,
		`Target ${row.targetVersion ?? 'unreleased'}${'build' in row ? ` (build ${row.build})` : ''} · Setup ${row.setup} · Authorization ${row.authorized ? 'granted' : 'required'}`,
		row.nextStep ?? row.url,
	].join('\n')).join('\n\n');
}

if (import.meta.main) {
	try { console.log(channelPlan(process.argv.slice(2))); }
	catch (error) {
		console.error(error instanceof Error ? error.message : usage);
		process.exitCode = 1;
	}
}
