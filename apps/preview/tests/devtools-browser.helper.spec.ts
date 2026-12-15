import { expect, test } from 'bun:test';
import { PreviewCdpClient } from './devtools-browser.helper.ts';

type Listener = (event: Event | { data: string }) => void;

class FakeCdpSocket {
	readyState: number = WebSocket.OPEN;
	private readonly listeners = new Map<string, Set<Listener>>();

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
		if (request.method === 'Runtime.evaluate') return;
		const result = request.method === 'Page.getFrameTree'
			? { frameTree: { frame: { id: 'main-frame', loaderId: 'loader-1', url: 'http://preview.test/' } } }
			: {};
		queueMicrotask(() => this.emit('message', { data: JSON.stringify({ id: request.id, result }) }));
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
