// A vendor's statement, built from vendor_ledger_entries. Every vendor-facing
// figure — the Vendor / Debtor Report, the Weekly Report's account position,
// the Outstanding Report — and the FuseAgents risk numbers come from these
// functions, which is what keeps them from disagreeing.
//
// Pure functions only: no database client, no SvelteKit imports, relative
// paths. The browser reports and the agents (plain Node) both import this file.

import { parseStoredUTC, toBusinessDateOnly } from '../utils/timezoneUtils.js';
import {
	VENDOR_LEDGER_ENTRY_TYPE,
	VENDOR_LEDGER_ENTRY_TYPE_LABELS,
	VENDOR_LEDGER_SOURCE_TABLE
} from '../utils/constants/vendorLedger.js';

// The statement's own names where they differ from the ledger's.
export const VENDOR_STATEMENT_ROW_LABELS = {
	...VENDOR_LEDGER_ENTRY_TYPE_LABELS,
	[VENDOR_LEDGER_ENTRY_TYPE.INVOICE]: 'Delivery Order',
	[VENDOR_LEDGER_ENTRY_TYPE.CREDIT_NOTE_RETURN]: 'Returns'
};

export const PAYMENT_REVERSAL_KIND = 'payment_reversal';

/** Credit period used when a vendor has none, matching the Outstanding Report. */
export const DEFAULT_CREDIT_PERIOD_DAYS = 14;

/**
 * Collapse one vendor's ledger entries into statement records.
 *
 * The ledger is append-only, so an edited credit note there is three entries:
 * the original, its reversal and the re-post. A statement wants each record's
 * final effect instead, so entries collapse to ONE RECORD PER SOURCE
 * (invoice, payment, credit note) carrying its net amount. A record netting to
 * zero — a deleted credit note, a cancelled delivery, a bounced cheque — drops
 * out.
 *
 * The exception is a payment undone with Reverse Payment: that writes its own
 * -R payments row, so its reversal stays a separate "Payment Reversal" record
 * beside the original instead of cancelling it out.
 *
 * Each record is dated by its BUSINESS date — the invoice date, payment date,
 * return date or collection date on the document, which the ledger keeps as
 * entry_date — not by when it was keyed in. For an edited record that is the
 * date of its standing (non-superseded) entry, i.e. the document's current
 * date. Records on the same day keep the order they were entered in.
 *
 * debtDelta is in the wholesaler's receivable view: positive means the vendor
 * owes more. The ledger runs the other way (negative = owes), so it is negated.
 *
 * Nothing internal can appear: credit-note helper payments, cash sales and
 * cash refunds never write ledger entries of their own.
 *
 * @param {Array<object>} entries vendor_ledger_entries rows for one vendor
 *   (_id, amount, entry_type, source_table, source_id, source_number,
 *   reverses_entry_id, superseded_at, entry_date, due_date, createdat).
 *   Pass entry_date / due_date as 'YYYY-MM-DD' strings.
 * @param {Map<string, string>} reversalNumberByPaymentId original payment id
 *   -> payment_number of the -R row Reverse Payment wrote for it
 */
export function collapseLedgerToRecords(entries, reversalNumberByPaymentId) {
	const byId = new Map(entries.map((e) => [e._id, e]));
	const records = new Map();

	const ordered = [...entries].sort(
		(a, b) =>
			parseStoredUTC(a.createdat) - parseStoredUTC(b.createdat) ||
			String(a._id).localeCompare(String(b._id))
	);

	for (const entry of ordered) {
		// A reversal belongs to the record of the entry it undoes.
		const target = (entry.reverses_entry_id && byId.get(entry.reverses_entry_id)) || entry;
		const isPaymentReversal =
			target !== entry &&
			target.source_table === VENDOR_LEDGER_SOURCE_TABLE.PAYMENTS &&
			reversalNumberByPaymentId.has(target.source_id);

		let key;
		let init;
		if (isPaymentReversal) {
			key = `reversal:${entry._id}`;
			init = {
				kind: PAYMENT_REVERSAL_KIND,
				type: 'Payment Reversal',
				refNo: reversalNumberByPaymentId.get(target.source_id),
				sourceTable: VENDOR_LEDGER_SOURCE_TABLE.PAYMENTS,
				sourceId: target.source_id
			};
		} else {
			// Opening balances and manual adjustments have no source row; each
			// stands as its own record.
			key = target.source_id ? `${target.source_table}:${target.source_id}` : `entry:${target._id}`;
			init = {
				kind: target.entry_type,
				type: VENDOR_STATEMENT_ROW_LABELS[target.entry_type] || target.entry_type,
				refNo: target.source_number || '-',
				sourceTable: target.source_table,
				sourceId: target.source_id
			};
		}

		let record = records.get(key);
		if (!record) {
			record = {
				...init,
				key,
				firstCreatedAt: entry.createdat,
				ledgerAmount: 0,
				businessDate: null,
				dueDate: null
			};
			records.set(key, record);
		}
		record.ledgerAmount += parseFloat(entry.amount) || 0;

		// The date: a payment reversal record is its one reversal entry, dated by
		// it. Any other record is dated by its standing entry (not superseded,
		// not itself a reversal; entries run oldest first, so the latest standing
		// one wins). A record with nothing standing nets to zero and drops out,
		// so it just keeps its first entry's date.
		const isStanding = !entry.reverses_entry_id && !entry.superseded_at;
		if (isPaymentReversal || isStanding || !record.businessDate) {
			record.businessDate = toBusinessDateOnly(entry.entry_date);
			record.dueDate = entry.due_date ? toBusinessDateOnly(entry.due_date) : null;
		}
	}

	return [...records.values()]
		.map((r) => ({ ...r, debtDelta: -+r.ledgerAmount.toFixed(2) }))
		.filter((r) => r.debtDelta !== 0)
		.sort(
			(a, b) =>
				String(a.businessDate).localeCompare(String(b.businessDate)) ||
				parseStoredUTC(a.firstCreatedAt) - parseStoredUTC(b.firstCreatedAt) ||
				a.key.localeCompare(b.key)
		);
}

/**
 * A statement split at [startDay, endDay] (inclusive 'YYYY-MM-DD'): everything
 * before is the opening balance, the period's records walk forward from it,
 * anything after is not shown.
 */
export function splitStatement(records, startDay, endDay) {
	let openingBalance = 0;
	const inPeriod = [];
	for (const r of records) {
		if (r.businessDate < startDay) openingBalance += r.debtDelta;
		else if (r.businessDate <= endDay) inPeriod.push(r);
	}
	openingBalance = +openingBalance.toFixed(2);
	const closingBalance = +inPeriod.reduce((sum, r) => sum + r.debtDelta, openingBalance).toFixed(2);
	return { openingBalance, inPeriod, closingBalance };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const dayEpoch = (day) => Date.parse(`${day}T00:00:00Z`);
const addDays = (day, n) => new Date(dayEpoch(day) + n * DAY_MS).toISOString().slice(0, 10);

/** Whole days from one 'YYYY-MM-DD' to another (positive when `to` is later). */
export function daysBetween(fromDay, toDay) {
	return Math.round((dayEpoch(toDay) - dayEpoch(fromDay)) / DAY_MS);
}

/**
 * What a vendor owed at the end of asOfDay, aged oldest-first.
 *
 * The balance is made up of the vendor's most recent charges, and everything
 * they paid or were credited is taken off the oldest first — the order
 * auto-allocated payments settle invoices in. Each charge is aged from its due
 * date: an invoice's own due date, else its invoice date plus the vendor's
 * credit period; any other charge (crate deposit, opening balance, payment
 * reversal) is due on its own date.
 *
 * A vendor in credit (they have paid ahead) shows that credit as a negative
 * notDue amount, so the buckets still add up to the balance.
 *
 * @param {Array<object>} records from collapseLedgerToRecords (any order of days is fine; must be sorted as returned)
 * @param {string} asOfDay 'YYYY-MM-DD'
 * @param {number|null|undefined} creditPeriodDays the vendor's credit period
 * @returns {{
 *   balance: number,
 *   buckets: { notDue: number, d1_30: number, d31_60: number, d61_90: number, d90plus: number },
 *   openCharges: Array<{ record: object, open: number, dueDay: string, daysOverdue: number }>
 * }} openCharges newest first, as consumed
 */
export function ageOutstanding(records, asOfDay, creditPeriodDays) {
	const upToDay = records.filter((r) => r.businessDate <= asOfDay);
	const balance = +upToDay.reduce((total, r) => total + r.debtDelta, 0).toFixed(2);
	const buckets = { notDue: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90plus: 0 };
	const openCharges = [];

	if (balance > 0) {
		// Newest charges first, until they account for the whole balance.
		let remaining = balance;
		const charges = upToDay.filter((r) => r.debtDelta > 0).reverse();
		for (const charge of charges) {
			if (remaining <= 0) break;
			const open = Math.min(charge.debtDelta, remaining);
			remaining = +(remaining - open).toFixed(2);

			const dueDay =
				charge.kind === VENDOR_LEDGER_ENTRY_TYPE.INVOICE
					? charge.dueDate ||
						addDays(charge.businessDate, creditPeriodDays ?? DEFAULT_CREDIT_PERIOD_DAYS)
					: charge.businessDate;
			const daysOverdue = daysBetween(dueDay, asOfDay);

			if (daysOverdue <= 0) buckets.notDue += open;
			else if (daysOverdue <= 30) buckets.d1_30 += open;
			else if (daysOverdue <= 60) buckets.d31_60 += open;
			else if (daysOverdue <= 90) buckets.d61_90 += open;
			else buckets.d90plus += open;

			openCharges.push({ record: charge, open, dueDay, daysOverdue });
		}
	} else if (balance < 0) {
		buckets.notDue = balance;
	}

	return { balance, buckets, openCharges };
}
