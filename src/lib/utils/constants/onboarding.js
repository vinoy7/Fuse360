// Consolidated here from $lib/services/constants/OnboardingConstants.js.
// That module still exists and re-exports these; migrate imports to this
// path, then delete it.

export const ONBOARDING_STATUS = {
	PENDING_PASSWORD: 'pending_password',
	PENDING_TERMS: 'pending_terms',
	PENDING_PIN: 'pending_pin',
	COMPLETED: 'completed'
};

export const ONBOARDING_ROUTES = {
	[ONBOARDING_STATUS.PENDING_PASSWORD]: '/onboarding/set-password',
	[ONBOARDING_STATUS.PENDING_TERMS]: '/onboarding/terms',
	[ONBOARDING_STATUS.PENDING_PIN]: '/onboarding/set-pin'
};

// Legal documents accepted during onboarding.
export const LEGAL_DOCUMENT_TYPE = {
	TERMS_OF_SERVICE: 'terms_service',
	PRIVACY_POLICY: 'privacy_policy'
};
