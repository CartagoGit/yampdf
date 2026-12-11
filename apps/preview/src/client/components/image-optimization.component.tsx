import {
	IMAGE_QUALITY_MAX,
	IMAGE_QUALITY_MIN,
	INITIAL_LOSSY_QUALITY,
} from '../image-optimization.model.ts';

export function ImageOptimizationComponent() {
	return (
		<fieldset id="imageOptimization" className="image-optimization">
			<legend data-i18n="imageOptimizationLabel">Image optimization</legend>
			<div className="segmented-control">
				<label><input name="imageOptimizationMode" type="radio" value="none" /><span data-i18n="imageOptimizationNone">None</span></label>
				<label><input name="imageOptimizationMode" type="radio" value="lossless" defaultChecked /><span data-i18n="imageOptimizationLossless">Lossless</span></label>
				<label><input name="imageOptimizationMode" type="radio" value="lossy" /><span data-i18n="imageOptimizationLossy">Lossy</span></label>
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
