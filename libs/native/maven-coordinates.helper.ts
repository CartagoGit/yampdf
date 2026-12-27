export const YAMPDF_MAVEN_ARTIFACT = 'yampdf-java';

export function parseMavenPackage(packageName: string) {
	const [group, artifact, ...extra] = packageName.split(':');
	if (!group || !artifact || extra.length
		|| !/^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)+$/u.test(group) || !/^[a-zA-Z0-9_-]+$/u.test(artifact)) {
		throw new Error('Invalid Maven package coordinate');
	}
	return { group, artifact, packageName };
}

export function mavenRepositoryPath(packageName: string, version: string): string {
	const { group, artifact } = parseMavenPackage(packageName);
	if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:-[a-zA-Z0-9]+(?:[.-][a-zA-Z0-9]+)*)?$/u.test(version)) {
		throw new Error('Invalid Maven artifact version');
	}
	return `${group.replaceAll('.', '/')}/${artifact}/${version}`;
}

/** Read the explicit project coordinates, before any nested dependency or plugin. */
export function parseMavenPomCoordinates(pom: string) {
	const match = /^\s*(?:<\?xml[^?]*\?>\s*)?<project(?:\s[^>]*)?>\s*(?:<modelVersion>[^<]+<\/modelVersion>\s*)?<groupId>\s*([^<>]+?)\s*<\/groupId>\s*<artifactId>\s*([^<>]+?)\s*<\/artifactId>\s*<version>\s*([^<>]+?)\s*<\/version>/u
		.exec(pom.replace(/<!--[\s\S]*?-->/gu, ''));
	if (!match) throw new Error('Missing explicit Maven project coordinates');
	const coordinate = parseMavenPackage(`${match[1]}:${match[2]}`);
	const version = match[3]!;
	return { ...coordinate, version, path: mavenRepositoryPath(coordinate.packageName, version) };
}
