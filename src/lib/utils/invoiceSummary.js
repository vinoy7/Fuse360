import { ORDER_DISCOUNT_TYPE } from '$lib/utils/constants';

/**
 * The discount fields of an order row (as stored by $lib/server/orderPricing.js),
 * for an order's `financials`. Orders without a discount get a zero amount.
 */
export function orderDiscountFinancials(order) {
	return {
		subtotalAmount: parseFloat(order?.subtotal_amount ?? order?.invoice_amount ?? 0) || 0,
		discountType: order?.discount_type ?? null,
		discountValue: order?.discount_value != null ? parseFloat(order.discount_value) : null,
		discountAmount: parseFloat(order?.discount_amount ?? 0) || 0
	};
}

/** "Discount (25%)" for a percentage discount, plain "Discount" for a fixed amount. */
export function discountLabel(financials) {
	return financials?.discountType === ORDER_DISCOUNT_TYPE.PERCENTAGE &&
		financials?.discountValue != null
		? `Discount (${financials.discountValue}%)`
		: 'Discount';
}

/**
 * The rows above an invoice's total: Taxable, VAT and Non-Taxable, led by
 * Subtotal and Discount when the order was discounted. `signed` rows print a
 * +/- (they add onto or come off the row before); `dividerAfter` closes the
 * discount block off from the tax breakdown.
 *
 * @param {{ taxable: number, vat: number, nonTaxable: number,
 *   subtotalAmount?: number, discountAmount?: number,
 *   discountType?: string|null, discountValue?: number|null }} financials
 * @returns {Array<{ label: string, value: number, signed: boolean, dividerAfter?: boolean }>}
 */
export function invoiceSummaryRows(financials) {
	const f = financials ?? {};
	const rows = [];
	if (f.discountAmount > 0) {
		rows.push({ label: 'Subtotal Amount', value: f.subtotalAmount, signed: false });
		rows.push({ label: discountLabel(f), value: -f.discountAmount, signed: true, dividerAfter: true });
	}
	rows.push(
		{ label: 'Taxable Amount', value: f.taxable, signed: false },
		{ label: 'VAT (15%)', value: f.vat, signed: true },
		{ label: 'Non-Taxable Amount', value: f.nonTaxable, signed: true }
	);
	return rows;
}
