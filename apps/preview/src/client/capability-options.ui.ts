import jobSchema from '../../../../product/yampdf/core/contract/job.schema.json';
import type { ImageOptimization } from '../../../../product/yampdf/bindings/ts/src/index.ts';
import type { CompiledCapabilityCatalog } from '../../../../libs/capabilities/capability.model.ts';
import { operationFieldMetadata } from '../../../../libs/capabilities/operation-field-metadata.service.ts';

type Mode = ImageOptimization['mode'];

interface ImagePolicySchema {
	readonly properties: {
		readonly imageOptimization: {
			readonly default: { readonly mode: string; readonly qualityPercent?: number };
			readonly oneOf: readonly {
				readonly properties: {
					readonly mode: { readonly const?: string; readonly enum?: readonly string[] };
					readonly qualityPercent?: { readonly minimum: number; readonly maximum: number; readonly default?: number };
				};
			}[];
		};
	};
}

export function imageOptimizationPolicyMetadata(schema: ImagePolicySchema = jobSchema) {
	const policy = schema.properties.imageOptimization;
	const variants = policy.oneOf.map(({ properties }) => properties);
	const modes = [...new Set(variants.flatMap(({ mode }) => mode.const ? [mode.const] : mode.enum ?? []))];
	const lossyMode = 'lossy' as const;
	const quality = variants.find(({ mode }) => mode.const === lossyMode)?.qualityPercent;
	const { mode, qualityPercent } = policy.default;
	if (!quality || !Number.isSafeInteger(quality.minimum) || !Number.isSafeInteger(quality.maximum)
		|| quality.minimum > quality.maximum || !modes.includes(mode)) {
		throw new Error('Invalid image optimization schema policy');
	}
	const { minimum, maximum, default: qualityDefault } = quality;
	const isValidQuality = (value: number | undefined) =>
		typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maximum;
	if ((qualityDefault !== undefined && !isValidQuality(qualityDefault))
		|| (mode === lossyMode ? !isValidQuality(qualityPercent) : qualityPercent !== undefined)) {
		throw new Error('Invalid image optimization schema default');
	}
	return {
		modes: modes as Mode[],
		defaultPolicy: { mode: mode as Mode, ...(qualityPercent === undefined ? {} : { qualityPercent }) } satisfies ImageOptimization,
		lossyMode,
		qualityMinimum: minimum,
		qualityMaximum: maximum,
		initialLossyQuality: qualityDefault ?? Math.min(maximum, Math.max(minimum, 95)),
	};
}

export const IMAGE_OPTIMIZATION_OPTIONS = imageOptimizationPolicyMetadata();

export function imageOptimizationOptionMetadata(catalog: CompiledCapabilityCatalog, schema: ImagePolicySchema = jobSchema) {
	const operationIds = catalog.operations
		.filter((operation) => operation.available !== false
			&& operationFieldMetadata(operation, schema).some(({ name }) => name === 'imageOptimization'))
		.map(({ id }) => id);
	return {
		...(schema === jobSchema ? IMAGE_OPTIMIZATION_OPTIONS : imageOptimizationPolicyMetadata(schema)),
		operationIds,
	};
}
