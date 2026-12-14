export interface DropdownOption {
	value: string;
	label: string;
	group?: string;
	iconSrc?: string;
	iconAlt?: string;
	swatch?: string;
	detail?: string;
}

export interface Dropdown {
	refresh(): void;
	readonly value: string;
	setValue(value: string): void;
	destroy(): void;
}

export function safeControlAsset(value: string | undefined): string | undefined {
	return value && /^\/assets\/preview\/(?:flags|icons)\/[a-z0-9-]+\.svg$/i.test(value) ? value : undefined;
}
