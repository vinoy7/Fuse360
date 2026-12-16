export const VENDOR_CATEGORY = {
	WHOLESALER: 'wholesaler',
	RETAILER: 'retailer'
};

export const VENDOR_CATEGORY_LABELS = {
	[VENDOR_CATEGORY.WHOLESALER]: 'Wholesaler',
	[VENDOR_CATEGORY.RETAILER]: 'Retailer'
};

/**
 * True when a vendor is priced at the wholesale rate.
 *
 * `internal_vendors.category` is stored lowercase ('wholesaler', 'retailer',
 * and also 'hospitality' / 'other' — see addVendorForm) but reaches different
 * call sites in different shapes: raw from the column, or already run through a
 * display-label mapper that Title-Cases it. Comparing a raw literal therefore
 * silently mis-prices depending on which path the value took, so every pricing
 * decision goes through this instead.
 *
 * Only wholesalers get the wholesale price; every other category falls back to
 * retail, which is the rule the order flows already apply.
 */
export function isWholesaleCategory(category) {
	return (
		String(category || '')
			.trim()
			.toLowerCase() === VENDOR_CATEGORY.WHOLESALER
	);
}

/**
 * The package price to charge a vendor for an item, given an item row carrying
 * both rates. Mirrors the order flows' selection, with retail as the fallback
 * whenever a wholesale rate is absent.
 */
export function packagePriceForCategory(category, { retailPackagePrice, wholesalePackagePrice }) {
	const retail = parseFloat(retailPackagePrice) || 0;
	const wholesale = parseFloat(wholesalePackagePrice) || 0;
	return isWholesaleCategory(category) && wholesale > 0 ? wholesale : retail;
}

export const VENDOR_CATEGORY_OPTIONS = Object.values(VENDOR_CATEGORY).map((value) => ({
	value,
	label: VENDOR_CATEGORY_LABELS[value]
}));

// Credit period in days, as stored (string values feed the dropdown directly).
export const CREDIT_PERIOD_DAYS = ['0', '7', '14', '21', '30'];

export const CREDIT_PERIOD_OPTIONS = CREDIT_PERIOD_DAYS.map((value) => ({
	value,
	label: `${value} Days`
}));
