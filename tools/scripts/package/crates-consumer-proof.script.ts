/** Read-only hosted Cargo proof entry point; matrix consumers call the shared service directly. */
import { parseArgs } from 'node:util';
import { planRegistryPublication } from './registry-publication-plan.script.ts';
import { proveCratesConsumer } from './crates-consumer-proof.service.ts';

export function parseCratesConsumerArgs(args: readonly string[]) {
	const { values, positionals } = parseArgs({ args: [...args], options: { live: { type: 'boolean' }, candidate: { type: 'string' }, tag: { type: 'string' }, promotion: { type: 'string' } }, strict: true });
	if (positionals.length || values.live !== true || !values.candidate || !values.tag || !/^[1-9]\d*$/u.test(values.promotion ?? '') || !Number.isSafeInteger(Number(values.promotion)))
		throw new Error('Provide --live --candidate=DIR --tag=core/vVERSION --promotion=PR');
	return { directory: values.candidate, tag: values.tag, promotion: Number(values.promotion) };
}

export function cratesWorkflowIdentity(env: NodeJS.ProcessEnv) {
	const workflowCommit = env.GITHUB_SHA ?? '';
	const run = Number(env.GITHUB_RUN_ID), attempt = Number(env.GITHUB_RUN_ATTEMPT);
	if (env.GITHUB_ACTIONS !== 'true' || env.GITHUB_REPOSITORY !== 'CartagoGit/yampdf' || env.GITHUB_REF !== 'refs/heads/main'
		|| env.GITHUB_WORKFLOW_REF !== 'CartagoGit/yampdf/.github/workflows/publish-crates.yml@refs/heads/main'
		|| !/^[a-f0-9]{40}$/u.test(workflowCommit) || ![run, attempt].every(n => Number.isSafeInteger(n) && n > 0))
		throw new Error('Hosted Cargo proof requires exact canonical workflow identity');
	return { workflowCommit, run, attempt };
}

if (import.meta.main) {
	try {
		const request = parseCratesConsumerArgs(process.argv.slice(2));
		const workflow = cratesWorkflowIdentity(process.env);
		const plan = await planRegistryPublication('core', request);
		const admitted = plan.verifiedCandidate;
		if (!admitted || admitted.archives.length !== 1 || plan.registry !== 'crates.io' || plan.onboarding.package !== 'yampdf'
			|| admitted.archives[0]?.name !== `yampdf-${admitted.version}.crate`) throw new Error('Certified crate admission failed');
		const proof = await proveCratesConsumer({ version: admitted.version, commit: admitted.commit, archiveSha256: admitted.archives[0].sha256 });
		console.log(JSON.stringify({ ...proof, promotion: admitted.promotion, certifiedCandidate: admitted.certifiedCandidate, ...workflow }, null, 2));
	} catch (error) { console.error(error instanceof Error ? error.message : 'Public Cargo consumer proof failed'); process.exitCode = 1; }
}
