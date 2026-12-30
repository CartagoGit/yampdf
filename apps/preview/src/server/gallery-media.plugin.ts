import type { BunPlugin } from 'bun';

// Keep small inline marks and empty archives in the entry. Only the browser
// build is split: portable JSON and non-browser consumers retain every byte.
export const INLINE_MEDIA_LIMIT = 4096;

export function galleryMediaPlugin(): BunPlugin {
	const archives = new Map<string, string>();
	const namespace = 'gallery-media';
	return {
		name: namespace,
		setup(build) {
			build.onLoad({ filter: /\.template\.json$/ }, async ({ path }) => {
				const archive = await Bun.file(path).json();
				const record = archive.templates?.[0];
				const media = record?.mediaArchive;
				if (typeof media !== 'string' || media.length <= INLINE_MEDIA_LIMIT) return;
				if (!/^[a-z0-9-]+$/.test(record.id)) throw new Error('Invalid template media ID');
				const name = `gallery-${record.id}.js`;
				archives.set(name, media);
				delete record.mediaArchive;
				return {
					loader: 'js',
					contents: `export default { ...${JSON.stringify(archive)},
						loadMediaArchive: () => import("gallery-media:${name}").then(module => module.default) };`,
				};
			});
			build.onResolve({ filter: /^gallery-media:/ }, ({ path }) => ({
				namespace, path: path.slice(namespace.length + 1),
			}));
			build.onLoad({ filter: /.*/, namespace }, ({ path }) => {
				const media = archives.get(path);
				if (!media) throw new Error(`Unknown built-in media chunk: ${path}`);
				return { loader: 'js', contents: `export default ${JSON.stringify(media)};` };
			});
		},
	};
}
