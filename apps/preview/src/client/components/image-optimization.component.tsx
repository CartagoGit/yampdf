import {
	DEFAULT_IMAGE_OPTIMIZATION,
	IMAGE_QUALITY_MAX,
	IMAGE_QUALITY_MIN,
	IMAGE_OPTIMIZATION_MODES,
	INITIAL_LOSSY_QUALITY,
} from '../image-optimization.model.ts';
import type { ImageOptimization } from '../../../../../product/yampdf/bindings/ts/src/index.ts';
import type { StringKey } from '../i18n.ui.ts';

const MODE_COPY: Record<ImageOptimization['mode'], { key: StringKey; en: string; es: string }> = {
	none: { key: 'imageOptimizationNone', en: 'None', es: 'Ninguna' },
	lossless: { key: 'imageOptimizationLossless', en: 'Lossless', es: 'Sin pérdida' },
	lossy: { key: 'imageOptimizationLossy', en: 'Lossy', es: 'Con pérdida' },
};

export function ImageOptimizationComponent() {
	return (
		<fieldset id="imageOptimization" className="image-optimization">
			<legend data-i18n="imageOptimizationLabel">Image optimization</legend>
			<div className="segmented-control">
				{IMAGE_OPTIMIZATION_MODES.map((mode) => {
					const label = MODE_COPY[mode];
					if (!label) throw new Error(`Missing localized image optimization label for ${mode}`);
					return <label key={mode}><input name="imageOptimizationMode" type="radio" value={mode} defaultChecked={DEFAULT_IMAGE_OPTIMIZATION.mode === mode} /><span data-i18n={label.key}>{label.en}</span></label>;
				})}
			</div>
			<p id="imageOptimizationNoneHint" className="image-optimization__hint" data-i18n="imageOptimizationNoneHint" hidden>
				Keep the renderer’s original PDF without an optimization pass.
			</p>
			<p id="imageOptimizationLosslessHint" className="image-optimization__hint" data-i18n="imageOptimizationLosslessHint">
				Share identical images without changing their pixels.
			</p>
			<div id="imageOptimizationQuality" className="image-optimization__quality" hidden>
				<label className="image-optimization__slider">
					<span data-i18n="imageOptimizationQuality">JPEG quality</span>
					<input type="range" id="imageOptimizationRange" min={IMAGE_QUALITY_MIN} max={IMAGE_QUALITY_MAX} defaultValue={INITIAL_LOSSY_QUALITY} aria-describedby="imageOptimizationLossyHint" />
				</label>
				<label className="image-optimization__percentage">
					<span className="sr-only" data-i18n="imageOptimizationPercent">Quality percentage</span>
					<input type="number" id="imageOptimizationPercent" min={IMAGE_QUALITY_MIN} max={IMAGE_QUALITY_MAX} defaultValue={INITIAL_LOSSY_QUALITY} />
					<span aria-hidden="true">%</span>
				</label>
				<p id="imageOptimizationLossyHint" className="image-optimization__hint" data-i18n="imageOptimizationLossyHint">
					JPEG encoding can change pixels even at 100%. Use Lossless to preserve them.
				</p>
			</div>
		</fieldset>
	);
}
