const root = document.documentElement;
document.querySelector<HTMLButtonElement>('[data-theme-toggle]')?.addEventListener('click', () => {
	root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
});
