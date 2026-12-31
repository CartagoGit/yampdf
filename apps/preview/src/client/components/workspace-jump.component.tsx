import { AppActionButton } from '../../../../../libs/app-shell/app-action.component.tsx';

const destinations = {
	editor: { panel: 'editorPanel', heading: 'editorTitle', label: 'Editor' },
	result: { panel: 'pdfPanel', heading: 'resultTitle', label: 'Result' },
} as const;

export function WorkspaceJump({ destination }: { destination: keyof typeof destinations }) {
	const target = destinations[destination];

	function jump(): void {
		if (document.fullscreenElement) return;
		const heading = document.getElementById(target.heading);
		if (!heading) return;

		heading.focus({ preventScroll: true });
		// Read both boxes in the same frame after focus and locale changes have reflowed the toolbar.
		requestAnimationFrame(() => {
			if (document.fullscreenElement || document.activeElement !== heading) return;
			const bar = document.querySelector('.app-shell__bar--sticky');
			const stickyTop = bar ? Number.parseFloat(getComputedStyle(bar).top) || 0 : 0;
			const clearance = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
			const inset = (bar?.getBoundingClientRect().height ?? 0) + stickyTop + clearance;
			const top = Math.floor(window.scrollY + heading.getBoundingClientRect().top - inset);
			const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
			window.scrollTo({ top, behavior: reducedMotion ? 'instant' : 'smooth' });
		});
	}

	return <AppActionButton type="button" className="mini workspace-jump" aria-controls={target.panel} onClick={jump}>
		<span data-i18n={destination === 'editor' ? 'editorPanel' : 'resultPanel'}>{target.label}</span>
		<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor"
			strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d={destination === 'editor' ? 'M8 13V3m-4 4 4-4 4 4' : 'M8 3v10m-4-4 4 4 4-4'} />
		</svg>
	</AppActionButton>;
}
