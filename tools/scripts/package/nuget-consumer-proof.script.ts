/** Read-only hosted NuGet consumer invocation, retaining the exact historical proof bytes. */
import { writeFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { parseArgs } from 'node:util';
import { proveNugetConsumer } from './nuget-consumer-proof.service.ts';

export function parseNugetConsumerArgs(args: readonly string[]) {
	const { values, positionals } = parseArgs({ args: [...args], options: { live: { type: 'boolean' }, candidate: { type: 'string' }, tag: { type: 'string' },
		promotion: { type: 'string' }, origin: { type: 'string' }, output: { type: 'string' } }, strict: true });
	if (positionals.length || values.live !== true || !values.candidate || !values.tag || !/^[1-9]\d*$/u.test(values.promotion ?? '')
		|| !Number.isSafeInteger(Number(values.promotion)) || (values.origin !== 'private' && values.origin !== 'public')
		|| !values.output || !isAbsolute(values.output) || !values.output.endsWith('.json')) throw new Error('Provide --live --candidate=DIR --tag=dotnet/vVERSION --promotion=PR --origin=private|public --output=ABS_NEW_JSON');
	return { origin: values.origin, output: values.output, request: { directory: values.candidate, tag: values.tag, promotion: Number(values.promotion), apply: false } } as const;
}
if (import.meta.main) {
	try {
		const args = parseNugetConsumerArgs(process.argv.slice(2));
		const result = await proveNugetConsumer(args.origin, args.request);
		writeFileSync(args.output, result.bytes, { flag: 'wx', mode: 0o600 });
	} catch (error) { console.error(error instanceof Error ? error.message : 'Ordinary NuGet consumer proof failed'); process.exitCode = 1; }
}
