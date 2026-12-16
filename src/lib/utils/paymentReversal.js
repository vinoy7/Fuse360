import { businessDayEpoch } from '$lib/utils/timezoneUtils';

/**
 * Roles permitted to reverse a payment. A team member can record a payment but
 * not undo one.
 */
export const REVERSAL_ROLES = ['owner', 'admin'];

/**
 * How long a payment stays reversible, counted inclusively from the day it was
 * recorded: the recording day is day 1, so the last eligible day is
 * `recorded_at + 89 days`.
 */
export const REVERSAL_WINDOW_DAYS = 90;

export function canRoleReverse(role) {
	return REVERSAL_ROLES.includes(String(role || '').toLowerCase());
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Whether a payment recorded at `recordedAt` can still be reversed today.
 *
 * Day 0 is the recording day itself, so days elapsed must be 0..89 inclusive —
 * exactly the 90-day window. A missing or unparseable timestamp returns false:
 * the eligibility of such a row can't be established, and silently allowing the
 * reversal would be the unsafe direction to fail.
 *
 * @param {string|Date} recordedAt - an ISO string (client) or the Date the
 *   postgres driver returns for a `timestamp without time zone` column (server)
 * @param {Date} [now] - injectable for tests
 */
export function isWithinReversalWindow(recordedAt, now = new Date()) {
	// A Date here came from the driver reading stored UTC digits as local time;
	// `now` is a real instant and must not be re-interpreted.
	const recordedDay = businessDayEpoch(recordedAt, { driverLocalDate: true });
	if (recordedDay === null) return false;

	const today = businessDayEpoch(now);
	if (today === null) return false;

	const daysElapsed = Math.round((today - recordedDay) / MS_PER_DAY);
	// A future-dated row (clock skew) is treated as in-window rather than expired.
	return daysElapsed < REVERSAL_WINDOW_DAYS;
}
