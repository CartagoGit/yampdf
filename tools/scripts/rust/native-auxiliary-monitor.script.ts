import { NATIVE_AUX_MONITOR_FLAG, runNativeAuxiliaryMonitor } from '../../../libs/native/native.helper.ts';

if (import.meta.main && process.argv[2] === NATIVE_AUX_MONITOR_FLAG) {
	await runNativeAuxiliaryMonitor();
}
