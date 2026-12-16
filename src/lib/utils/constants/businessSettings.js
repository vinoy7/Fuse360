/**
 * Per-business feature toggles, one row per business in `business_settings`.
 * Loaded once by the root layout into the `businessSettings` store.
 */
export const PRINTER_TYPES = {
	INKJET: 'INKJET',
	DOT_MATRIX: 'DOT_MATRIX'
};

export const INVOICE_TEMPLATES = {
	STANDARD_TEMPLATE_1: 'STANDARD_TEMPLATE_1',
	STANDARD_TEMPLATE_2: 'STANDARD_TEMPLATE_2'
};

export const DEFAULT_BUSINESS_SETTINGS = {
	printer_type: PRINTER_TYPES.INKJET,
	pay_by_invoice: false,
	allow_backdated_payments: false,
	track_inventory: true,
	allow_order_discounts: false,
	allow_order_price_edits: false,
	allow_delivered_order_edits: false,
	invoice_template: INVOICE_TEMPLATES.STANDARD_TEMPLATE_1,
	show_bank_details_on_invoice: false,
	show_dashboard_overview: true
};

/**
 * What a client may write to each column: `'boolean'`, or the list of allowed
 * values. Anything else is rejected, so the update route can never write an
 * arbitrary column.
 */
export const BUSINESS_SETTING_VALUES = {
	printer_type: Object.values(PRINTER_TYPES),
	pay_by_invoice: 'boolean',
	allow_backdated_payments: 'boolean',
	track_inventory: 'boolean',
	allow_order_discounts: 'boolean',
	allow_order_price_edits: 'boolean',
	allow_delivered_order_edits: 'boolean',
	invoice_template: Object.values(INVOICE_TEMPLATES),
	show_bank_details_on_invoice: 'boolean',
	show_dashboard_overview: 'boolean'
};

/**
 * Settings an admin may change as well as the owner. Everything else is
 * owner-only (see manageBusinessSettings). Hiding the dashboard Overview is
 * done from the dashboard itself, which admins can see.
 */
export const ADMIN_EDITABLE_SETTINGS = ['show_dashboard_overview'];

export function isValidBusinessSetting(key, value) {
	const allowed = BUSINESS_SETTING_VALUES[key];
	if (!allowed) return false;
	return allowed === 'boolean' ? typeof value === 'boolean' : allowed.includes(value);
}

export function toBusinessSettings(row) {
	const settings = { ...DEFAULT_BUSINESS_SETTINGS };
	for (const key of Object.keys(DEFAULT_BUSINESS_SETTINGS)) {
		if (row?.[key] !== undefined && row?.[key] !== null) settings[key] = row[key];
	}
	return settings;
}
