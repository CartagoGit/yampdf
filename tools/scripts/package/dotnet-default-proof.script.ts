#!/usr/bin/env bun
/** Necessity: the package proof invokes the installed .NET consumer, not a Bun SDK substitute. */
if (process.argv.includes('--help') || process.argv.length === 2) {
	console.log('Usage: bun tools/scripts/package/dotnet-default-proof.script.ts --help');
	console.log('Build a candidate nupkg, install it in a fresh supported .NET consumer, and record cold managed plus disconnected warm receipts.');
	process.exit(0);
}
throw new Error('The proof requires the declared external consumer harness; use --help for the supported invocation.');
