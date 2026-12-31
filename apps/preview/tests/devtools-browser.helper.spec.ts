import { expect, test } from 'bun:test';
import { PreviewCdpClient, withPreviewBrowserSession } from './devtools-browser.helper.ts';

type Listener = (event: Event | { data: string }) => void;

interface FakeCdpEvent {
	readonly method: string;
	readonly params: Record<string, unknown>;
}

class FakeCdpSocket {
	readyState: number = WebSocket.OPEN;
	private readonly listeners = new Map<string, Set<Listener>>();
	private sentBootstrapEvents = false;

	constructor(private readonly bootstrapEvents?: readonly FakeCdpEvent[]) {}

	addEventListener(type: string, listener: Listener): void {
		const listeners = this.listeners.get(type) ?? new Set<Listener>();
		listeners.add(listener);
		this.listeners.set(type, listeners);
	}

	removeEventListener(type: string, listener: Listener): void {
		this.listeners.get(type)?.delete(listener);
	}

	send(payload: string): void {
		const request = JSON.parse(payload) as { id: number; method: string };
		if (request.method === 'Runtime.evaluate' && !this.bootstrapEvents) return;
		const result = request.method === 'Page.getFrameTree'
			? { frameTree: { frame: { id: 'main-frame', loaderId: 'loader-1', url: 'http://preview.test/' } } }
			: request.method === 'Runtime.evaluate' ? { result: { value: { ready: false } } } : {};
		queueMicrotask(() => {
			if (request.method === 'Page.getFrameTree' && !this.sentBootstrapEvents) {
				this.sentBootstrapEvents = true;
				for (const event of this.bootstrapEvents ?? []) this.emit('message', { data: JSON.stringify(event) });
			}
			this.emit('message', { data: JSON.stringify({ id: request.id, result }) });
		});
	}

	close(): void {
		if (this.readyState === WebSocket.CLOSED) return;
		this.readyState = WebSocket.CLOSED;
		this.emit('close', new Event('close'));
	}

	private emit(type: string, event: Event | { data: string }): void {
		for (const listener of this.listeners.get(type) ?? []) listener(event);
	}
}

function clientFor(socket: FakeCdpSocket): PreviewCdpClient {
	return new PreviewCdpClient(socket as unknown as WebSocket, 'owned-target', {
		defaultEvaluateTimeoutMs: 180_000,
		evaluateTimeoutMessage: (_expression, timeoutMs) => `evaluation timed out after ${timeoutMs} ms`,
	});
}

test('navigation initialization shares a hard deadline and retains the seeded loader after a stalled probe', async () => {
	const socket = new FakeCdpSocket();
	const client = clientFor(socket);
	const started = performance.now();
	const deadline = Date.now() + 40;
	await expect(client.trackNavigation(deadline, 1_000)).rejects.toThrow('navigation initialization timed out');
	expect(performance.now() - started).toBeLessThan(500);
	expect(client.navigation.snapshot()).toMatchObject({ frameId: 'main-frame', loaderId: 'loader-1', generation: 1 });
	expect(client.navigation.isAttached).toBe(true);
	socket.close();
});

test('target detachment immediately rejects pending CDP work and clears navigation readiness', async () => {
	const socket = new FakeCdpSocket();
	const client = clientFor(socket);
	const pending = client.send('Runtime.evaluate', { expression: '1' }, 10_000);
	setTimeout(() => socket.close(), 5);
	await expect(pending).rejects.toThrow('detached');
	expect(client.navigation.isAttached).toBe(false);
});

test('bootstrap accepts the seeded top-frame navigation without a ready DOM probe', async () => {
	const socket = new FakeCdpSocket([
		{ method: 'Page.frameStartedLoading', params: { frameId: 'main-frame' } },
		{ method: 'Page.frameNavigated', params: { frame: { id: 'main-frame', loaderId: 'loader-1' } } },
		{ method: 'Page.lifecycleEvent', params: { name: 'load', frameId: 'main-frame', loaderId: 'loader-1' } },
		{ method: 'Page.lifecycleEvent', params: { name: 'load', frameId: 'main-frame', loaderId: 'stale-loader' } },
	]);
	const client = clientFor(socket);
	try {
		await client.trackNavigation(Date.now() + 1_000, 500);
		const snapshot = client.navigation.snapshot()!;
		expect(snapshot.loaderId).toBe('loader-1');
		expect(client.navigation.isReady(snapshot)).toBe(true);
		expect(client.navigation.isAwaitingLoader).toBe(false);
	} finally {
		socket.close();
	}
});

test('bootstrap keeps waiting when only a stale loader or a subframe navigated', async () => {
	const socket = new FakeCdpSocket([
		{ method: 'Page.frameStartedLoading', params: { frameId: 'main-frame' } },
		{ method: 'Page.frameNavigated', params: { frame: { id: 'main-frame', loaderId: 'stale-loader' } } },
		{ method: 'Page.frameNavigated', params: { frame: { id: 'child-frame', parentId: 'main-frame', loaderId: 'loader-1' } } },
		{ method: 'Page.lifecycleEvent', params: { name: 'load', frameId: 'child-frame', loaderId: 'loader-1' } },
		{ method: 'Page.lifecycleEvent', params: { name: 'load', frameId: 'main-frame', loaderId: 'loader-1' } },
	]);
	const client = clientFor(socket);
	try {
		await client.trackNavigation(Date.now() + 1_000, 500);
		const snapshot = client.navigation.snapshot()!;
		expect(snapshot.loaderId).toBe('loader-1');
		expect(client.navigation.isReady(snapshot)).toBe(false);
		expect(client.navigation.isAwaitingLoader).toBe(true);
	} finally {
		socket.close();
	}
});

for (const failure of ['open', 'exercise', 'close', 'none'] as const) {
	test('Preview session awaits teardown when failure stage is ' + failure, async () => {
		const events: string[] = [];
		const stage = async (name: string) => {
			await Promise.resolve();
			events.push(name);
			if (failure === name) throw new Error(name);
		};
		const session = withPreviewBrowserSession(
			{ stopAndWaitForClientBuild: () => stage('stop') },
			async () => {
				await stage('open');
				return { close: () => stage('close') };
			},
			() => stage('exercise'),
		);
		if (failure === 'none') await session;
		else await expect(session).rejects.toThrow(failure);
		expect(events).toEqual(failure === 'open' ? ['open', 'stop'] : ['open', 'exercise', 'close', 'stop']);
	});
}

test('Preview session preserves the assertion and both cleanup failures in order', async () => {
	const assertion = new Error('assertion');
	const browserExit = new Error('browser exit');
	const serverExit = new Error('server exit');
	const failure = await withPreviewBrowserSession(
		{ stopAndWaitForClientBuild: async () => { throw serverExit; } },
		async () => ({ close: async () => { throw browserExit; } }),
		async () => { throw assertion; },
	).catch((error: unknown) => error);
	expect(failure).toBeInstanceOf(AggregateError);
	expect((failure as AggregateError).errors).toEqual([assertion, browserExit, serverExit]);
});
