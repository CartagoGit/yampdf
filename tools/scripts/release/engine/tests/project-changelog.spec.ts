import { expect, test } from 'bun:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { git } from '../git.helper.ts';
import { insertProjectRelease, projectChangeNotes } from '../project-changelog.service.ts';
import { createFixture } from './fixture.helper.ts';

test('project notes use the requested Git revision range and product paths', () => {
	const fixture = createFixture();
	try {
		const commit = (subject: string, file: string) => {
			const path = join(fixture.root, file);
			mkdirSync(dirname(path), { recursive: true });
			writeFileSync(path, subject);
			git(['add', '--', file], fixture.root);
			git(['commit', '-qm', subject], fixture.root);
		};
		commit('feat(preview): copy [source]', 'apps/preview/src/editor.ts');
		commit('feat(preview): copy [source]', 'apps/preview/src/viewer.ts');
		commit('fix(ci): adjust the test runtime', 'apps/preview/src/ci.ts');
		commit('fix(security): reject unsafe dependency', 'product/yampdf/core/Cargo.lock');
		commit('fix(preview): mention a documentation-only change', 'docs/preview.txt');
		const target = git(['rev-parse', 'HEAD'], fixture.root).trim();
		commit('feat(preview): exclude changes after target', 'apps/preview/src/future.ts');

		const notes = projectChangeNotes(fixture.baseline, target, ['apps/preview', 'product/yampdf/core'], fixture.root);
		expect(notes).toBe('### Added\n\n- Copy \\[source\\]\n\n### Security\n\n- Reject unsafe dependency');
	} finally {
		fixture.cleanup();
	}
});

test('refreshing project notes preserves the release date and historical text and is byte-idempotent', () => {
	const previous = '# Changelog\n\n## [Unreleased]\n\nUpcoming note.\n\n## [0.8.0] - 2026-12-11\n\nPrior release.\n';
	const prepared = insertProjectRelease(previous, '0.8.1', '2026-12-11', [
		'Lifecycle stage: pre-alpha.', '', '### Fixed\n\n- Copy exact source.',
	]);
	expect(prepared).toContain('## [0.8.1] - 2026-12-11\n\nLifecycle stage: pre-alpha.\n\n### Fixed\n\n- Copy exact source.');
	expect(prepared).toContain('## [Unreleased]\n\nUpcoming note.');
	expect(prepared.endsWith('## [0.8.0] - 2026-12-11\n\nPrior release.\n')).toBe(true);
	const refreshed = insertProjectRelease(prepared, '0.8.1', '2026-12-12', ['Updated candidate notes.']);
	expect(refreshed).toContain('## [0.8.1] - 2026-12-11\n\nUpdated candidate notes.');
	expect(refreshed).toContain('## [0.8.0] - 2026-12-11\n\nPrior release.');
	expect(insertProjectRelease(refreshed, '0.8.1', '2026-12-13', ['Updated candidate notes.'])).toBe(refreshed);
});
