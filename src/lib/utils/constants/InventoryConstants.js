/**
 * Inventory types decide where stock lands and which fields the flow collects.
 * SUPPLIER_PURCHASE, OWN_MANUFACTURING, INVENTORY_TRANSFER and OTHER all
 * require a destination warehouse; only INVENTORY_TRANSFER also takes a
 * source. SUPPLIER_PURCHASE and INVENTORY_TRANSFER both offer the Purchase
 * Order link, each to its own purchase order type.
 *
 * RETURN_TO_SUPPLIER debits a single warehouse (stored as the source) and
 * still collects Return Date, Delivery Vehicle and Attachments — it just has
 * no destination.
 *
 * STOCK_ADJUSTMENT is the minimal type: it collects only an Inventory
 * Location (stored as the source warehouse) and nothing else.
 */
export const INVENTORY_TYPES = {
	SUPPLIER_PURCHASE: 'SUPPLIER_PURCHASE',
	OWN_MANUFACTURING: 'OWN_MANUFACTURING',
	INVENTORY_TRANSFER: 'INVENTORY_TRANSFER',
	OTHER: 'OTHER',
	RETURN_TO_SUPPLIER: 'RETURN_TO_SUPPLIER',
	STOCK_ADJUSTMENT: 'STOCK_ADJUSTMENT'
};

export const INVENTORY_TYPE_OPTIONS = [
	{ value: INVENTORY_TYPES.SUPPLIER_PURCHASE, label: 'Supplier Purchase' },
	{ value: INVENTORY_TYPES.OWN_MANUFACTURING, label: 'Own Manufacturing' },
	{ value: INVENTORY_TYPES.INVENTORY_TRANSFER, label: 'Inventory Transfer' },
	{ value: INVENTORY_TYPES.RETURN_TO_SUPPLIER, label: 'Return to Manufacturer/Supplier' },
	{ value: INVENTORY_TYPES.STOCK_ADJUSTMENT, label: 'Stock Adjustment' },
	{ value: INVENTORY_TYPES.OTHER, label: 'Other' }
];

/**
 * Whether a purchase order was raised against an internal or an external
 * source. Fixed at creation — the edit flow shows it disabled and
 * updatePurchaseOrder never writes the column.
 */
export const PURCHASE_ORDER_TYPES = {
	INTERNAL: 'INTERNAL',
	EXTERNAL: 'EXTERNAL'
};

export const PURCHASE_ORDER_TYPE_OPTIONS = [
	{ value: PURCHASE_ORDER_TYPES.INTERNAL, label: 'Internal' },
	{ value: PURCHASE_ORDER_TYPES.EXTERNAL, label: 'External' }
];

/** Shown under the Purchase Order Type choice once one is picked. */
export const PURCHASE_ORDER_TYPE_HINTS = {
	[PURCHASE_ORDER_TYPES.INTERNAL]: 'For transferring items between your own warehouses',
	[PURCHASE_ORDER_TYPES.EXTERNAL]: 'For purchasing items from external suppliers or manufacturers'
};

/**
 * Display label for a stored purchase order type. POs created before this
 * field existed have no type, so they show '-'.
 */
export function formatPurchaseOrderType(type) {
	if (!type) return '-';
	return PURCHASE_ORDER_TYPE_OPTIONS.find((opt) => opt.value === type)?.label || '-';
}

/** Transfers move stock between warehouses, so they need a source too. */
export function requiresSourceWarehouse(inventoryType) {
	return inventoryType === INVENTORY_TYPES.INVENTORY_TRANSFER;
}

/**
 * Supplier purchases and inventory transfers can both be linked back to a
 * Purchase Order — but to different kinds: a supplier purchase comes from
 * outside the business (EXTERNAL), a transfer moves stock between our own
 * warehouses (INTERNAL). See purchaseOrderTypeForInventoryType below.
 */
export function supportsPurchaseOrderLink(inventoryType) {
	return (
		inventoryType === INVENTORY_TYPES.SUPPLIER_PURCHASE ||
		inventoryType === INVENTORY_TYPES.INVENTORY_TRANSFER
	);
}

/**
 * Which purchase order type an inventory type may link to, or null when the
 * type takes no PO link at all.
 */
export function purchaseOrderTypeForInventoryType(inventoryType) {
	if (inventoryType === INVENTORY_TYPES.SUPPLIER_PURCHASE) return PURCHASE_ORDER_TYPES.EXTERNAL;
	if (inventoryType === INVENTORY_TYPES.INVENTORY_TRANSFER) return PURCHASE_ORDER_TYPES.INTERNAL;
	return null;
}

/**
 * Stock Adjustment only ever touches one warehouse, so the Inventory Details
 * step collects a single "Inventory Location" field and nothing else
 * (no destination, date, vehicle or attachments).
 */
export function usesLocationOnly(inventoryType) {
	return inventoryType === INVENTORY_TYPES.STOCK_ADJUSTMENT;
}

/**
 * Only stock bought from, or sent back to, a supplier involves money changing
 * hands, so only those types track a payment status; every other type shows
 * "Not Applicable". Records saved before inventory types existed have none and
 * keep their status.
 */
export function tracksPaymentStatus(inventoryType) {
	return (
		!inventoryType ||
		inventoryType === INVENTORY_TYPES.SUPPLIER_PURCHASE ||
		inventoryType === INVENTORY_TYPES.RETURN_TO_SUPPLIER
	);
}

/**
 * Returns and transfers both draw stock out of a specific warehouse, so both
 * need a Source/Inventory-location warehouse field (Return has no
 * destination; transfer has both).
 */
export function requiresSourceOnlyWarehouse(inventoryType) {
	return inventoryType === INVENTORY_TYPES.RETURN_TO_SUPPLIER;
}

export const UNITS = [
	{ label: 'Gram (gm)', value: 'gm', display: 'gm' },
	{ label: 'Kilogram (Kg)', value: 'kg', display: 'kg' },
	{ label: 'Millilitre (ml)', value: 'ml', display: 'ml' },
	{ label: 'Litre (L)', value: 'ltr', display: 'ltr' },
	{ label: 'Centilitre (cl)', value: 'cl', display: 'cl' },
	{ label: 'Pieces (Pcs)', value: 'pcs', display: 'pcs' }
];

export const PACKAGE_TYPES = [
	{ value: 'Can', label: 'Can' },
	{ value: 'Bottle', label: 'Bottle' },
    { value: 'EMPTY_CRATE', label: 'Empty Crate' }
];

export const ITEM_CATEGORY_OPTIONS = [
	{ value: 'Small', label: 'Small' },
	{ value: 'Medium', label: 'Medium' },
	{ value: 'Large', label: 'Large' },
	{ value: 'Canned-beer', label: 'Canned Beer' },
	{ value: 'Glass-bottle', label: 'Glass Bottle' }
];
