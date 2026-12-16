import { USER_ROLE } from './user.js';

// A credit limit boost raises the credit_limit of selected vendors by a
// percentage or by a fixed SR amount between two calendar dates (inclusive, in
// the business timezone).
// Its status is derived from those dates and deleted_at, never stored.
//
// Only a scheduled boost can have its start date changed; scheduled and active
// boosts can be edited and deleted; ended and deleted boosts are read-only.

export const CREDIT_LIMIT_BOOST_STATUS = {
	SCHEDULED: 'scheduled',
	ACTIVE: 'active',
	ENDED: 'ended',
	DELETED: 'deleted'
};

export const CREDIT_LIMIT_BOOST_STATUS_LABELS = {
	[CREDIT_LIMIT_BOOST_STATUS.SCHEDULED]: 'Scheduled',
	[CREDIT_LIMIT_BOOST_STATUS.ACTIVE]: 'Active',
	[CREDIT_LIMIT_BOOST_STATUS.ENDED]: 'Ended',
	[CREDIT_LIMIT_BOOST_STATUS.DELETED]: 'Deleted'
};

// Shortest deletion reason accepted, matching MANUAL_ADJUSTMENT notes.
export const CREDIT_LIMIT_BOOST_MIN_REASON_LENGTH = 3;

// Owner only, matching manageBusinessSettings: boosts are set up in Settings.
export const CREDIT_LIMIT_BOOST_ROLES = [USER_ROLE.OWNER];

// How the increase is expressed: credit_limit_boosts.increase_type. A percent
// boost fills `percentage`, an amount boost fills `increase_amount`.
export const CREDIT_LIMIT_BOOST_TYPE = {
	PERCENT: 'percent',
	AMOUNT: 'amount'
};

// Highest increase allowed, enforced by both the create form and the API.
export const CREDIT_LIMIT_BOOST_MAX_PERCENTAGE = 500;
// Highest SR increase allowed, enforced by both the create form and the API.
export const CREDIT_LIMIT_BOOST_MAX_AMOUNT = 1000000;

// Status text colours, the same as each status's pill (StatusPill).
export const CREDIT_LIMIT_BOOST_STATUS_COLORS = {
	[CREDIT_LIMIT_BOOST_STATUS.SCHEDULED]: '#3341C9',
	[CREDIT_LIMIT_BOOST_STATUS.ACTIVE]: '#0E8F53',
	[CREDIT_LIMIT_BOOST_STATUS.ENDED]: '#8C8D8F',
	[CREDIT_LIMIT_BOOST_STATUS.DELETED]: '#E72D2D'
};

const DAY_MS = 24 * 60 * 60 * 1000;

function daysBetween(from, to) {
	return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

function pluralDays(count) {
	return `${count} ${count === 1 ? 'day' : 'days'}`;
}

/**
 * 'Scheduled, starts in 28 days' / 'Active, ends in 8 days' / 'Active, ends
 * today'; ended and deleted limits show their plain label. `today` is the
 * 'YYYY-MM-DD' business day api.creditBoost.list returns.
 */
export function getBoostStatusLabel(boost, today) {
	const label = CREDIT_LIMIT_BOOST_STATUS_LABELS[boost.status];
	if (!today) return label;
	if (boost.status === CREDIT_LIMIT_BOOST_STATUS.SCHEDULED) {
		return `${label}, starts in ${pluralDays(daysBetween(today, boost.startsOn))}`;
	}
	if (boost.status === CREDIT_LIMIT_BOOST_STATUS.ACTIVE) {
		const daysLeft = daysBetween(today, boost.endsOn);
		return daysLeft === 0 ? `${label}, ends today` : `${label}, ends in ${pluralDays(daysLeft)}`;
	}
	return label;
}

/**
 * A boost's increase from a credit_limit_boosts row or the
 * active_credit_limit_boosts view: { increaseType, percentage, increaseAmount },
 * the unused one of the two values null.
 */
export function toBoostIncrease(row) {
	const isAmount = row.increase_type === CREDIT_LIMIT_BOOST_TYPE.AMOUNT;
	return {
		increaseType: isAmount ? CREDIT_LIMIT_BOOST_TYPE.AMOUNT : CREDIT_LIMIT_BOOST_TYPE.PERCENT,
		percentage: isAmount ? null : parseFloat(row.percentage),
		increaseAmount: isAmount ? parseFloat(row.increase_amount) : null
	};
}

/**
 * The limit a vendor actually has while a boost is active. `increase` is
 * { increaseType, percentage, increaseAmount }, as toBoostIncrease returns.
 */
export function getBoostedCreditLimit(creditLimit, increase) {
	const base = parseFloat(creditLimit) || 0;
	if (increase?.increaseType === CREDIT_LIMIT_BOOST_TYPE.AMOUNT) {
		return +(base + (parseFloat(increase.increaseAmount) || 0)).toFixed(2);
	}
	const pct = parseFloat(increase?.percentage) || 0;
	return +(base * (1 + pct / 100)).toFixed(2);
}

/** 'SR 14,000.00' (or 'SR 14,000.50'), how an amount boost's increase is shown. */
export function formatBoostAmount(amount) {
	const value = parseFloat(amount) || 0;
	return `SR ${value.toLocaleString('en-US', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	})}`;
}
