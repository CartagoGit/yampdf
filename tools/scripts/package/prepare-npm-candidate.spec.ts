import { expect, test } from 'bun:test';
import { prepareNpmCandidate } from './prepare-npm-candidate.script.ts';

function withWorkerInputs(run: () => void): void {
	const before = process.env.YAMPDF_RELEASE_WORKER_DIR;
	process.env.YAMPDF_RELEASE_WORKER_DIR = '/synthetic/verified-release-workers';
	try { run(); } finally {
		if (before === undefined) delete process.env.YAMPDF_RELEASE_WORKER_DIR;
		else process.env.YAMPDF_RELEASE_WORKER_DIR = before;
	}
}

test('native activation is verified after ensure and before preparing a TS candidate receipt', () => withWorkerInputs(() => {
	const calls: string[][] = [];
	expect(prepareNpmCandidate((command, args) => { calls.push([command, ...args]); return { status: 0 }; })).toBe(0);
	const ensure = calls.findIndex(args => args.join(' ') === 'bun run fetch-engine');
	const verify = calls.findIndex(args => args.join(' ') === 'bun run fetch-engine verify');
	const receipt = calls.findIndex(args => args.includes('--prepare-component=ts'));
	expect(ensure).toBeGreaterThan(-1);
	expect(verify).toBe(ensure + 1);
	expect(receipt).toBe(verify + 1);
}));

test('a rejected native activation stops before candidate packaging and preserves the failure status', () => withWorkerInputs(() => {
	const calls: string[][] = [];
	const result = prepareNpmCandidate((command, args) => {
		calls.push([command, ...args]);
		return { status: args.includes('verify') ? 7 : 0 };
	});
	expect(result).toBe(7);
	expect(calls.some(args => args.includes('--prepare-component=ts'))).toBe(false);
}));

test('missing verified worker inputs start no install, compiler or download command', () => {
	const before = process.env.YAMPDF_RELEASE_WORKER_DIR;
	delete process.env.YAMPDF_RELEASE_WORKER_DIR;
	let calls = 0;
	try {
		expect(() => prepareNpmCandidate(() => { calls++; return { status: 0 }; })).toThrow('verified worker assets');
		expect(calls).toBe(0);
	} finally { if (before !== undefined) process.env.YAMPDF_RELEASE_WORKER_DIR = before; }
});

test('a failed verification process does not become a package receipt', () => withWorkerInputs(() => {
	let packaged = false;
	expect(() => prepareNpmCandidate((_command, args) => {
		if (args.includes('verify')) return { status: null, error: new Error('synthetic process failure') };
		packaged ||= args.includes('--prepare-component=ts');
		return { status: 0 };
	})).toThrow('synthetic process failure');
	expect(packaged).toBe(false);
}));
