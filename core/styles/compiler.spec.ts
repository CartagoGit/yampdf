import { describe, expect, test } from 'bun:test';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compileStyle, compileStyles } from './compiler.service.ts';
import { YamPdfError } from '../contract/index.ts';

describe('css passthrough', () => {
	test('inline css verbatim', () => {
		expect(compileStyle({ type: 'css', content: 'body{color:red}' })).toBe('body{color:red}');
	});
	test('css file read', () => {
		const dir = mkdtempSync(join(tmpdir(), 'yampdf-css-'));
		try {
			writeFileSync(join(dir, 'a.css'), 'p{margin:0}');
			expect(compileStyle({ type: 'css', file: 'a.css' }, { baseDir: dir })).toBe('p{margin:0}');
		} finally { rmSync(dir, { recursive: true, force: true }); }
	});
	test('missing file is RESOURCE_MISSING', () => {
		try {
			compileStyle({ type: 'css', file: '/nonexistent/yampdf.css' });
			throw new Error('should throw');
		} catch (e) {
			expect((e as YamPdfError).diagnostic.code).toBe('RESOURCE_MISSING');
		}
	});
});

describe('real Dart Sass compilation', () => {
	test('scss variables and nesting compile', () => {
		const css = compileStyle({ type: 'scss', content: '$c: #0A1E5E; .x { color: $c; .y { font-size: 2mm; } }' });
		expect(css).toContain('#0A1E5E');
		expect(css).toContain('.x .y');
	}, 30000);
	test('scss @import resolves against baseDir', () => {
		const dir = mkdtempSync(join(tmpdir(), 'yampdf-scss-'));
		try {
			writeFileSync(join(dir, '_vars.scss'), '$brand: #3FE0D0;');
			writeFileSync(join(dir, 'main.scss'), '@import "vars"; .b { color: $brand; }');
			const css = compileStyle({ type: 'scss', file: 'main.scss' }, { baseDir: dir });
			expect(css).toContain('#3FE0D0');
		} finally { rmSync(dir, { recursive: true, force: true }); }
	}, 30000);
	test('indented sass syntax compiles', () => {
		const css = compileStyle({ type: 'sass', content: '$c: #F7F0E3\n.z\n  color: $c\n' });
		expect(css).toContain('#F7F0E3');
	}, 30000);
	test('broken scss is COMPILE_FAILED with safe detail', () => {
		try {
			compileStyle({ type: 'scss', content: '.x { color: $undefined-var; ' });
			throw new Error('should throw');
		} catch (e) {
			expect((e as YamPdfError).diagnostic.code).toBe('COMPILE_FAILED');
			expect((e as YamPdfError).diagnostic.message.length).toBeLessThanOrEqual(300);
		}
	}, 30000);
	test('unknown preprocessor is UNSUPPORTED_CAPABILITY', () => {
		try {
			compileStyle({ type: 'less' as never, content: 'x' });
			throw new Error('should throw');
		} catch (e) {
			expect((e as YamPdfError).diagnostic.code).toBe('UNSUPPORTED_CAPABILITY');
		}
	});
});

describe('ordered multiple sheets', () => {
	test('order preserved across css+scss', () => {
		const css = compileStyles([
			{ type: 'css', content: '/*first*/' },
			{ type: 'scss', content: '$v: 1mm; .second { width: $v; }' },
			{ type: 'css', content: '/*third*/' },
		]);
		expect(css.indexOf('/*first*/')).toBeLessThan(css.indexOf('.second'));
		expect(css.indexOf('.second')).toBeLessThan(css.indexOf('/*third*/'));
	}, 30000);
});