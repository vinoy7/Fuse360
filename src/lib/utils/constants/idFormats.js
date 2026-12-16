// Sequential human-readable id formats, one entry per entity.
//
// Every id here is a per-business running sequence. Shared by the server-side
// transaction-safe generator and the client-side previews so both stay in sync.
//
// - sources: one or more {table, column} the sequence draws from
// - pad:     minimum width of the numeric part
//
// Pattern formats (the target shape for every entity):
// - pattern: the id template. Tokens:
//              {YY}  two-digit calendar year in the business timezone; the
//                    sequence restarts at 1 each year
//              {LOC} the location code of the document's warehouse, or of its
//                    sales point when `location` is 'SALES_POINT'; it only
//                    labels the id, the sequence is shared across locations.
//                    Adding it to a pattern makes the generator require a
//                    warehouseId (or salesPointId) from every caller.
//              {SEQ} the padded running number
//            Only ids matching the pattern for the current year count, so
//            older formats never affect it.
// - location (optional): where {LOC} comes from, 'WAREHOUSE' (default) or
//            'SALES_POINT'.
//
// Legacy formats (rendered as prefix + padded number, e.g. INV-000012):
// - prefix:  string prepended to the padded number
// - maxSequence (optional): exclusive upper bound. Values at/above it are
//            ignored when scanning for the max — guards against stray/legacy
//            ids that would otherwise poison the sequence.

import { getTodayInBusinessTimezone } from '$lib/utils/timezoneUtils';

export const ID_FORMATS = {
	// Inventory movements, whatever the inventory type.
	inventory: {
		sources: [{ table: 'inventory', column: 'inventoryid' }],
		pattern: 'INT-{YY}-{SEQ}',
		pad: 5
	},
	purchaseOrder: {
		sources: [{ table: 'purchase_orders', column: 'purchase_order_number' }],
		pattern: 'PO-{YY}-{SEQ}',
		pad: 5
	},
	// Orders: delivery and cash sales. Labelled by the sales point, not the
	// warehouse it draws stock from.
	invoice: {
		sources: [{ table: 'orders', column: 'invoice_number' }],
		pattern: 'INV-{LOC}-{YY}-{SEQ}',
		location: 'SALES_POINT',
		pad: 5
	},
	creditNoteReturn: {
		sources: [{ table: 'credit_notes', column: 'credit_note_number' }],
		pattern: 'CNR-{LOC}-{YY}-{SEQ}',
		pad: 5
	},
	// The crate collection itself: the credit note shown in the list.
	creditNoteCrateCollection: {
		sources: [{ table: 'crate_collections', column: 'invoice_number' }],
		pattern: 'CNC-{LOC}-{YY}-{SEQ}',
		pad: 5
	},
	// The per-vendor rows inside a collection. Never shown on their own, they
	// continue the original INV- running number, which older orders and credit
	// notes share, so a number is never reused.
	crateCollectionVendorRow: {
		sources: [
			{ table: 'orders', column: 'invoice_number' },
			{ table: 'credit_notes', column: 'credit_note_number' }
		],
		pattern: 'INV-{SEQ}',
		pad: 6
	},
	// Rendered as "Crate Collection {n}"; a bare integer, restarting per business.
	crateCollection: {
		sources: [{ table: 'crate_collections', column: 'collection_number' }],
		prefix: '',
		pad: 0
	},
	// Proforma invoices are quotes, kept off the INV- sequence entirely.
	proforma: {
		sources: [{ table: 'proforma_invoices', column: 'proforma_number' }],
		pattern: 'PI-{YY}-{SEQ}',
		pad: 5
	},
	// Every payment row: received, refunds, credit note settlements. A reversal
	// takes no number of its own (see reversalNumber).
	payment: {
		sources: [{ table: 'payments', column: 'payment_number' }],
		pattern: 'RCP-{YY}-{SEQ}',
		pad: 5
	}
};

const REVERSAL_SUFFIX = '-R';

const TOKEN = /\{(YY|LOC|SEQ)\}/g;

const twoDigitYear = (date) => String(date.getFullYear() % 100).padStart(2, '0');

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whether ids of this format carry a location code, and so need a warehouse or sales point. */
export const usesLocation = (format) => Boolean(format.pattern?.includes('{LOC}'));

/** The custom_options type whose code fills {LOC}: 'WAREHOUSE' or 'SALES_POINT'. */
export const locationType = (format) => format.location ?? 'WAREHOUSE';

/** A reversal carries its original's number: RCP-26-00001 → RCP-26-00001-R. */
export const reversalNumber = (originalNumber) =>
	originalNumber ? `${originalNumber}${REVERSAL_SUFFIX}` : null;

/**
 * Render an id. In pattern formats `date` (default: today in the business
 * timezone) fills {YY} and `location` fills {LOC}.
 */
export function formatSequentialId(format, sequence, { date = getTodayInBusinessTimezone(), location } = {}) {
	const number = String(sequence).padStart(format.pad, '0');
	if (!format.pattern) return `${format.prefix}${number}`;

	if (usesLocation(format) && !location) {
		throw new Error(`A location code is required for ${format.pattern}`);
	}
	const values = { YY: twoDigitYear(date), LOC: location, SEQ: number };
	return format.pattern.replace(TOKEN, (_, token) => values[token]);
}

/** Split an id into the text before its running number and the number: PI-26-00001 → PI-26- and 00001. */
export function splitSequentialId(id) {
	const match = String(id ?? '').match(/^(.*?)(\d+)$/);
	return match ? { prefix: match[1], number: match[2] } : { prefix: '', number: '' };
}

// Legacy rows may store bare numbers ("0382"), so take the trailing digits,
// at most `pad` of them. A malformed value counts as absent.
function legacySequenceOf(value, pad) {
	const digits = String(value ?? '').match(/(\d+)\s*$/);
	if (!digits) return 0;
	const parsed = parseInt(pad ? digits[1].slice(-pad) : digits[1], 10);
	return Number.isFinite(parsed) ? parsed : 0;
}

/** Returns (value) => sequence number, or 0 when the value isn't part of the current sequence. */
function sequenceReader(format, date) {
	if (!format.pattern) {
		const cap = format.maxSequence ?? Infinity;
		return (value) => {
			const seq = legacySequenceOf(value, format.pad);
			return seq < cap ? seq : 0;
		};
	}

	// split() with a capturing group puts token names at the odd indices.
	const tokenPatterns = { YY: twoDigitYear(date), LOC: '[A-Z0-9]+', SEQ: '(\\d+)' };
	const source = format.pattern
		.split(TOKEN)
		.map((part, i) => (i % 2 ? tokenPatterns[part] : escapeRegExp(part)))
		.join('');
	const matcher = new RegExp(`^${source}$`);
	return (value) => {
		const match = String(value ?? '').match(matcher);
		return match ? parseInt(match[1], 10) : 0;
	};
}

/**
 * The sequence number following the highest one among `values` (the existing
 * ids from the format's sources).
 */
export function nextSequence(format, values, { date = getTodayInBusinessTimezone() } = {}) {
	const readSequence = sequenceReader(format, date);
	let max = 0;
	for (const value of values) max = Math.max(max, readSequence(value));
	return max + 1;
}

/** The id following the highest one among `values`. Options as formatSequentialId. */
export function nextSequentialId(format, values, options = {}) {
	return formatSequentialId(format, nextSequence(format, values, options), options);
}
