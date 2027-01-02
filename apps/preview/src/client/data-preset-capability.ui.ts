import type { CoreOperationCapability } from '../../../../libs/capabilities/capability.model.ts';
import type { DataPreset } from './data-presets.ui.ts';

export type DataPresetAvailability = 'available' | 'no-source' | 'unavailable';

export interface DataPresetCapabilityState {
	readonly availability: DataPresetAvailability;
	readonly operationId: string | null;
	readonly presets: readonly DataPreset[];
}

/** Remembers a repeat preset across operation switches, but clears on any custom edit. */
export class RepeatPresetSelectionMemory {
	private selectedId: string | null = null;

	get value(): string | null {
		return this.selectedId;
	}

	remember(id: string): void {
		this.selectedId = id;
	}

	clear(): void {
		this.selectedId = null;
	}
}

/** Data variants are repeat inputs. Unknown and unavailable catalog operations fail closed. */
export function dataPresetCapabilityState(
	operation: CoreOperationCapability | null,
	presets: readonly DataPreset[],
): DataPresetCapabilityState {
	if (!operation) return { availability: 'no-source', operationId: null, presets: [] };
	if (operation.available === false) return { availability: 'unavailable', operationId: operation.id, presets: [] };
	if (operation.id !== 'repeat') return { availability: 'no-source', operationId: operation.id, presets: [] };
	return {
		availability: 'available',
		operationId: operation.id,
		presets: presets.filter((preset) => (preset.capabilityOperationId ?? 'repeat') === operation.id),
	};
}
