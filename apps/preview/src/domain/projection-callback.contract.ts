export const PROJECTION_CALLBACK_ARGUMENT_NAMES = Object.freeze(['item', 'index', 'asset', 'base'] as const);

export type ProjectionCallbackRuntime =
	| 'browser-ts'
	| 'browser-js'
	| 'server-ts'
	| 'server-js'
	| 'server-python'
	| 'server-php'
	| 'c-job';

export interface ProjectionCallbackContract {
	/** JavaScript/Python identifiers used by the execution wrapper. */
	argumentNames: typeof PROJECTION_CALLBACK_ARGUMENT_NAMES;
	/** Language-specific names shown in callback help and suggestions. */
	displayLabels: readonly string[];
}

const STANDARD_CALLBACK_LABELS = Object.freeze([...PROJECTION_CALLBACK_ARGUMENT_NAMES]);
const PHP_CALLBACK_LABELS = Object.freeze(PROJECTION_CALLBACK_ARGUMENT_NAMES.map((name) => `$${name}`));

const STANDARD_CALLBACK: ProjectionCallbackContract = Object.freeze({
	argumentNames: PROJECTION_CALLBACK_ARGUMENT_NAMES,
	displayLabels: STANDARD_CALLBACK_LABELS,
});

const PHP_CALLBACK: ProjectionCallbackContract = Object.freeze({
	argumentNames: PROJECTION_CALLBACK_ARGUMENT_NAMES,
	displayLabels: PHP_CALLBACK_LABELS,
});

/** C ABI examples exchange neutral jobs; they do not have a projection callback. */
export function projectionCallbackContract(runtime: ProjectionCallbackRuntime): ProjectionCallbackContract | null {
	if (runtime === 'c-job') return null;
	return runtime === 'server-php' ? PHP_CALLBACK : STANDARD_CALLBACK;
}
