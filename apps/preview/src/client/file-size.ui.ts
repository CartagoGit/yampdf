const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

export function formatByteSize(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
	if (bytes < 1024) return `${Math.round(bytes)} B`;

	let unitIndex = 1;
	let value = bytes / 1024;
	while (value >= 1024 && unitIndex < BYTE_UNITS.length - 1) {
		value /= 1024;
		unitIndex++;
	}

	const displayValue = value.toFixed(1).replace(/\.0$/, '');
	return `${displayValue} ${BYTE_UNITS[unitIndex]}`;
}
