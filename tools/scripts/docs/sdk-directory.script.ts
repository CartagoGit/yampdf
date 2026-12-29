#!/usr/bin/env bun
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolvePackageDistributions } from '../../../libs/package-downloads/downloads.registry.ts';
import { loadRegistry, ROOT } from '../release/engine/registry.helper.ts';

const site = 'https://cartagogit.github.io/yampdf/';
const start = '<!-- sdk-directory:start -->';
const end = '<!-- sdk-directory:end -->';

export function renderDirectory(root = ROOT): string {
	const { components } = loadRegistry(root);
	const rows = [
		start,
		'[Dashboard](' + site + ') · [Try a PDF](' + site + 'playground/) · [Benchmarks](' + site + 'benchmarks/) · [Downloads](' + site + 'downloads/)',
		'',
		'| SDK | Public package | Consumer guide |',
		'|---|---|---|',
	];
	for (const { identity, verifiedPublishedVersion } of resolvePackageDistributions(root)) {
		if (!verifiedPublishedVersion) continue;
		const { componentId, title, registryUrl, registry, packageName } = identity;
		const guide = components[componentId]?.packageReadme;
		if (!guide || !registryUrl || !registry || !packageName) throw new Error('Missing published SDK metadata for ' + componentId);
		const label = title.replace(/^YamPdf /u, '').replace(/ (?:binding|SDK|core)$/u, '');
		rows.push(`| ${label} | [${packageName} · ${registry}](${registryUrl}) | [${label} guide](${guide}) |`);
	}
	rows.push('| C / C++ | [Native SDK · Linux x64 glibc](' + site + 'distribution/) | [C and C++ guide](product/yampdf/bindings/c/README.md) |', end);
	return rows.join('\n');
}

export function updateDirectory(text: string, root = ROOT): string {
	const first = text.indexOf(start);
	const last = text.indexOf(end);
	if (first < 0 || last < first || first !== text.lastIndexOf(start) || last !== text.lastIndexOf(end)) {
		throw new Error('Expected exactly one SDK directory in README.md');
	}
	return text.slice(0, first) + renderDirectory(root) + text.slice(last + end.length);
}

if (import.meta.main) {
	const file = join(ROOT, 'README.md');
	const current = readFileSync(file, 'utf8');
	const updated = updateDirectory(current);
	if (updated !== current) writeFileSync(file, updated);
}
