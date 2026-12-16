import { env } from '$env/dynamic/public';

export const ENVIRONMENTS = {
	DEV: 'dev',
	STAGING: 'staging',
	PRODUCTION: 'production'
};

const VALID_ENVIRONMENTS = Object.values(ENVIRONMENTS);

function resolveEnvironment() {
	const value = (env.PUBLIC_ENVIRONMENT || '').trim().toLowerCase();

	if (VALID_ENVIRONMENTS.includes(value)) return value;

	// An unset or misspelled value must never silently resolve to production,
	// where it would point writes at the production bucket.
	if (value) {
		console.warn(`[environment] Unknown PUBLIC_ENVIRONMENT "${value}", falling back to "dev"`);
	}
	return ENVIRONMENTS.DEV;
}

export const ENVIRONMENT = resolveEnvironment();

export const isDev = ENVIRONMENT === ENVIRONMENTS.DEV;
export const isStaging = ENVIRONMENT === ENVIRONMENTS.STAGING;
export const isProduction = ENVIRONMENT === ENVIRONMENTS.PRODUCTION;

