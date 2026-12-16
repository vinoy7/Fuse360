/**
 * Simple Timezone Utility
 * Gets user's current timezone offset and name
 */

export function getCurrentTimestampWithTimezone() {
	const now = new Date();
	
	// Get offset in minutes
	const offsetMs = now.getTimezoneOffset();
	const offsetMinutes = -offsetMs; // Negative because JS is backwards
	
	// Get timezone name
	const timezoneName = Intl.DateTimeFormat().resolvedOptions().timeZone;
	
	return {
		utcIso: now.toISOString(),      // "2026-02-26T10:30:45.123Z"
		timezoneOffset: offsetMinutes,   // e.g., 330 for India, -300 for US East
		timezone: timezoneName            // e.g., "Asia/Kolkata"
	};
}

/**
 * Parse a stored timestamp as UTC.
 *
 * Timestamps are written as toISOString() but Postgres returns them
 * space-separated with no zone suffix ("2026-07-22 07:46:52.048"), which JS
 * parses as *local* time. Date-only values ("2026-07-22") are already parsed as
 * UTC by spec. Anything carrying an explicit zone is left untouched.
 *
 * @param {string|Date} value
 * @returns {Date} Date parsed as UTC
 */
export function parseStoredUTC(value) {
	if (value instanceof Date) return value;
	if (typeof value !== 'string') return new Date(value);

	const trimmed = value.trim();
	const hasTime = /\d{2}:\d{2}/.test(trimmed);
	const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);

	if (hasTime && !hasZone) {
		return new Date(`${trimmed.replace(' ', 'T')}Z`);
	}

	return new Date(trimmed);
}

/**
 * Convert UTC timestamp to local timezone
 * @param {string} utcTime - UTC ISO timestamp or date string
 * @param {number} timezoneOffset - Offset in minutes (e.g., 330 for India)
 * @returns {Date} Date object adjusted to timezone
 */
export function convertUTCToTimezone(utcTime, timezoneOffset) {
	if (!utcTime || timezoneOffset === null || timezoneOffset === undefined) {
		return parseStoredUTC(utcTime);
	}

	const utcDate = parseStoredUTC(utcTime);
	const offsetMs = timezoneOffset * 60 * 1000;
	const localDate = new Date(utcDate.getTime() + offsetMs);

	return localDate;
}

/**
 * The timezone all business data is displayed in.
 *
 * Every business is currently in Seychelles (UTC+4, no DST), so timestamps render
 * in this zone regardless of where the viewer or the server happens to be. Stored
 * values are always true UTC, so switching to a per-business timezone later means
 * passing that zone in here — historical rows convert correctly with no backfill.
 */
export const BUSINESS_TIMEZONE = 'Indian/Mahe';

/**
 * "Today" as a calendar day in the business timezone, not the viewer's own.
 *
 * Returns a Date holding that y/m/d at local midnight (in whatever zone this
 * code happens to run in) so every local-getter-based consumer — `.getMonth()`,
 * `.getFullYear()`, calendar month/day math, `toLocaleDateString()` with no
 * explicit `timeZone` — reads back the same y/m/d we resolved here, regardless
 * of the viewer's own timezone. Order creation dates (Invoice Date defaults and
 * selectable-range checks) should track the Seychelles calendar day a business
 * actually operates in, not whichever day it happens to be for the person
 * currently looking at the screen.
 */
export function getTodayInBusinessTimezone() {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: BUSINESS_TIMEZONE,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(new Date());
	const byType = Object.fromEntries(parts.map((p) => [p.type, p.value]));
	return new Date(Number(byType.year), Number(byType.month) - 1, Number(byType.day));
}

/**
 * The calendar day a stored timestamp falls on in the business timezone, as a
 * UTC-midnight epoch.
 *
 * Reduced to a whole day before comparing because day-based windows (payment
 * reversal, same-day order cancellation) are expressed in calendar days, not
 * elapsed time: a record made at 11pm must not expire hours earlier in the day
 * than one made at 1am. Reading the parts in BUSINESS_TIMEZONE also keeps the
 * boundary on the business's own calendar rather than the viewer's or the
 * server's.
 */
export function businessDayEpoch(value, { driverLocalDate = false } = {}) {
	let date;
	if (value instanceof Date) {
		if (driverLocalDate) {
			// postgres.js returns `timestamp without time zone` as a Date built from
			// the stored digits read as LOCAL time. The digits are UTC, so on a
			// non-UTC server that Date is the wrong instant — and near midnight, the
			// wrong calendar day. Re-read the local parts as UTC to recover what was
			// actually stored. A no-op where TZ=UTC (Cloudflare), which is why this
			// only ever misbehaved on a developer machine.
			date = new Date(
				Date.UTC(
					value.getFullYear(),
					value.getMonth(),
					value.getDate(),
					value.getHours(),
					value.getMinutes(),
					value.getSeconds(),
					value.getMilliseconds()
				)
			);
		} else {
			date = value;
		}
	} else {
		date = parseStoredUTC(value);
	}
	if (!date || isNaN(date.getTime())) return null;

	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: BUSINESS_TIMEZONE,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(date);
	const byType = Object.fromEntries(parts.map((p) => [p.type, p.value]));

	return Date.UTC(Number(byType.year), Number(byType.month) - 1, Number(byType.day));
}

/**
 * A calendar day — invoice date, due date, cheque date, delivery date — is a day,
 * not an instant. Sending a Date instead converts it to UTC first, which lands on
 * the previous day for anyone east of UTC: Sep 21 picked in IST leaves as
 * "2026-09-20T18:30:00.000Z". Use these two whenever such a date crosses the wire.
 */

/** A calendar day as 'YYYY-MM-DD'. Use on every date leaving for the server. */
export function toBusinessDateOnly(value) {
	if (value === null || value === undefined || value === '') return null;

	if (typeof value === 'string') {
		const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
		if (match) return match[1];
	}

	const date = value instanceof Date ? value : new Date(value);
	if (Number.isNaN(date.getTime())) return null;

	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${date.getFullYear()}-${month}-${day}`;
}

/** A stored calendar day as a local-midnight Date. Use on every date reaching a picker. */
export function parseBusinessDateOnly(value) {
	if (value === null || value === undefined || value === '') return null;
	if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;

	if (typeof value === 'string') {
		const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
		if (match) {
			return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
		}
	}

	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Resolve a stored value into a date plus the Intl options that render it in the
 * business timezone.
 *
 * Note the second parameter is accepted and ignored: the stored `timezone_offset`
 * records where the *server* ran (0 on Cloudflare, 330 on a local dev machine),
 * not where the user was, so it is not a usable rendering input.
 *
 * @param {string|Date} utcTime
 * @param {string} timeZone - IANA zone name
 */
function resolveZone(utcTime, timeZone = BUSINESS_TIMEZONE) {
	if (!utcTime) return null;
	const date = parseStoredUTC(utcTime);
	if (isNaN(date.getTime())) return null;

	// A date-only value ("2026-07-22") is a calendar date, not an instant.
	// Converting it between zones can roll it to the wrong day, so render verbatim.
	if (typeof utcTime === 'string' && !/\d{2}:\d{2}/.test(utcTime)) {
		return { date, options: { timeZone: 'UTC' } };
	}

	return { date, options: { timeZone } };
}

/**
 * Format the time portion of a stored timestamp in the business timezone.
 * @param {string} utcTime - UTC timestamp
 * @param {*} _legacyOffset - Ignored; kept so existing call sites keep working
 * @param {string} format - 'time' or 'datetime'
 * @returns {string} Formatted time string
 */
export function formatTimeInTimezone(utcTime, _legacyOffset, format = 'time') {
	const zone = resolveZone(utcTime);
	if (!zone) return '';

	const { date, options } = zone;

	const timePart = date.toLocaleTimeString('en-US', {
		...options,
		hour: '2-digit',
		minute: '2-digit',
		hour12: true
	});

	if (format === 'time') return timePart;

	const datePart = date.toLocaleDateString('en-US', {
		...options,
		year: 'numeric',
		month: 'long',
		day: '2-digit'
	});

	return `${datePart} at ${timePart}`;
}

/**
 * Format the date portion of a stored timestamp in the business timezone.
 * @param {string} utcTime - UTC timestamp, or a date-only calendar value
 * @param {*} _legacyOffset - Ignored; kept so existing call sites keep working
 * @param {object} formatOptions - Intl.DateTimeFormat date options
 * @returns {string} Formatted date string
 */
export function formatDateInTimezone(utcTime, _legacyOffset, formatOptions = {
	year: 'numeric',
	month: 'short',
	day: '2-digit'
}) {
	const zone = resolveZone(utcTime);
	if (!zone) return '';

	return zone.date.toLocaleDateString('en-US', { ...zone.options, ...formatOptions });
}