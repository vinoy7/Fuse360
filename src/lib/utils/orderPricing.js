import { ORDER_DISCOUNT_TYPE } from '$lib/utils/constants';

// The one place an order's money is worked out. The client sends line items
// (quantity, unit price, VAT flag) and at most the discount the user entered;
// every amount stored on the order — per line and in total — comes from here,
// never from figures the client calculated. The order screens run the same
// function to preview totals, so what the user sees is what gets stored.
//
// A discount is applied before VAT, as one proportion across the sale lines.
// A percentage is that proportion directly; a fixed amount is turned into one
// (amount ÷ discountable subtotal). Each line gives up the same share of its
// value, so taxable and non-taxable fall by the same percentage and VAT is
// charged on what the customer actually pays.
//
// Return-packaging lines are credits to the customer (negative prices), not
// sales, so they are left at full value: the discount is calculated on, and
// spread across, only what is being sold.
//
// Everything is computed in whole cents so the line shares always add up to
// exactly the discount entered.

export const VAT_RATE = 0.15;
const DISCOUNT_TYPES = Object.values(ORDER_DISCOUNT_TYPE);

/**
 * A Return-packaging line: empty crates/bottles the customer hands back. It is
 * stock the business receives, so on an order it credits the warehouse
 * instead of debiting it — and it is never capped by what's on hand.
 */
export function isReturnPackagingLine(item) {
	return item?.itemType === 'packaging' && item?.packagingMode === 'return';
}

/** A pricing rule was broken — the client's input, not a server fault. */
export class OrderPricingError extends Error {}

export const DISCOUNT_EXCEEDS_SUBTOTAL_ERROR = "The discount is more than the order's subtotal";

const toCents = (value) => Math.round(Number(value) * 100);
const fromCents = (cents) => cents / 100;

/**
 * Validate a discount as sent by the client (or read back off an order).
 * Returns null for "no discount" — missing, or a value of zero.
 *
 * @param {{ type: string, value: number|string } | null | undefined} discount
 * @returns {{ type: string, value: number } | null}
 */
export function normalizeDiscount(discount) {
	if (discount == null) return null;
	const { type, value } = discount;
	if (value === null || value === undefined || value === '') return null;

	if (!DISCOUNT_TYPES.includes(type)) {
		throw new OrderPricingError(`Discount type must be one of: ${DISCOUNT_TYPES.join(', ')}`);
	}

	const numeric = Number(value);
	if (!Number.isFinite(numeric) || numeric < 0) {
		throw new OrderPricingError('Discount must be a positive number');
	}
	if (numeric === 0) return null;
	if (type === ORDER_DISCOUNT_TYPE.PERCENTAGE && numeric > 100) {
		throw new OrderPricingError('A percentage discount cannot be more than 100%');
	}

	return { type, value: numeric };
}

/**
 * Split `totalCents` across lines in proportion to their weights, using the
 * largest-remainder method: every line gets the floor of its exact share, and
 * the cents left over go one each to the lines with the largest fractions. The
 * shares sum to exactly `totalCents`, and no line ever gives up more than its
 * own value.
 */
function allocateProportionally(totalCents, weights) {
	const weightSum = weights.reduce((sum, w) => sum + w, 0);
	const exact = weights.map((w) => (totalCents * w) / weightSum);
	const shares = exact.map(Math.floor);

	let leftover = totalCents - shares.reduce((sum, s) => sum + s, 0);
	const byFraction = exact
		.map((value, index) => ({ index, fraction: value - Math.floor(value) }))
		.sort((a, b) => b.fraction - a.fraction || a.index - b.index);
	for (const { index } of byFraction) {
		if (leftover <= 0) break;
		shares[index] += 1;
		leftover -= 1;
	}
	return shares;
}

/**
 * Price an order's lines and totals, applying an optional discount.
 *
 * @param {Array} items line items as sent by the client
 * @param {{ type: string, value: number } | null} [discount]
 * @returns {{
 *   items: Array,
 *   discountType: string|null, discountValue: number|null, discountAmount: number,
 *   subtotalAmount: number, taxableAmount: number, nonTaxableAmount: number,
 *   invoiceAmount: number, vatAmount: number, totalAmount: number
 * }}
 * @throws {OrderPricingError} for an invalid discount, or one larger than the
 *   amount it can apply to
 */
export function priceOrder(items, discount = null) {
	const lines = (items || []).map((item) => {
		const quantity = parseFloat(item.quantity || item.qty || 0);
		const unitPrice = parseFloat(item.unitPrice || 0);
		const grossCents = Math.round(quantity * unitPrice * 100);
		return {
			item,
			quantity,
			unitPrice,
			applyVat: item.applyVat === true || item.applyVat === 'true',
			grossCents,
			discountable: !isReturnPackagingLine(item) && grossCents > 0,
			discountCents: 0
		};
	});

	const subtotalCents = lines.reduce((sum, l) => sum + l.grossCents, 0);
	const discountable = lines.filter((l) => l.discountable);
	const discountableCents = discountable.reduce((sum, l) => sum + l.grossCents, 0);

	const applied = normalizeDiscount(discount);
	let discountCents = 0;

	if (applied) {
		if (discountableCents <= 0) {
			throw new OrderPricingError('This order has nothing a discount can apply to');
		}

		discountCents =
			applied.type === ORDER_DISCOUNT_TYPE.PERCENTAGE
				? Math.round((discountableCents * applied.value) / 100)
				: toCents(applied.value);

		if (discountCents > discountableCents) {
			throw new OrderPricingError(DISCOUNT_EXCEEDS_SUBTOTAL_ERROR);
		}

		const shares = allocateProportionally(
			discountCents,
			discountable.map((l) => l.grossCents)
		);
		discountable.forEach((line, i) => {
			line.discountCents = shares[i];
		});
	}

	let taxableCents = 0;
	let nonTaxableCents = 0;

	const pricedItems = lines.map((line) => {
		const amountCents = line.grossCents - line.discountCents;
		const vatCents = line.applyVat ? Math.round(amountCents * VAT_RATE) : 0;
		if (line.applyVat) taxableCents += amountCents;
		else nonTaxableCents += amountCents;

		return {
			...line.item,
			quantity: line.quantity,
			unitPrice: line.unitPrice,
			grossAmount: fromCents(line.grossCents),
			discount: fromCents(line.discountCents),
			amount: fromCents(amountCents),
			vat: fromCents(vatCents),
			total: fromCents(amountCents + vatCents)
		};
	});

	// Order VAT is charged once on the taxable total, as the invoice shows it,
	// rather than summed from the rounded per-line figures.
	const vatCents = Math.round(taxableCents * VAT_RATE);
	const invoiceCents = taxableCents + nonTaxableCents;

	return {
		items: pricedItems,
		discountType: applied?.type ?? null,
		discountValue: applied?.value ?? null,
		discountAmount: fromCents(discountCents),
		subtotalAmount: fromCents(subtotalCents),
		taxableAmount: fromCents(taxableCents),
		nonTaxableAmount: fromCents(nonTaxableCents),
		invoiceAmount: fromCents(invoiceCents),
		vatAmount: fromCents(vatCents),
		totalAmount: fromCents(invoiceCents + vatCents)
	};
}

/**
 * The discount to send with an order, from what the user entered in the
 * discount fields: null when no value was entered.
 *
 * @param {{ type: string|null, value: number|string|null } | null | undefined} input
 * @returns {{ type: string|null, value: number } | null}
 */
export function toOrderDiscount(input) {
	if (!input || input.value === null || input.value === undefined || input.value === '') return null;
	return { type: input.type, value: Number(input.value) };
}

/**
 * Why the entered discount can't be applied to these items, or '' if it can.
 */
export function getOrderDiscountError(items, input) {
	const discount = toOrderDiscount(input);
	if (!discount) return '';
	if (!discount.type) return 'Select a discount type';
	try {
		priceOrder(items, discount);
		return '';
	} catch (error) {
		if (error instanceof OrderPricingError) return error.message;
		throw error;
	}
}
