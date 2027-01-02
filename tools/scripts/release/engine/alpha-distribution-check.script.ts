import { assertLifecyclePublicDistributionAt } from './alpha-distribution-gate.service.ts';
import { ROOT } from './git.helper.ts';
import { lifecycleStageAt } from './lifecycle.helper.ts';

if (import.meta.main) {
	try {
		const [revision, extra] = process.argv.slice(2);
		if (!revision || !/^[a-f0-9]{40}$/u.test(revision) || extra !== undefined) {
			throw new Error('Usage: alpha-distribution-check.script.ts EXACT_COMMIT');
		}
		assertLifecyclePublicDistributionAt(revision, lifecycleStageAt(revision, ROOT), ROOT);
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
