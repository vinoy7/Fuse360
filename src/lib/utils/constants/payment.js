// Payment methods are stored Title Case, matching what the record-payment
// endpoints already write. Readers that compare lowercase should normalise
// with normalisePaymentMethod() rather than lowercasing inline.

export const PAYMENT_METHOD = {
	CASH: 'Cash',
	CHEQUE: 'Cheque',
	BANK_TRANSFER: 'Bank Transfer',
	CREDIT_ADJUSTMENT: 'Credit Adjustment',
	// The two below are not ways money was taken — they are the settlement side
	// of a credit note, written by /api/creditnote/*, never chosen by a user. So
	// both are deliberately absent from PAYMENT_METHOD_OPTIONS and from
	// REVERSIBLE_PAYMENT_METHODS: such a row is undone by deleting or editing the
	// credit note that created it, not by the Reverse Payment button.
	CRATE_COLLECTION: 'Crate Collection',
	CREDIT_NOTE: 'Credit Note',
	// The counter-row written when a cash-refund credit note is retracted. Like
	// the two above it is never user-chosen, so it is absent from the options
	// and reversible lists too.
	REFUND_REVERSED: 'Refund Reversed',
	// The counter-row written when a paid cash sale is cancelled.
	REVERSAL: 'Reversal'
};

export const PAYMENT_METHOD_LABELS = {
	[PAYMENT_METHOD.CASH]: 'Cash',
	[PAYMENT_METHOD.CHEQUE]: 'Cheque',
	[PAYMENT_METHOD.BANK_TRANSFER]: 'Bank Transfer',
	[PAYMENT_METHOD.CREDIT_ADJUSTMENT]: 'Credit Adjustment',
	[PAYMENT_METHOD.CRATE_COLLECTION]: 'Crate Collection',
	[PAYMENT_METHOD.CREDIT_NOTE]: 'Credit Note',
	[PAYMENT_METHOD.REFUND_REVERSED]: 'Refund Reversed',
	[PAYMENT_METHOD.REVERSAL]: 'Reversal'
};

// Methods a user can pick when recording a payment. Crate collection is
// excluded: those rows are created by the credit-note flow, not this form.
export const PAYMENT_METHOD_OPTIONS = [
	PAYMENT_METHOD.CASH,
	PAYMENT_METHOD.CHEQUE,
	PAYMENT_METHOD.BANK_TRANSFER,
	PAYMENT_METHOD.CREDIT_ADJUSTMENT
].map((value) => ({
	value,
	label: PAYMENT_METHOD_LABELS[value]
}));

export const DEFAULT_PAYMENT_METHOD = PAYMENT_METHOD.CASH;

// Methods that carry a reference number the user types in.
export const PAYMENT_METHODS_WITH_REFERENCE = [PAYMENT_METHOD.CHEQUE, PAYMENT_METHOD.BANK_TRANSFER];

// Cheques are the only method that also collects a cheque date.
export const PAYMENT_METHODS_WITH_DATE = [PAYMENT_METHOD.CHEQUE];

// Only cash payments open the denomination breakdown.
export const PAYMENT_METHODS_WITH_DENOMINATIONS = [PAYMENT_METHOD.CASH];

// Credit adjustments are the only method that collects free-text remarks.
export const PAYMENT_METHODS_WITH_REMARKS = [PAYMENT_METHOD.CREDIT_ADJUSTMENT];

// Methods a recorded payment can be reversed from.
export const REVERSIBLE_PAYMENT_METHODS = [
	PAYMENT_METHOD.CASH,
	PAYMENT_METHOD.BANK_TRANSFER,
	PAYMENT_METHOD.CREDIT_ADJUSTMENT
];

const METHOD_BY_LOWERCASE = Object.fromEntries(
	Object.values(PAYMENT_METHOD).map((value) => [value.toLowerCase(), value])
);

// Historic rows hold mixed casing ('cash', 'Cash', 'BANK TRANSFER'), so match
// on the canonical value instead of comparing raw strings.
export function normalisePaymentMethod(value) {
	if (!value) return null;
	return METHOD_BY_LOWERCASE[String(value).trim().toLowerCase()] ?? null;
}

export function isPaymentMethod(value, method) {
	return normalisePaymentMethod(value) === method;
}

// Payment status as shown on payment rows and receipts.
export const PAYMENT_STATUS = {
	PAID: 'Paid',
	PARTIALLY_PAID: 'Partially Paid',
	UNPAID: 'Unpaid',
	RECEIVED: 'Received',
	RETURNED: 'Returned',
	REVERSED: 'Reversed',
	// Money handed back for a 'Cash' refund-type credit note. Shown as 'Refund'
	// wherever a status is listed; the payment drawer is the one place that
	// names it "Paid" instead.
	REFUND: 'Refund',
	NOT_APPLICABLE: 'Not Applicable'
};

export const PAYMENT_STATUS_LABELS = {
	[PAYMENT_STATUS.PAID]: 'Paid',
	[PAYMENT_STATUS.PARTIALLY_PAID]: 'Partially Paid',
	[PAYMENT_STATUS.UNPAID]: 'Unpaid',
	[PAYMENT_STATUS.RECEIVED]: 'Received',
	[PAYMENT_STATUS.RETURNED]: 'Returned',
	[PAYMENT_STATUS.REVERSED]: 'Reversed',
	[PAYMENT_STATUS.REFUND]: 'Refund',
	[PAYMENT_STATUS.NOT_APPLICABLE]: 'Not Applicable'
};

export const PAYMENT_STATUS_COLORS = {
	[PAYMENT_STATUS.PAID]: '#0E8F53',
	[PAYMENT_STATUS.PARTIALLY_PAID]: '#E07509',
	[PAYMENT_STATUS.UNPAID]: '#8C8D8F',
	[PAYMENT_STATUS.RECEIVED]: '#0E8F53',
	[PAYMENT_STATUS.RETURNED]: '#8C8D8F',
	[PAYMENT_STATUS.REVERSED]: '#8C8D8F',
	[PAYMENT_STATUS.REFUND]: '#3341C9',
	[PAYMENT_STATUS.NOT_APPLICABLE]: '#8C8D8F'
};

// Payment type mirrors the order type the payment was recorded against.
//
// CRATE_COLLECTION is money moving the other way — a crate collection whose
// returns outweighed its deposit, so we owe the vendor and it settles their
// invoices. It is a payments row so it gets the same allocation, surplus and
// reversal machinery as any other payment, but it is never one of the user-
// facing tabs: the Payments screen, the PDF reports and the dashboard all
// filter to DELIVERY / CASH_SALES explicitly, so this type is excluded from
// them without any of those call sites changing.
export const PAYMENT_TYPE = {
	DELIVERY: 'Delivery',
	CASH_SALES: 'Cash Sales',
	CRATE_COLLECTION: 'Crate Collection',
	CREDIT_NOTE: 'Credit Note'
};

export const PAYMENT_TYPE_LABELS = {
	[PAYMENT_TYPE.DELIVERY]: 'Delivery',
	[PAYMENT_TYPE.CASH_SALES]: 'Cash Sales',
	[PAYMENT_TYPE.CRATE_COLLECTION]: 'Crate Collection',
	[PAYMENT_TYPE.CREDIT_NOTE]: 'Credit Note'
};

// Payment types created by the credit-note flows rather than by a user
// recording money. They settle invoices exactly like a payment, but they are
// viewed through their credit note and never appear in the Payments screen.
export const PAYMENT_TYPES_FROM_CREDIT_NOTE = [
	PAYMENT_TYPE.CRATE_COLLECTION,
	PAYMENT_TYPE.CREDIT_NOTE
];

// The tabs a user can browse. Crate collections are deliberately absent — they
// are viewed through their credit note, not the payments list.
export const PAYMENT_TYPES_USER_FACING = [PAYMENT_TYPE.DELIVERY, PAYMENT_TYPE.CASH_SALES];

// Rows in the per-order payment ledger. Reversals are appended, never deleted.
export const PAYMENT_LEDGER_ENTRY_TYPE = {
	ALLOCATION: 'allocation',
	REVERSAL: 'reversal',
	ADVANCE_CREDIT: 'advance_credit'
};

// Allocation sources written by the credit-note flows (see creditNoteMoney.js).
const CREDIT_NOTE_ALLOCATION_SOURCES = ['crate_collection', 'credit_note_return'];

const PAYMENT_RECEIVED_LABELS = {
	[PAYMENT_METHOD.CASH]: 'Cash Payment',
	[PAYMENT_METHOD.CHEQUE]: 'Cheque Payment',
	[PAYMENT_METHOD.BANK_TRANSFER]: 'Bank Transfer',
	[PAYMENT_METHOD.CREDIT_ADJUSTMENT]: 'Credit Adjustment'
};

// Label for one row of an order's payment ledger (Payment Details panel).
//
// A reversal row's payment is the original payment for a cheque return, but the
// 'Reversal' counter-row for a Reverse or a cancelled cash sale — so only a
// genuine return still carries the Cheque method. Advance-credit allocations
// carry the payment whose surplus funded them, so they are labelled by its method.
export function paymentLedgerEntryLabel({ entryType, source, paymentMethod }) {
	const method = normalisePaymentMethod(paymentMethod);
	const fromCreditNote =
		CREDIT_NOTE_ALLOCATION_SOURCES.includes(source) ||
		[PAYMENT_METHOD.CREDIT_NOTE, PAYMENT_METHOD.CRATE_COLLECTION].includes(method);

	if (entryType === PAYMENT_LEDGER_ENTRY_TYPE.REVERSAL) {
		if (fromCreditNote) return 'Credit Note Reversed';
		if (method === PAYMENT_METHOD.CHEQUE) return 'Cheque Returned';
		return 'Payment Reversal';
	}

	if (fromCreditNote) return 'Credit Note Adjusted';
	return PAYMENT_RECEIVED_LABELS[method] ?? 'Amount Received';
}

// Whether a payment's invoice settlement was a user's deliberate pick
// (`pay_by_invoice` on) or the system's own oldest-first sweep. Set once at
// record time — not derivable after the fact, since "all invoices outstanding
// at that moment" isn't a stable thing to recompute later.
export const PAYMENT_ALLOCATION_MODE = {
	AUTO: 'auto',
	MANUAL: 'manual'
};

export const PAYMENT_METHOD_FILTER_OPTIONS = PAYMENT_METHOD_OPTIONS;
