import createLess from 'less/lib/less/index.js';
import defaultOptions from 'less/lib/less/default-options.js';

// No browser or Node adapter. No file managers can read local or remote imports.
// The parser creates a loader even for an empty plugin list.
const less = createLess({}, []);
less.options = defaultOptions();
less.PluginLoader = class {};

export async function compileLess(content: string): Promise<string> {
	if (/@import\s+(?:url\()?['"]?(?:https?:|\/\/)/i.test(content)) {
		throw new Error('Remote Less imports are not allowed in the local preview');
	}
	const output = await less.render(content, {
		filename: 'preview.less',
		javascriptEnabled: false,
		compress: false,
	});
	return output.css;
}
