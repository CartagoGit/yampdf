#!/usr/bin/env bun
// YamPdf local validation gate (documents stage, pre-alpha).
// Tools convention: tools/scripts/{purpose}/{name}.script.ts, TypeScript + Bun
// (PROJECT-POLICY §3.1). Checks, without network access:
//  1. Required planning/agent documents exist.
//  2. README references the real branding assets and every relative link resolves.
//  3. delendai.config.json (JSONC) parses and declares develop/main branches.
//  4. Every proposal markdown carries id/status frontmatter.
//  5. English-only rule stated in policy and agent files.
//  6. Tools convention: no .sh/.mjs tools outside documented necessity exceptions.
// When product code lands, this gate grows real typecheck/test steps; until
// then it must never claim to test code that does not exist.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const failures: string[] = [];
const ok = (label: string) => console.log(`  ok  ${label}`);
const fail = (label: string, why: string) => failures.push(`${label}: ${why}`);

const requiredDocs = [
	'README.md',
	'AGENTS.md',
	'CLAUDE.md',
	'.github/copilot-instructions.md',
	'docs/planning/PLAN.md',
	'docs/planning/ROADMAP.md',
	'docs/planning/RISK-ADR.md',
	'docs/planning/01-product.md',
	'docs/planning/support-matrix.json',
	'assets/branding/banner.png',
	'assets/branding/logo.png',
	'assets/branding/favicon.svg',
];

function checkStructure(): void {
	for (const rel of requiredDocs) {
		if (existsSync(join(root, rel))) ok(rel);
		else fail(rel, 'missing required file');
	}
}

function checkReadmeLinks(): void {
	const readmePath = join(root, 'README.md');
	if (!existsSync(readmePath)) { fail('README.md', 'missing'); return; }
	const text = readFileSync(readmePath, 'utf8');
	for (const asset of ['assets/branding/banner.png']) {
		if (text.includes(asset)) ok(`README references ${asset}`);
		else fail('README', `does not reference ${asset}`);
	}
	const linkRe = /\]\(([^)#\s]+)(?:#[^)]*)?\)/gu;
	let m: RegExpExecArray | null;
	while ((m = linkRe.exec(text)) !== null) {
		const target = m[1]!;
		if (/^[a-z]+:/iu.test(target)) continue; // external URL, not checked offline
		if (!existsSync(join(root, target))) fail('README link', `${target} does not resolve`);
	}
	ok('README relative links resolve');
}

function stripJsonComments(text: string): string {
	let out = '';
	let inString = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i]!;
		if (inString) {
			out += c;
			if (c === '\\') out += text[++i] ?? '';
			else if (c === '"') inString = false;
		} else if (c === '"') {
			inString = true;
			out += c;
		} else if (c === '/' && text[i + 1] === '/') {
			while (i < text.length && text[i] !== '\n') i++;
			out += '\n';
		} else out += c;
	}
	return out;
}

function checkConfig(): void {
	const p = join(root, 'delendai.config.json');
	if (!existsSync(p)) { fail('delendai.config.json', 'missing'); return; }
	try {
		const cfg = JSON.parse(stripJsonComments(readFileSync(p, 'utf8')));
		const b = cfg.development?.branches;
		if (b?.integration === 'develop' && b?.release === 'main') ok('branches develop/main declared');
		else fail('delendai.config.json', 'development.branches must be integration=develop, release=main');
	} catch (e) {
		fail('delendai.config.json', `does not parse: ${(e as Error).message}`);
	}
}

function walkProposals(dir: string, acc: string[] = []): string[] {
	if (!existsSync(dir)) return acc;
	for (const name of readdirSync(dir)) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) walkProposals(p, acc);
		else if (name.endsWith('.md')) acc.push(p);
	}
	return acc;
}

function checkProposals(): void {
	const dir = join(root, 'docs/delendai/proposals');
	for (const p of walkProposals(dir)) {
		const text = readFileSync(p, 'utf8');
		if (/^---\r?\n[\s\S]*?\bid:\s*\S+/u.test(text) && /\bstatus:\s*\S+/u.test(text)) continue;
		fail(p.slice(root.length + 1), 'missing id/status frontmatter');
	}
	ok('proposal frontmatter');
}

function checkEnglishRule(): void {
	const carriers = [
		'docs/delendai/PROJECT-POLICY.md',
		'AGENTS.md',
		'CLAUDE.md',
		'.github/copilot-instructions.md',
	];
	for (const rel of carriers) {
		const p = join(root, rel);
		if (!existsSync(p)) { fail(rel, 'missing'); return; }
		const text = readFileSync(p, 'utf8');
		if (/english/iu.test(text)) ok(`English-only rule stated in ${rel}`);
		else fail(rel, 'does not state the English-only language rule');
	}
}

function walkFiles(dir: string, acc: string[] = []): string[] {
	if (!existsSync(dir)) return acc;
	for (const name of readdirSync(dir)) {
		if (name === 'node_modules' || name.startsWith('.')) continue;
		const p = join(dir, name);
		if (statSync(p).isDirectory()) walkFiles(p, acc);
		else acc.push(p);
	}
	return acc;
}

function checkToolsConvention(): void {
	// PROJECT-POLICY §3.1: tools are TypeScript+Bun under tools/, named
	// {name}.{type}.ts. Non-TS only by documented necessity (header comment).
	const policy = readFileSync(join(root, 'docs/delendai/PROJECT-POLICY.md'), 'utf8');
	if (!/tools\/scripts\/\{purpose\}\/\{name\}\.script\.ts/u.test(policy)) {
		fail('PROJECT-POLICY.md', 'does not state the tools convention (§3.1)');
		return;
	}
	ok('tools convention stated in policy');
	const toolsDir = join(root, 'tools');
	if (!existsSync(toolsDir)) {
		fail('tools/', 'directory missing — tools must live under tools/');
		return;
	}
	for (const p of walkFiles(toolsDir)) {
		const rel = p.slice(root.length + 1);
		if (/\.(sh|mjs|cjs)$/u.test(rel)) fail(rel, 'shell/JS tool violates §3.1 — migrate to {name}.{type}.ts');
		else if (/\.ts$/u.test(rel) && !/\.[a-z-]+\.ts$/u.test(rel)) fail(rel, 'missing the {name}.{type}.ts double extension');
		else if (/\.(php|py)$/u.test(rel)) {
			const head = readFileSync(p, 'utf8').split('\n').slice(0, 12).join('\n');
			if (!/necessity|exercise|runtime|smoke/iu.test(head)) fail(rel, 'non-TS tool lacks a necessity header comment');
		}
	}
	// No stray tool scripts at the repo root legacy locations.
	for (const legacy of ['scripts', 'spike']) {
		const dir = join(root, legacy);
		if (!existsSync(dir)) continue;
		for (const p of walkFiles(dir)) {
			if (/\.(sh|mjs)$/u.test(p)) fail(p.slice(root.length + 1), `legacy tool location — migrate to tools/scripts/…`);
		}
	}
	ok('tools convention layout');
}

const steps: Record<string, () => void> = {
	structure: checkStructure,
	readme: checkReadmeLinks,
	language: checkEnglishRule,
	config: checkConfig,
	proposals: checkProposals,
	tools: checkToolsConvention,
};

console.log('yampdf validate (documents stage)');
for (const [name, fn] of Object.entries(steps)) {
	if (only && name !== only) continue;
	fn();
}
if (failures.length > 0) {
	console.error(`\nFAILED (${failures.length}):`);
	for (const f of failures) console.error(`  - ${f}`);
	process.exit(1);
}
console.log('\nvalidate: PASS');