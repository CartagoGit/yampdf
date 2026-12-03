#!/usr/bin/env node
// YamPdf local validation gate (pre-alpha: documents + policy stage).
// Checks, without any network access:
//  1. Required planning/agent documents exist.
//  2. README references the real branding assets and every relative link resolves.
//  3. delendai.config.json (JSONC) parses and declares develop/main branches.
//  4. Every proposal markdown carries id/status frontmatter.
// When product code lands (S0+), this gate grows real typecheck/test steps;
// until then it must never claim to test code that does not exist.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const failures = [];
const ok = (label) => console.log(`  ok  ${label}`);
const fail = (label, why) => failures.push(`${label}: ${why}`);

const requiredDocs = [
	'README.md',
	'AGENTS.md',
	'CLAUDE.md',
	'.github/copilot-instructions.md',
	'docs/planning/PLAN.md',
	'docs/planning/ROADMAP.md',
	'docs/planning/RISK-ADR.md',
	'docs/planning/01-producto.md',
	'docs/planning/support-matrix.json',
	'assets/branding/banner.png',
	'assets/branding/logo.png',
	'assets/branding/favicon.svg',
];

function checkStructure() {
	for (const rel of requiredDocs) {
		if (existsSync(join(root, rel))) ok(rel);
		else fail(rel, 'missing required file');
	}
}

function checkEnglishRule() {
	// The English-only rule must be stated in the policy and every agent file.
	const carriers = [
		'docs/delendai/PROJECT-POLICY.md',
		'AGENTS.md',
		'CLAUDE.md',
		'.github/copilot-instructions.md',
	];
	for (const rel of carriers) {
		const p = join(root, rel);
		if (!existsSync(p)) return fail(rel, 'missing');
		const text = readFileSync(p, 'utf8');
		if (/english/iu.test(text)) ok(`English-only rule stated in ${rel}`);
		else fail(rel, 'does not state the English-only language rule');
	}
}

function checkReadmeLinks() {
	const readmePath = join(root, 'README.md');
	if (!existsSync(readmePath)) return fail('README.md', 'missing');
	const text = readFileSync(readmePath, 'utf8');
	for (const asset of ['assets/branding/banner.png']) {
		if (text.includes(asset)) ok(`README references ${asset}`);
		else fail('README', `does not reference ${asset}`);
	}
	const linkRe = /\]\(([^)#\s]+)(?:#[^)]*)?\)/gu;
	let m;
	while ((m = linkRe.exec(text)) !== null) {
		const target = m[1];
		if (/^[a-z]+:/iu.test(target)) continue; // external URL, not checked offline
		if (!existsSync(join(root, target))) fail('README link', `${target} does not resolve`);
	}
	ok('README relative links resolve');
}

function stripJsonComments(text) {
	// Minimal JSONC support: remove // comments outside strings.
	let out = '';
	let inString = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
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

function checkConfig() {
	const p = join(root, 'delendai.config.json');
	if (!existsSync(p)) return fail('delendai.config.json', 'missing');
	try {
		const cfg = JSON.parse(stripJsonComments(readFileSync(p, 'utf8')));
		const b = cfg.development?.branches;
		if (b?.integration === 'develop' && b?.release === 'main') ok('branches develop/main declared');
		else fail('delendai.config.json', 'development.branches must be integration=develop, release=main');
	} catch (e) {
		fail('delendai.config.json', `does not parse: ${e.message}`);
	}
}

function walkProposals(dir, acc = []) {
	if (!existsSync(dir)) return acc;
	for (const name of readdirSync(dir)) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) walkProposals(p, acc);
		else if (name.endsWith('.md')) acc.push(p);
	}
	return acc;
}

function checkProposals() {
	const dir = join(root, 'docs/delendai/proposals');
	for (const p of walkProposals(dir)) {
		const text = readFileSync(p, 'utf8');
		if (/^---\r?\n[\s\S]*?\bid:\s*\S+/u.test(text) && /\bstatus:\s*\S+/u.test(text)) continue;
		fail(p.slice(root.length + 1), 'missing id/status frontmatter');
	}
	ok('proposal frontmatter');
}

const steps = {
	structure: checkStructure,
	readme: checkReadmeLinks,
	language: checkEnglishRule,
	config: checkConfig,
	proposals: checkProposals,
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