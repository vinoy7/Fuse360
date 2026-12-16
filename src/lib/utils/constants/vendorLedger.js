// The vendor ledger: an append-only log of every movement of a vendor's
// balance. `internal_vendors.amountpending` is a cache derived from it — the
// ledger is the source of truth, and nothing writes that column directly.
//
// Sign convention: this ledger matches `internal_vendors.amountpending`, which
// this codebase runs as a CREDIT balance — NEGATIVE means the vendor owes us,
// positive means they are in credit (they have overpaid).
//
// So an invoice is negative (it pushes the vendor further into debt) and a
// payment is positive (it brings them back toward zero), which is the direction
// /api/payment/record and /api/delivery/complete have always moved the column.
// It reads backwards to standard accounting, where a receivable is positive —
// the trade was deliberate, so the ledger and the cache never disagree and the
// sync is a straight copy with no negation to forget.
//
// A vendor's balance is therefore sum(amount), with no CASE and no direction
// column that could disagree with the sign.
//
// Entries are never updated or deleted. A mistake is undone by appending a
// REVERSAL entry pointing at the original, exactly as payment_allocations does.
//
// This file is the single place the ledger's vocabulary and rules are defined.
// The table itself carries only structural constraints (NOT NULL, defaults,
// foreign keys, unique indexes), so adding an entry type here needs no
// migration.

/**
 * Why a balance moved. Add new kinds here — the database does not constrain
 * this set.
 */
export const VENDOR_LEDGER_ENTRY_TYPE = {
	/** Vendor created with a starting balance. */
	OPENING_BALANCE: 'opening_balance',
	/** An order was invoiced: the vendor owes us. */
	INVOICE: 'invoice',
	/** Money received from the vendor. */
	PAYMENT: 'payment',
	/** A Return Items credit note. */
	CREDIT_NOTE_RETURN: 'credit_note_return',
	/** Net value of a crate collection; either direction. */
	CRATE_COLLECTION: 'crate_collection',
	/** Undoes an earlier entry. Carries reverses_entry_id. */
	REVERSAL: 'reversal',
	/** Human correction. Requires a note. */
	MANUAL_ADJUSTMENT: 'manual_adjustment',
	/** Debt written off as uncollectable. */
	WRITE_OFF: 'write_off'
};

export const VENDOR_LEDGER_ENTRY_TYPE_LABELS = {
	[VENDOR_LEDGER_ENTRY_TYPE.OPENING_BALANCE]: 'Opening Balance',
	[VENDOR_LEDGER_ENTRY_TYPE.INVOICE]: 'Invoice',
	[VENDOR_LEDGER_ENTRY_TYPE.PAYMENT]: 'Payment',
	[VENDOR_LEDGER_ENTRY_TYPE.CREDIT_NOTE_RETURN]: 'Credit Note',
	[VENDOR_LEDGER_ENTRY_TYPE.CRATE_COLLECTION]: 'Crate Collection',
	[VENDOR_LEDGER_ENTRY_TYPE.REVERSAL]: 'Reversal',
	[VENDOR_LEDGER_ENTRY_TYPE.MANUAL_ADJUSTMENT]: 'Manual Adjustment',
	[VENDOR_LEDGER_ENTRY_TYPE.WRITE_OFF]: 'Write Off'
};

export const VENDOR_LEDGER_ENTRY_TYPES_VALID = Object.values(VENDOR_LEDGER_ENTRY_TYPE);

/**
 * The table a ledger entry points back at, via source_id.
 */
export const VENDOR_LEDGER_SOURCE_TABLE = {
	ORDERS: 'orders',
	PAYMENTS: 'payments',
	CREDIT_NOTES: 'credit_notes',
	INTERNAL_VENDORS: 'internal_vendors'
};

/**
 * Entry types that must carry a note explaining themselves. A hand-edited
 * balance with no reason is the hole this ledger exists to close.
 */
export const VENDOR_LEDGER_TYPES_REQUIRING_NOTE = [
	VENDOR_LEDGER_ENTRY_TYPE.MANUAL_ADJUSTMENT,
	VENDOR_LEDGER_ENTRY_TYPE.WRITE_OFF
];

export const VENDOR_LEDGER_MIN_NOTE_LENGTH = 3;

/**
 * Entry types created without a source row. Everything else should point at
 * the record that caused it.
 */
export const VENDOR_LEDGER_TYPES_WITHOUT_SOURCE = [
	VENDOR_LEDGER_ENTRY_TYPE.OPENING_BALANCE,
	VENDOR_LEDGER_ENTRY_TYPE.MANUAL_ADJUSTMENT
];

/**
 * The direction each entry type must move the balance, in the credit-balance
 * convention described at the top of this file: -1 pushes the vendor further
 * into debt, +1 brings them back toward credit. null means either direction is
 * legitimate.
 *
 * Used by validateVendorLedgerEntry to catch a sign that contradicts its own
 * entry type — the bug class where a payment is posted with the wrong sign and
 * silently deepens the vendor's debt instead of clearing it.
 */
export const VENDOR_LEDGER_EXPECTED_SIGN = {
	// An invoice puts the vendor further into debt.
	[VENDOR_LEDGER_ENTRY_TYPE.INVOICE]: -1,
	// Money received brings them back toward zero.
	[VENDOR_LEDGER_ENTRY_TYPE.PAYMENT]: +1,
	// A return credit reduces what they owe, same direction as a payment.
	[VENDOR_LEDGER_ENTRY_TYPE.CREDIT_NOTE_RETURN]: +1,
	// Writing debt off clears it from their balance.
	[VENDOR_LEDGER_ENTRY_TYPE.WRITE_OFF]: +1,
	// A vendor can open either in debt or in credit.
	[VENDOR_LEDGER_ENTRY_TYPE.OPENING_BALANCE]: null,
	// Deposit-heavy collections bill the vendor; return-heavy ones credit them.
	[VENDOR_LEDGER_ENTRY_TYPE.CRATE_COLLECTION]: null,
	[VENDOR_LEDGER_ENTRY_TYPE.MANUAL_ADJUSTMENT]: null,
	// A reversal mirrors whatever it undoes.
	[VENDOR_LEDGER_ENTRY_TYPE.REVERSAL]: null
};

/**
 * Mirrored by the partial unique index uq_vle_source_event, whose predicate
 * (`entry_type <> 'reversal'`) cannot read this file. Changing the REVERSAL
 * value above means changing that index too.
 */
export const VENDOR_LEDGER_SOURCE_EVENT_EXCLUDED_TYPE = VENDOR_LEDGER_ENTRY_TYPE.REVERSAL;

/**
 * Convert a stored balance (credit convention above: negative = vendor owes us)
 * into the amount due users see, where positive = vendor owes us and negative =
 * vendor is in advance. Use it wherever a stored balance (amountpending,
 * opening_balance, closing_balance) is printed as a number. Blank input stays
 * blank so callers can still show '-', and a zero balance never becomes -0.
 */
export function toAmountDue(balance) {
	if (balance == null || balance === '') return balance;
	const num = Number(balance);
	return num === 0 ? 0 : -num;
}

/**
 * Validate an entry before it is written. Returns an array of problems; empty
 * means the entry is well-formed.
 *
 * These are the rules the database deliberately does not enforce, so that the
 * vocabulary can grow without a migration. Call this from the write helper so
 * every path is checked in one place.
 */
export function validateVendorLedgerEntry(entry) {
	const problems = [];
	const {
		entryType,
		amount,
		note,
		sourceTable,
		sourceId,
		reversesEntryId,
		vendorId,
		businessId,
		entryDate
	} = entry || {};

	if (!businessId) problems.push('businessId is required');
	if (!vendorId) problems.push('vendorId is required');
	if (!entryDate) problems.push('entryDate is required');

	if (!VENDOR_LEDGER_ENTRY_TYPES_VALID.includes(entryType)) {
		problems.push(`Unknown entry type "${entryType}"`);
		return problems;
	}

	const numericAmount = Number(amount);
	if (!Number.isFinite(numericAmount) || numericAmount === 0) {
		problems.push('amount must be a non-zero number');
	} else {
		const expected = VENDOR_LEDGER_EXPECTED_SIGN[entryType];
		if (expected && Math.sign(numericAmount) !== expected) {
			// Spelled out rather than just "must be positive": under the credit-balance
			// convention the sign alone is easy to reason about backwards.
			const direction =
				expected > 0
					? 'positive (it reduces what the vendor owes)'
					: 'negative (it increases what the vendor owes)';
			problems.push(`${entryType} must be ${direction}, got ${numericAmount}`);
		}
	}

	const isReversal = entryType === VENDOR_LEDGER_ENTRY_TYPE.REVERSAL;
	if (isReversal && !reversesEntryId) {
		problems.push('a reversal must name the entry it reverses');
	}
	if (!isReversal && reversesEntryId) {
		problems.push('only a reversal may set reversesEntryId');
	}

	if (VENDOR_LEDGER_TYPES_REQUIRING_NOTE.includes(entryType)) {
		if (!note || String(note).trim().length < VENDOR_LEDGER_MIN_NOTE_LENGTH) {
			problems.push(
				`${entryType} requires a note of at least ${VENDOR_LEDGER_MIN_NOTE_LENGTH} characters`
			);
		}
	}

	// A source pointer is all-or-nothing: half of one joins to nothing.
	if ((sourceTable && !sourceId) || (!sourceTable && sourceId)) {
		problems.push('sourceTable and sourceId must be set together');
	}
	if (!sourceId && !isReversal && !VENDOR_LEDGER_TYPES_WITHOUT_SOURCE.includes(entryType)) {
		problems.push(`${entryType} should point at the record that caused it`);
	}

	return problems;
}
