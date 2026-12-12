/** Validate that local SDK package metadata reflects Release Engine state. */
export function assertSdkVersionsMatchLedger(
	components: Record<string, { version: string } | undefined>,
	versions: Record<string, string>,
): void {
	for (const id of ['go', 'dotnet', 'java']) {
		const ledgerVersion = versions[id] ?? '0.0.0';
		const packagedVersion = components[id]?.version;
		if (packagedVersion !== ledgerVersion) {
			throw new Error(`${id} package metadata is ${packagedVersion ?? '(missing)'}; release ledger says ${ledgerVersion}`);
		}
	}
}
