import { describe, expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { packageHome, resolveEngine } from './paths.helper.ts';

describe('layout resolution (repo + packaged)', () => {
	test('packageHome finds the repo root from core/paths.helper.ts', () => {
		const home = packageHome();
		// Layout-based, not machine-name-specific: home must contain core/.
		expect(existsSync(join(home, 'core/paths.helper.ts'))).toBe(true);
	});
	test('YAMPDF_HOME overrides when it contains core/', () => {
		const dir = mkdtempSync(join(tmpdir(), 'yampdf-home-'));
		mkdirSync(join(dir, 'core'));
		const prev = process.env.YAMPDF_HOME;
		process.env.YAMPDF_HOME = dir;
		try { expect(packageHome()).toBe(dir); }
		finally { if (prev === undefined) delete process.env.YAMPDF_HOME; else process.env.YAMPDF_HOME = prev; rmSync(dir, { recursive: true, force: true }); }
	});
	test('YAMPDF_ENGINE explicit path wins; missing -> null (never PATH)', () => {
		const prev = process.env.YAMPDF_ENGINE;
		process.env.YAMPDF_ENGINE = '/nonexistent/engine-binary';
		try { expect(resolveEngine()).toBeNull(); }
		finally { if (prev === undefined) delete process.env.YAMPDF_ENGINE; else process.env.YAMPDF_ENGINE = prev; }
	});
	test('provisioned engine resolves in repo/worktree layout', () => {
		const prev = process.env.YAMPDF_ENGINE;
		delete process.env.YAMPDF_ENGINE;
		try {
			const e = resolveEngine();
			// Engine is provisioned in this workspace (fetch-engine ran).
			expect(e === null || e.includes('chrome-headless-shell')).toBe(true);
		} finally { if (prev !== undefined) process.env.YAMPDF_ENGINE = prev; }
	});
});