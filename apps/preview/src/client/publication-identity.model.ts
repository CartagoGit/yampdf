export interface PublicationIdentity {
	readonly templateId: string | null;
	readonly applicationIntentId: string | null;
	readonly publicationIndependentToken: string;
}

function identityPart(value: unknown, label: string): string {
	if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} is required`);
	return value.trim();
}

export function createPublicationIdentity(
	templateId: string | null,
	applicationIntentId: string | null,
	publicationIndependentToken: string,
): PublicationIdentity {
	const token = identityPart(publicationIndependentToken, 'Publication-independent token');
	if (templateId === null && applicationIntentId === null) {
		return Object.freeze({ templateId: null, applicationIntentId: null, publicationIndependentToken: token });
	}
	return Object.freeze({
		templateId: identityPart(templateId, 'Template id'),
		applicationIntentId: identityPart(applicationIntentId, 'Application intent id'),
		publicationIndependentToken: token,
	});
}

export function createTemplatePublicationIdentity(
	templateId: string,
	publicationIndependentToken: string,
): PublicationIdentity {
	const normalizedTemplateId = identityPart(templateId, 'Template id');
	const token = identityPart(publicationIndependentToken, 'Publication-independent token');
	return createPublicationIdentity(
		normalizedTemplateId,
		`template-application:${token}:${normalizedTemplateId}`,
		token,
	);
}

export function createNeutralPublicationIdentity(publicationIndependentToken: string): PublicationIdentity {
	return createPublicationIdentity(null, null, publicationIndependentToken);
}
