/** Pinned Java archive dependency versions are read from the Java source POM. */
export interface JavaToolchainPin {
	jacksonCoreVersion: string;
	jacksonCoreSha256: string;
}

export function parseJavaToolchainPin(pom: string): JavaToolchainPin {
	const jacksonCoreVersion = /<jackson-core\.version>(\d+\.\d+\.\d+)<\/jackson-core\.version>/u.exec(pom)?.[1];
	const jacksonCoreSha256 = /<jackson-core\.sha256>([a-f0-9]{64})<\/jackson-core\.sha256>/u.exec(pom)?.[1];
	if (!jacksonCoreVersion || !jacksonCoreSha256) {
		throw new Error('Java POM must pin the Jackson Core version and SHA-256');
	}
	return { jacksonCoreVersion, jacksonCoreSha256 };
}
