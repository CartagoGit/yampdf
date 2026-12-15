import {
	DEFAULT_IMAGE_OPTIMIZATION,
	IMAGE_QUALITY_MAX,
	IMAGE_QUALITY_MIN,
	IMAGE_OPTIMIZATION_MODES,
	INITIAL_LOSSY_QUALITY,
} from '../image-optimization.model.ts';
import type { ImageOptimization } from '../../../../../product/yampdf/bindings/ts/src/index.ts';
import { t, type StringKey } from '../i18n.ui.ts';

const MODE_LABELS: Record<ImageOptimization['mode'], StringKey> = {
	none: 'imageOptimizationNone',
	lossless: 'imageOptimizationLossless',
	lossy: 'imageOptimizationLossy',
};

export function ImageOptimizationComponent() {
	return (
		<fieldset id="imageOptimization" className="image-optimization">
			<legend data-i18n="imageOptimizationLabel">{t('imageOptimizationLabel', 'en')}</legend>
			<div className="segmented-control">
				{IMAGE_OPTIMIZATION_MODES.map((mode) => {
					const label = MODE_LABELS[mode];
					return <label key={mode}>
						<input name="imageOptimizationMode" type="radio" value={mode} defaultChecked={DEFAULT_IMAGE_OPTIMIZATION.mode === mode} />
						<span data-i18n={label}>{t(label, 'en')}</span>
					</label>;
				})}
			</div>
			<p id="imageOptimizationNoneHint" className="image-optimization__hint" data-i18n="imageOptimizationNoneHint" hidden>
				{t('imageOptimizationNoneHint', 'en')}
			</p>
			<p id="imageOptimizationLosslessHint" className="image-optimization__hint" data-i18n="imageOptimizationLosslessHint">
				{t('imageOptimizationLosslessHint', 'en')}
			</p>
			<div id="imageOptimizationQuality" className="image-optimization__quality" hidden>
				<label className="image-optimization__slider">
					<span data-i18n="imageOptimizationQuality">{t('imageOptimizationQuality', 'en')}</span>
					<input type="range" id="imageOptimizationRange" min={IMAGE_QUALITY_MIN} max={IMAGE_QUALITY_MAX} defaultValue={INITIAL_LOSSY_QUALITY} aria-describedby="imageOptimizationLossyHint" />
				</label>
				<label className="image-optimization__percentage">
					<span className="sr-only" data-i18n="imageOptimizationPercent">{t('imageOptimizationPercent', 'en')}</span>
					<input type="number" id="imageOptimizationPercent" min={IMAGE_QUALITY_MIN} max={IMAGE_QUALITY_MAX} defaultValue={INITIAL_LOSSY_QUALITY} />
					<span aria-hidden="true">%</span>
				</label>
				<p id="imageOptimizationLossyHint" className="image-optimization__hint" data-i18n="imageOptimizationLossyHint">
					{t('imageOptimizationLossyHint', 'en')}
				</p>
			</div>
		</fieldset>
	);
}
