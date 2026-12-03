#!/usr/bin/env bun
// Fetch the pinned Chrome-for-Testing headless-shell engine.
// S7: thin CLI over core/engine/manager.service.ts — verified download (SHA-256),
// size cap, inter-process lock, atomic activation, traversal-safe extraction.
// Policy: docs/planning/05-runtime-security.md (phase 1: verified fixed
// version). NEVER the host's desktop Chrome under WSL (keyring dialogs veto).
// Bump the pin deliberately in core/engine/manager.service.ts and record in S0-RESULTS.
// Tools convention §3.1 (TS + Bun).
import { ensureEngine, engineStatus, ENGINE_PIN } from '../../../core/engine/manager.service.ts';

const policy = (process.env.YAMPDF_ENGINE_POLICY ?? 'pinned') as 'pinned' | 'offline';
try {
	const path = await ensureEngine(policy);
	const s = engineStatus(policy);
	console.log(`engine ready: ${s.version ?? ENGINE_PIN.version}`);
	console.log(path);
} catch (e) {
	console.error(String((e as Error).message ?? e));
	process.exit(1);
}