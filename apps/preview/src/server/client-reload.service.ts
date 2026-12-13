import { statSync } from 'node:fs';
import { join } from 'node:path';

export interface ClientInputWatch {
	readonly files: ReadonlySet<string>;
	readonly recoverDirectory: boolean;
}

export type ClientInputWatches = ReadonlyMap<string, ClientInputWatch>;

export type ClientDirectoryWatcher = (directory: string, onChange: (name: string | null) => void) => { close(): void };

type InputSnapshot = ReadonlyMap<string, string>;

const DEBOUNCE_MS = 50;
const RECONCILE_MS = 250;

function inputIdentity(path: string): string {
	try {
		const entry = statSync(path, { bigint: true, throwIfNoEntry: false });
		if (!entry) return 'missing';
		return [entry.dev, entry.ino, entry.mtimeNs, entry.ctimeNs, entry.size].join(':');
	} catch {
		return 'unavailable';
	}
}

function snapshot(inputs: ClientInputWatches): InputSnapshot {
	const observed = new Map<string, string>();
	for (const [directory, watch] of inputs) {
		if (watch.recoverDirectory) observed.set(directory, inputIdentity(directory));
		for (const name of watch.files) {
			const path = join(directory, name);
			observed.set(path, inputIdentity(path));
		}
	}
	return observed;
}

function sameInputs(left: InputSnapshot, right: InputSnapshot): boolean {
	if (left.size !== right.size) return false;
	for (const [path, identity] of left) {
		if (right.get(path) !== identity) return false;
	}
	return true;
}

function discoveredInputs(inputs: ClientInputWatches, before: InputSnapshot): boolean {
	for (const [directory, watch] of inputs) {
		for (const name of watch.files) {
			if (!before.has(join(directory, name))) return true;
		}
	}
	return false;
}

interface ClientReloadOptions {
	readonly watchedInputs: () => ClientInputWatches;
	readonly rebuild: (publicChanged: boolean) => Promise<void>;
	readonly reportError: (error: unknown) => void;
}

/** Owns debounce, optional reconciliation and at most one active rebuild. */
export function createClientReload(options: ClientReloadOptions) {
	let observed: InputSnapshot | undefined;
	let checkTimer: ReturnType<typeof setTimeout> | null = null;
	let reconcileTimer: ReturnType<typeof setInterval> | null = null;
	let building = false;
	let pendingInputs = false;
	let pendingPublic = false;
	let stopped = false;

	function requestCheck(): void {
		if (stopped || checkTimer !== null) return;
		checkTimer = setTimeout(() => {
			checkTimer = null;
			checkInputs();
		}, DEBOUNCE_MS);
	}

	async function rebuild(inputs: ClientInputWatches, before: InputSnapshot): Promise<void> {
		building = true;
		const publicChanged = pendingPublic;
		pendingPublic = false;
		pendingInputs = false;
		let built = false;
		try {
			await options.rebuild(publicChanged);
			built = true;
		} catch (error) {
			if (!stopped) options.reportError(error);
		} finally {
			building = false;
			if (!stopped) {
				// Check the pre-build graph before rebasing to the successful or
				// recovery graph. Registering new watches must not hide edits.
				const after = snapshot(inputs);
				pendingInputs ||= !sameInputs(before, after);
				const current = options.watchedInputs();
				observed = after;
				if (current !== inputs) {
					// The first build can read an imported file before knowing
					// to watch it. Confirm the graph once with those files
					// in the pre-build snapshot.
					pendingInputs ||= built && discoveredInputs(current, before);
					observed = snapshot(current);
					for (const [path, identity] of observed) {
						if (before.has(path) && before.get(path) !== identity) {
							pendingInputs = true;
							break;
						}
					}
				}
				if (pendingInputs || pendingPublic) requestCheck();
			}
		}
	}

	function checkInputs(): void {
		if (stopped) return;
		const inputs = options.watchedInputs();
		const current = snapshot(inputs);
		pendingInputs ||= observed !== undefined && !sameInputs(observed, current);
		observed = current;
		if (!building && (pendingInputs || pendingPublic)) void rebuild(inputs, current);
	}

	function stopReconciliation(): void {
		if (reconcileTimer === null) return;
		clearInterval(reconcileTimer);
		reconcileTimer = null;
	}

	return {
		initialize() { observed = snapshot(options.watchedInputs()); },
		inputHint: requestCheck,
		publicHint() {
			if (stopped) return;
			pendingPublic = true;
			requestCheck();
		},
		setSubscribed(subscribed: boolean) {
			if (!subscribed) { stopReconciliation(); return; }
			if (stopped || reconcileTimer !== null) return;
			checkInputs();
			reconcileTimer = setInterval(checkInputs, RECONCILE_MS);
		},
		stop() {
			stopped = true;
			if (checkTimer !== null) clearTimeout(checkTimer);
			stopReconciliation();
		},
	};
}
