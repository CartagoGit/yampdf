#!/usr/bin/env bun
// Compatibility entry point for the original PHP-only release command.
import { adoptWorker, runAdoption, type Release, type ReleaseFiles } from './adopt-worker.script.ts';
import { ROOT } from './git.helper.ts';

export function adoptPhpWorker(tag: string, release: Release, files: ReleaseFiles, apply: boolean, root = ROOT) {
	const { component: _component, ...plan } = adoptWorker('php', tag, release, files, apply, root)[0]!;
	return plan;
}

export function planPhpWorkerAdoption(tag: string, release: Release, files: ReleaseFiles, root = ROOT) {
	const { applied: _applied, ...plan } = adoptPhpWorker(tag, release, files, false, root);
	return plan;
}

if (import.meta.main) runAdoption(true);
