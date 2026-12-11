import schema from '../../../../product/yampdf/core/contract/job.schema.json';
import type { ImageOptimization } from '../../../../product/yampdf/bindings/ts/src/index.ts';

export type ImageOptimizationPolicy =
	| { readonly mode: Exclude<ImageOptimization['mode'], 'lossy'> }
	| { readonly mode: 'lossy'; readonly qualityPercent: number };

const policy = schema.properties.imageOptimization;
const quality = policy.oneOf[1]!.properties.qualityPercent!;
export const IMAGE_QUALITY_MIN = quality.minimum;
export const IMAGE_QUALITY_MAX = quality.maximum;
export const INITIAL_LOSSY_QUALITY = 95;

export const DEFAULT_IMAGE_OPTIMIZATION: ImageOptimizationPolicy = Object.freeze({
	mode: policy.default.mode as 'lossless',
});

export function parseImageOptimization(value: unknown): ImageOptimizationPolicy | null {
	if (value === undefined) return DEFAULT_IMAGE_OPTIMIZATION;
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const { mode, qualityPercent } = value as Partial<ImageOptimization>;
	if (mode === 'none' || mode === 'lossless') return qualityPercent === undefined ? { mode } : null;
	if (mode !== 'lossy' || typeof qualityPercent !== 'number' || !Number.isInteger(qualityPercent)
		|| qualityPercent < IMAGE_QUALITY_MIN || qualityPercent > IMAGE_QUALITY_MAX) return null;
	return { mode, qualityPercent };
}
