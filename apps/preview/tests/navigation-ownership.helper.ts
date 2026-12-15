export interface NavigationFrame {
	readonly id: string;
	readonly loaderId?: string;
	readonly url?: string;
	readonly parentId?: string;
}

export interface OwnedNavigation {
	readonly targetId: string;
	readonly frameId: string;
	readonly loaderId: string;
	readonly generation: number;
	readonly url: string;
}

/** Tracks top-frame readiness on one already-owned page target socket. */
export class NavigationOwnership {
	private frameId: string | null = null;
	private loaderId: string | null = null;
	private url = '';
	private generation = 0;
	private readyLoaderId: string | null = null;
	private awaitingNewLoader = false;
	private detached = false;
	private seeded = false;
	private readonly bootstrapEvents: Array<{ readonly method: string; readonly params: Record<string, unknown> }> = [];
	private bootstrapOverflow = false;

	constructor(readonly targetId: string) {}

	get isAttached(): boolean { return !this.detached; }
	get isAwaitingLoader(): boolean { return this.awaitingNewLoader; }

	seed(frame: NavigationFrame): boolean {
		if (this.detached || frame.parentId || !frame.id || !frame.loaderId || this.bootstrapOverflow) return false;
		this.frameId = frame.id;
		this.loaderId = frame.loaderId;
		this.url = frame.url ?? '';
		this.generation = Math.max(1, this.generation);
		this.seeded = true;
		this.reconcileBootstrapEvents(frame.loaderId);
		return true;
	}

	/** Rebase from a fresh Page.getFrameTree result after a loader changed mid-probe. */
	rebase(frame: NavigationFrame): OwnedNavigation | null {
		if (this.detached || frame.parentId || !frame.id || !frame.loaderId) return null;
		if (this.frameId !== frame.id || this.loaderId !== frame.loaderId) {
			this.frameId = frame.id;
			this.loaderId = frame.loaderId;
			this.url = frame.url ?? '';
			this.generation++;
			this.awaitingNewLoader = false;
			this.readyLoaderId = null;
		}
		return this.snapshot();
	}

	markCurrentDocumentReady(snapshot: OwnedNavigation): boolean {
		if (!this.isCurrent(snapshot) || this.awaitingNewLoader) return false;
		this.readyLoaderId = snapshot.loaderId;
		return true;
	}

	/** Confirm readiness only after the caller rechecked frame tree and document URL around an evaluation. */
	confirmCurrentDocumentReady(snapshot: OwnedNavigation): boolean {
		if (!this.isCurrent(snapshot)) return false;
		this.awaitingNewLoader = false;
		this.readyLoaderId = snapshot.loaderId;
		return true;
	}

	observe(targetId: string, method: string, params: Record<string, unknown>): boolean {
		if (this.detached || targetId !== this.targetId) return false;
		if (method === 'Inspector.detached') {
			this.detached = true;
			this.readyLoaderId = null;
			return true;
		}
		if (!this.seeded) {
			if (this.bootstrapEvents.length >= 128) {
				this.bootstrapOverflow = true;
				return false;
			}
			this.bootstrapEvents.push({ method, params });
			return true;
		}
		return this.observeSeeded(method, params);
	}

	private observeSeeded(method: string, params: Record<string, unknown>): boolean {
		if (method === 'Page.frameStartedLoading' && params.frameId === this.frameId) {
			this.generation++;
			this.awaitingNewLoader = true;
			this.readyLoaderId = null;
			return true;
		}
		if (method === 'Page.frameNavigated') {
			const frame = params.frame as NavigationFrame | undefined;
			if (!frame || frame.parentId || frame.id !== this.frameId || !frame.loaderId) return false;
			if (frame.loaderId !== this.loaderId) {
				if (!this.awaitingNewLoader) this.generation++;
				this.awaitingNewLoader = false;
			} else if (this.awaitingNewLoader) {
				this.awaitingNewLoader = false;
			}
			this.loaderId = frame.loaderId;
			this.url = frame.url ?? '';
			if (this.awaitingNewLoader || frame.loaderId !== this.readyLoaderId) this.readyLoaderId = null;
			return true;
		}
		if (method === 'Page.frameStoppedLoading' && params.frameId === this.frameId && this.awaitingNewLoader) {
			this.awaitingNewLoader = false;
			return true;
		}
		if (method === 'Page.navigatedWithinDocument' && params.frameId === this.frameId) {
			this.generation++;
			if (typeof params.url === 'string') this.url = params.url;
			return true;
		}
		if (method === 'Page.lifecycleEvent' && params.name === 'load'
			&& !this.awaitingNewLoader && params.frameId === this.frameId && params.loaderId === this.loaderId) {
			this.readyLoaderId = this.loaderId;
			return true;
		}
		return false;
	}

	private reconcileBootstrapEvents(currentLoaderId: string): void {
		const events = this.bootstrapEvents.splice(0);
		let awaitingLoader = false;
		let currentLoaderLoaded = false;
		for (const { method, params } of events) {
			if (method === 'Page.frameNavigated') {
				const frame = params.frame as NavigationFrame | undefined;
				if (frame?.id === this.frameId && !frame.parentId && frame.loaderId === currentLoaderId) {
					awaitingLoader = false;
					currentLoaderLoaded = false;
				}
				continue;
			}
			if (params.frameId !== this.frameId) continue;
			if (method === 'Page.frameStartedLoading') {
				awaitingLoader = true;
				currentLoaderLoaded = false;
			} else if (method === 'Page.frameStoppedLoading') {
				awaitingLoader = false;
			} else if (method === 'Page.lifecycleEvent' && params.name === 'load' && params.loaderId === currentLoaderId) {
				currentLoaderLoaded = true;
			}
		}
		this.awaitingNewLoader = awaitingLoader;
		if (!this.awaitingNewLoader && currentLoaderLoaded) this.readyLoaderId = currentLoaderId;
	}

	snapshot(): OwnedNavigation | null {
		if (this.detached || !this.frameId || !this.loaderId) return null;
		return { targetId: this.targetId, frameId: this.frameId, loaderId: this.loaderId, generation: this.generation, url: this.url };
	}

	isReady(snapshot: OwnedNavigation): boolean {
		return !this.detached && !this.awaitingNewLoader && snapshot.targetId === this.targetId
			&& snapshot.frameId === this.frameId && snapshot.loaderId === this.loaderId
			&& snapshot.generation === this.generation && this.readyLoaderId === snapshot.loaderId;
	}

	isCurrent(snapshot: OwnedNavigation): boolean {
		return !this.detached && snapshot.targetId === this.targetId
			&& snapshot.frameId === this.frameId && snapshot.loaderId === this.loaderId
			&& snapshot.generation === this.generation;
	}

	detach(targetId: string): void {
		if (targetId === this.targetId) {
			this.detached = true;
			this.readyLoaderId = null;
		}
	}
}
