// Order lifecycle: an order is created as delivery_pending, moves to
// delivery_scheduled once a delivery is booked, then through the payment
// states as money comes in.

export const ORDER_STATUS = {
	DELIVERY_PENDING: 'delivery_pending',
	DELIVERY_SCHEDULED: 'delivery_scheduled',
	PENDING_PAYMENT: 'pending_payment',
	PARTIALLY_PAID: 'partially_paid',
	PAID: 'paid',
	// A cancelled cash sale. Like a retracted credit note the row is kept — its
	// stock is returned and its money reversed, but the document stays for
	// audit rather than being deleted.
	CANCELLED: 'cancelled'
};

export const ORDER_STATUS_LABELS = {
	[ORDER_STATUS.DELIVERY_PENDING]: 'Delivery Pending',
	[ORDER_STATUS.DELIVERY_SCHEDULED]: 'Delivery Scheduled',
	[ORDER_STATUS.PENDING_PAYMENT]: 'Pending Payment',
	[ORDER_STATUS.PARTIALLY_PAID]: 'Partially Paid',
	[ORDER_STATUS.PAID]: 'Paid',
	[ORDER_STATUS.CANCELLED]: 'Cancelled'
};

export const ORDER_STATUS_STYLES = {
	[ORDER_STATUS.DELIVERY_PENDING]: {
		bg: 'bg-[var(--Grey-50,#F4F4F5)]',
		text: 'text-[var(--Font-Secondary,#8C8D8F)]'
	},
	[ORDER_STATUS.DELIVERY_SCHEDULED]: {
		bg: 'bg-[var(--Alerts-Neutral-Neutral-BG-2,#E5E7FF)]',
		text: 'text-[var(--Alerts-Neutral-Neutral,#3341C9)]'
	},
	[ORDER_STATUS.PENDING_PAYMENT]: {
		bg: 'bg-[var(--Alerts-Warning-Warning-BG-2,#FFF0DB)]',
		text: 'text-[var(--Alerts-Warning-Warning,#E07509)]'
	},
	[ORDER_STATUS.PARTIALLY_PAID]: {
		bg: 'bg-[var(--Alerts-Warning-Warning-BG-2,#FFF0DB)]',
		text: 'text-[var(--Alerts-Warning-Warning,#E07509)]'
	},
	[ORDER_STATUS.PAID]: {
		bg: 'bg-[var(--Alerts-Success-Success-BG-2,#DCFADD)]',
		text: 'text-[var(--Alerts-Success-Success,#0E8F53)]'
	}
};

export const ORDER_STATUS_FALLBACK_STYLE = { bg: 'bg-gray-100', text: 'text-gray-700' };

export const ORDER_STATUS_OPTIONS = Object.values(ORDER_STATUS).map((value) => ({
	value,
	label: ORDER_STATUS_LABELS[value],
	badge: ORDER_STATUS_STYLES[value]
}));

// Orders that still owe money — the set the payment flows fetch against.
export const ORDER_STATUS_OUTSTANDING = [ORDER_STATUS.PENDING_PAYMENT, ORDER_STATUS.PARTIALLY_PAID];

// Orders that have been delivered and invoiced, whether or not fully settled.
export const ORDER_STATUS_INVOICED = [
	ORDER_STATUS.PENDING_PAYMENT,
	ORDER_STATUS.PARTIALLY_PAID,
	ORDER_STATUS.PAID
];

// How an order-level discount was entered. Either way it is applied as one
// proportion across the sale lines (see $lib/server/orderPricing.js).
export const ORDER_DISCOUNT_TYPE = {
	PERCENTAGE: 'percentage',
	AMOUNT: 'amount'
};

export const ORDER_TYPE = {
	DELIVERY: 'Delivery',
	CASH_SALES: 'Cash Sales',
	CREDIT_NOTE: 'Credit Note',
	COLLECTION: 'Collection'
};

export const ORDER_TYPE_LABELS = {
	[ORDER_TYPE.DELIVERY]: 'Delivery',
	[ORDER_TYPE.CASH_SALES]: 'Cash Sales',
	[ORDER_TYPE.CREDIT_NOTE]: 'Credit Note',
	[ORDER_TYPE.COLLECTION]: 'Collection'
};

export const ORDER_TYPE_OPTIONS = Object.values(ORDER_TYPE).map((value) => ({
	value,
	label: ORDER_TYPE_LABELS[value]
}));
