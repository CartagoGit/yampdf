const LANGUAGE_ICON_FILES = {
	ts: 'typescript.svg', typescript: 'typescript.svg',
	js: 'javascript.svg', javascript: 'javascript.svg',
	java: 'java.svg', jdk: 'java.svg', openjdk: 'java.svg',
	python: 'python.svg', py: 'python.svg',
	go: 'go.svg', golang: 'go.svg',
	ruby: 'ruby.svg', rb: 'ruby.svg',
	c: 'c.svg',
	cpp: 'cplusplus.svg', cplusplus: 'cplusplus.svg', 'c++': 'cplusplus.svg',
	rust: 'rust.svg', 'rust-core': 'rust.svg', core: 'rust.svg', 'yampdf-core': 'rust.svg',
	dotnet: 'dotnetcore.svg', dotnetcore: 'dotnetcore.svg', '.net': 'dotnetcore.svg', net: 'dotnetcore.svg',
	csharp: 'csharp.svg', cs: 'csharp.svg', 'c#': 'csharp.svg',
	php: 'php.svg',
	html: 'html5.svg', html5: 'html5.svg',
	css: 'css3.svg', css3: 'css3.svg',
	scss: 'sass.svg', sass: 'sass.svg',
	less: 'less.svg',
	kotlin: 'kotlin.svg', kt: 'kotlin.svg',
} as const;

export function languageIconHref(base: string, id: string): string | undefined {
	const key = id.trim().toLowerCase();
	if (!Object.hasOwn(LANGUAGE_ICON_FILES, key)) return undefined;
	const filename = LANGUAGE_ICON_FILES[key as keyof typeof LANGUAGE_ICON_FILES];
	const normalizedBase = base.endsWith('/') ? base : `${base}/`;
	return `${normalizedBase}assets/languages/${filename}`;
}
