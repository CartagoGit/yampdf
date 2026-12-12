import {
	DEFAULT_IMAGE_OPTIMIZATION,
	INITIAL_LOSSY_QUALITY,
	parseImageOptimization,
	type ImageOptimizationPolicy,
} from './image-optimization.model.ts';

export function bindImageOptimizationControl(panel: HTMLFieldSetElement, onChange: () => void) {
	const modes = panel.querySelectorAll<HTMLInputElement>('input[name="imageOptimizationMode"]');
	const range = panel.querySelector<HTMLInputElement>('#imageOptimizationRange')!;
	const percentage = panel.querySelector<HTMLInputElement>('#imageOptimizationPercent')!;
	const quality = panel.querySelector<HTMLElement>('#imageOptimizationQuality')!;
	const original = panel.querySelector<HTMLElement>('#imageOptimizationNoneHint')!;
	const lossless = panel.querySelector<HTMLElement>('#imageOptimizationLosslessHint')!;

	function read(): ImageOptimizationPolicy {
		const mode = Array.from(modes).find((input) => input.checked)?.value;
		return parseImageOptimization({ mode, ...(mode === 'lossy' ? { qualityPercent: range.valueAsNumber } : {}) })
			?? DEFAULT_IMAGE_OPTIMIZATION;
	}

	function refresh(): void {
		const { mode } = read();
		quality.hidden = mode !== 'lossy';
		original.hidden = mode !== 'none';
		lossless.hidden = mode !== 'lossless';
		percentage.value = range.value;
	}

	function write(value?: ImageOptimizationPolicy): void {
		const next = value ?? DEFAULT_IMAGE_OPTIMIZATION;
		for (const mode of modes) mode.checked = mode.value === next.mode;
		range.valueAsNumber = next.mode === 'lossy' ? next.qualityPercent : INITIAL_LOSSY_QUALITY;
		refresh();
	}

	for (const mode of modes) {
		mode.addEventListener('change', () => { refresh(); onChange(); });
	}
	range.addEventListener('input', () => { refresh(); onChange(); });
	percentage.addEventListener('input', () => {
		if (!percentage.validity.valid || !Number.isInteger(percentage.valueAsNumber)) return;
		range.valueAsNumber = percentage.valueAsNumber;
		refresh();
		onChange();
	});
	percentage.addEventListener('blur', refresh);
	refresh();
	function setSupported(supported: boolean): void {
		panel.hidden = !supported;
	}

	return { read, write, setSupported };
}
