// Credit notes either take stock back ('Return Items') or collect empties
// ('Crate Collection'). Only returns carry a reason.

export const CREDIT_NOTE_TYPE = {
	RETURN_ITEMS: 'Return Items',
	CRATE_COLLECTION: 'Crate Collection'
};

export const CREDIT_NOTE_TYPE_LABELS = {
	[CREDIT_NOTE_TYPE.RETURN_ITEMS]: 'Return Items',
	[CREDIT_NOTE_TYPE.CRATE_COLLECTION]: 'Crate Collection'
};

export const CREDIT_NOTE_TYPE_OPTIONS = Object.values(CREDIT_NOTE_TYPE).map((value) => ({
	value,
	label: CREDIT_NOTE_TYPE_LABELS[value]
}));

// Older rows store the return type as a bare 'Return'.
export const CREDIT_NOTE_TYPE_RETURN_LEGACY = 'Return';

export const CREDIT_NOTE_RETURN_REASON = {
	DAMAGED_ITEM: 'Damaged Item',
	ADDITIONAL_ITEM: 'Additional Item'
};

export const CREDIT_NOTE_RETURN_REASON_LABELS = {
	[CREDIT_NOTE_RETURN_REASON.DAMAGED_ITEM]: 'Damaged Item',
	[CREDIT_NOTE_RETURN_REASON.ADDITIONAL_ITEM]: 'Additional Item'
};

export const CREDIT_NOTE_RETURN_REASON_OPTIONS = Object.values(CREDIT_NOTE_RETURN_REASON).map(
	(value) => ({ value, label: CREDIT_NOTE_RETURN_REASON_LABELS[value] })
);

// How a return credit note settles with the vendor. ADJUST_TOTAL_DUE is the
// existing behaviour: the note's value settles against the vendor's open
// invoices. CASH means the value is handed back as money instead.
//
// Unlike the older enums in this file, the stored value is a machine token
// rather than the display string — rename a label here without a data
// migration.
export const CREDIT_NOTE_REFUND_TYPE = {
	CASH: 'CASH',
	ADJUST_TOTAL_DUE: 'ADJUST_TOTAL_DUE'
};

export const CREDIT_NOTE_REFUND_TYPE_LABELS = {
	[CREDIT_NOTE_REFUND_TYPE.CASH]: 'Cash',
	[CREDIT_NOTE_REFUND_TYPE.ADJUST_TOTAL_DUE]: 'Adjust Total Due'
};

export const CREDIT_NOTE_REFUND_TYPE_OPTIONS = Object.values(CREDIT_NOTE_REFUND_TYPE).map(
	(value) => ({ value, label: CREDIT_NOTE_REFUND_TYPE_LABELS[value] })
);

export const CREDIT_NOTE_REFUND_TYPES_VALID = Object.values(CREDIT_NOTE_REFUND_TYPE);

// Rows written before the refund type existed settled against open invoices,
// so read a missing value as ADJUST_TOTAL_DUE.
export const CREDIT_NOTE_REFUND_TYPE_DEFAULT = CREDIT_NOTE_REFUND_TYPE.ADJUST_TOTAL_DUE;

// A credit note that has moved money is never deleted or rewritten — it is
// cancelled (retracted) or superseded (replaced by an edited version), and the
// money movement is undone by a reversing payment. That is what keeps the audit
// trail intact and what stops an allocation row from ever pointing at a record
// that no longer exists.
export const CREDIT_NOTE_STATUS = {
	PENDING: 'pending',
	COMPLETED: 'completed',
	CANCELLED: 'cancelled',
	SUPERSEDED: 'superseded'
};

export const CREDIT_NOTE_STATUS_LABELS = {
	[CREDIT_NOTE_STATUS.PENDING]: 'Pending',
	[CREDIT_NOTE_STATUS.COMPLETED]: 'Completed',
	[CREDIT_NOTE_STATUS.CANCELLED]: 'Cancelled',
	[CREDIT_NOTE_STATUS.SUPERSEDED]: 'Superseded'
};

// Statuses that mean the note no longer represents live money: its settlements
// have been reversed. Readers listing active credit notes should exclude these.
export const CREDIT_NOTE_STATUSES_VOID = [
	CREDIT_NOTE_STATUS.CANCELLED,
	CREDIT_NOTE_STATUS.SUPERSEDED
];

export const CREDIT_NOTE_STATUS_OPTIONS = Object.values(CREDIT_NOTE_STATUS).map((value) => ({
	value,
	label: CREDIT_NOTE_STATUS_LABELS[value]
}));

export const CREDIT_NOTE_STATUSES_VALID = Object.values(CREDIT_NOTE_STATUS);

// Settlement wording used on the invoice view's Status card. A note that has
// been acted on — whether its value settled invoices or was refunded in cash —
// reads 'Completed'; one still awaiting that reads 'Pending'.
export const CREDIT_NOTE_PAYMENT_STATUS = {
	COMPLETED: 'Completed',
	PENDING: 'Pending',
	CANCELLED: 'Cancelled'
};

// Completed reads green and Cancelled red; Pending keeps the standard card ink.
export const CREDIT_NOTE_PAYMENT_STATUS_COLORS = {
	[CREDIT_NOTE_PAYMENT_STATUS.COMPLETED]: '#0E8F53',
	[CREDIT_NOTE_PAYMENT_STATUS.PENDING]: '#262626',
	[CREDIT_NOTE_PAYMENT_STATUS.CANCELLED]: '#E72D2D'
};
