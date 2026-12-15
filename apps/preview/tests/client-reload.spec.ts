import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClientReload, type ClientInputWatches, type ClientReloadActivity } from '../src/server/client-reload.service.ts';

function signal() {
	let resolve!: () => void;
	const promise = new Promise<void>((complete) => { resolve = complete; });
	return { promise, resolve };
}

test('coalesces additional edits during one active rebuild into the latest input state', async () => {
	const dir = mkdtempSync(join(tmpdir(), 'yampdf-client-reload-'));
	const path = join(dir, 'input.ts');
	writeFileSync(path, 'initial');
	const inputs: ClientInputWatches = new Map([[dir, { files: new Set(['input.ts']), recoverDirectory: false }]]);
	const firstStarted = signal();
	const finishFirst = signal();
	const secondFinished = signal();
	const received: string[] = [];
	const errors: unknown[] = [];
	let active = 0;
	let peak = 0;
	const reload = createClientReload({
		watchedInputs: () => inputs,
		async rebuild() {
			active++;
			peak = Math.max(peak, active);
			received.push(readFileSync(path, 'utf8'));
			if (received.length === 1) {
				firstStarted.resolve();
				await finishFirst.promise;
			}
			active--;
			if (received.length === 2) secondFinished.resolve();
		},
		reportError(error) { errors.push(error); },
	});
	try {
		reload.initialize();
		writeFileSync(path, 'first');
		reload.inputHint();
		await firstStarted.promise;
		writeFileSync(path, 'superseded');
		writeFileSync(path, 'latest');
		// No second native hint. Post-build reconciliation retains this edit.
		finishFirst.resolve();
		await secondFinished.promise;
		reload.inputHint();
		reload.inputHint();
		await Bun.sleep(200);
		expect(received).toEqual(['first', 'latest']);
		expect(peak).toBe(1);
		expect(errors).toEqual([]);
	} finally {
		finishFirst.resolve();
		reload.stop();
		rmSync(dir, { recursive: true, force: true });
	}
});

test('waits for an active rebuild after stopping new reload scheduling', async () => {
	const dir = mkdtempSync(join(tmpdir(), 'yampdf-client-stop-'));
	const path = join(dir, 'input.ts');
	writeFileSync(path, 'initial');
	const inputs: ClientInputWatches = new Map([[dir, { files: new Set(['input.ts']), recoverDirectory: false }]]);
	const started = signal();
	const finish = signal();
	let builds = 0;
	const reload = createClientReload({
		watchedInputs: () => inputs,
		async rebuild() {
			builds++;
			started.resolve();
			await finish.promise;
		},
		reportError(error) { throw error; },
	});
	try {
		reload.initialize();
		writeFileSync(path, 'changed');
		reload.inputHint();
		await started.promise;
		reload.stop();
		let idle = false;
		const quiescence = reload.waitForIdle().then(() => { idle = true; });
		await Promise.resolve();
		expect(idle).toBe(false);
		finish.resolve();
		await quiescence;
		expect(idle).toBe(true);
		reload.inputHint();
		await Bun.sleep(100);
		expect(builds).toBe(1);
	} finally {
		finish.resolve();
		reload.stop();
		rmSync(dir, { recursive: true, force: true });
	}
});

test('reconciles backward input timestamps only while subscribed or when a hint arrives', async () => {
	const dir = mkdtempSync(join(tmpdir(), 'yampdf-client-reconcile-'));
	const path = join(dir, 'input.ts');
	writeFileSync(path, 'old');
	const inputs: ClientInputWatches = new Map([[dir, { files: new Set(['input.ts']), recoverDirectory: false }]]);
	const recovered = signal();
	const resubscribed = signal();
	const received: string[] = [];
	const activity: ClientReloadActivity[] = [];
	const reload = createClientReload({
		watchedInputs: () => inputs,
		observe: (event) => activity.push(event),
		async rebuild() {
			received.push(readFileSync(path, 'utf8'));
			if (received.length === 1) recovered.resolve();
			if (received.length === 2) resubscribed.resolve();
		},
		reportError(error) { throw error; },
	});
	try {
		reload.initialize();
		reload.setSubscribed(true);
		writeFileSync(path, 'new');
		utimesSync(path, 1, 1);
		await recovered.promise;
		// Let the active build finish its post-build check before testing
		// the idle subscriber lifecycle.
		await new Promise<void>((complete) => setImmediate(complete));
		reload.setSubscribed(false);
		const idleStart = activity.length;
		writeFileSync(path, 'far');
		await Bun.sleep(350);
		expect(activity.slice(idleStart)).toEqual([]);
		expect(received).toEqual(['new']);
		reload.setSubscribed(true);
		await resubscribed.promise;
		await Bun.sleep(300);
		expect(received).toEqual(['new', 'far']);
		expect(activity.filter((event) => event.kind === 'build')).toHaveLength(2);
		expect(activity.filter((event) => event.kind === 'scan').every(({ sourceCount }) => sourceCount === 1)).toBe(true);
		reload.stop();
		writeFileSync(path, 'end');
		reload.inputHint();
		await Bun.sleep(350);
		expect(received).toEqual(['new', 'far']);
	} finally {
		reload.stop();
		rmSync(dir, { recursive: true, force: true });
	}
});

test('rechecks a newly discovered import edited after its first build read', async () => {
	const dir = mkdtempSync(join(tmpdir(), 'yampdf-client-discovery-'));
	const entry = join(dir, 'input.ts');
	const imported = join(dir, 'new-import.ts');
	writeFileSync(entry, 'initial');
	writeFileSync(imported, 'first');
	let inputs: ClientInputWatches = new Map([[dir, { files: new Set(['input.ts']), recoverDirectory: false }]]);
	const firstRead = signal();
	const finishFirst = signal();
	const confirmed = signal();
	const received: string[] = [];
	const reload = createClientReload({
		watchedInputs: () => inputs,
		async rebuild() {
			received.push(readFileSync(imported, 'utf8'));
			if (received.length === 1) {
				firstRead.resolve();
				await finishFirst.promise;
			}
			// The successful build reveals the new import after reading it.
			inputs = new Map([[dir, { files: new Set(['input.ts', 'new-import.ts']), recoverDirectory: false }]]);
			if (received.length === 2) confirmed.resolve();
		},
		reportError(error) { throw error; },
	});
	try {
		reload.initialize();
		writeFileSync(entry, 'imports the new source');
		reload.inputHint();
		await firstRead.promise;
		writeFileSync(imported, 'latest');
		finishFirst.resolve();
		const stabilized = await Promise.race([confirmed.promise.then(() => true), Bun.sleep(1_000).then(() => false)]);
		expect(stabilized).toBe(true);
		await Bun.sleep(200);
		expect(received).toEqual(['first', 'latest']);
	} finally {
		finishFirst.resolve();
		reload.stop();
		rmSync(dir, { recursive: true, force: true });
	}
});
