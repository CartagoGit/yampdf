// Less exposes its environment-neutral factory separately from its DOM and Node adapters.
declare module 'less/lib/less/index.js' {
	export default function createLess(environment: object, managers: never[]): Pick<typeof import('less'), 'render'> & {
		options: object;
		PluginLoader: new () => object;
	};
}
declare module 'less/lib/less/default-options.js' {
	export default function defaultOptions(): object;
}
