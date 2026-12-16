import { businessDayEpoch } from '$lib/utils/timezoneUtils';

/**
 * Whether a cash sale created at `createdAt` can still be cancelled.
 *
 * Only on the business-timezone calendar day it was created: the option ends at
 * midnight, not 24 hours after creation. A missing or unparseable timestamp
 * returns false — the sale's age can't be established, and allowing the
 * cancellation would be the unsafe direction to fail.
 *
 * @param {string|Date} createdAt - an ISO string (client) or the Date the
 *   postgres driver returns for a `timestamp without time zone` column (server)
 * @param {Date} [now] - injectable for tests
 */
export function isWithinCancellationWindow(createdAt, now = new Date()) {
	// A Date here came from the driver reading stored UTC digits as local time;
	// `now` is a real instant and must not be re-interpreted.
	const createdDay = businessDayEpoch(createdAt, { driverLocalDate: true });
	if (createdDay === null) return false;

	const today = businessDayEpoch(now);
	if (today === null) return false;

	// A future-dated row (clock skew) is treated as created today.
	return today <= createdDay;
}
