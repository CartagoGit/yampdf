import type { ImageOptimization } from '../../../../product/yampdf/bindings/ts/src/index.ts';
import { IMAGE_OPTIMIZATION_OPTIONS } from './capability-options.ui.ts';

export type ImageOptimizationPolicy =
	| { readonly mode: Exclude<ImageOptimization['mode'], 'lossy'> }
	| { readonly mode: 'lossy'; readonly qualityPercent: number };

export const IMAGE_QUALITY_MIN = IMAGE_OPTIMIZATION_OPTIONS.qualityMinimum;
export const IMAGE_QUALITY_MAX = IMAGE_OPTIMIZATION_OPTIONS.qualityMaximum;
export const INITIAL_LOSSY_QUALITY = IMAGE_OPTIMIZATION_OPTIONS.initialLossyQuality;
export const IMAGE_OPTIMIZATION_MODES = IMAGE_OPTIMIZATION_OPTIONS.modes;
const LOSSY_MODE = IMAGE_OPTIMIZATION_OPTIONS.lossyMode;

export const DEFAULT_IMAGE_OPTIMIZATION: ImageOptimizationPolicy = Object.freeze({
	...IMAGE_OPTIMIZATION_OPTIONS.defaultPolicy,
}) as ImageOptimizationPolicy;

export function parseImageOptimization(value: unknown): ImageOptimizationPolicy | null {
	if (value === undefined) return DEFAULT_IMAGE_OPTIMIZATION;
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const { mode, qualityPercent } = value as Partial<ImageOptimization>;
	if (!IMAGE_OPTIMIZATION_MODES.includes(mode as ImageOptimization['mode'])) return null;
	if (mode !== LOSSY_MODE) return qualityPercent === undefined ? { mode: mode as Exclude<ImageOptimization['mode'], 'lossy'> } : null;
	if (typeof qualityPercent !== 'number' || !Number.isInteger(qualityPercent)
		|| qualityPercent < IMAGE_QUALITY_MIN || qualityPercent > IMAGE_QUALITY_MAX) return null;
	return { mode: LOSSY_MODE as 'lossy', qualityPercent };
}
