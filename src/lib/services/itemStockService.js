import { supabase } from '$lib/supabaseClient';
import { currentBusinessId } from '$lib/stores/globalStore';
import { fetchItems } from '$lib/services/itemsService';

let cachedBusinessId = null;

currentBusinessId.subscribe((id) => {
	cachedBusinessId = id;
});

/**
 * Items with their stock quantity for a scope — the single entry point any
 * screen should use to list items with quantity, so no caller re-implements the
 * item ⨯ stock join.
 *
 * @param {string|null} [warehouseId] - a warehouse's quantity, or null/omitted
 *   for the total across all warehouses
 * @returns {Promise<Array>} the UI items from fetchItems(), each with an added
 *   `quantity` field (0 when the item has no stock in this scope)
 */
export async function fetchItemsWithStock(warehouseId = null) {
	if (!cachedBusinessId) return [];

	const [items, stockMap] = await Promise.all([
		fetchItems(),
		warehouseId ? fetchWarehouseStockMap(warehouseId) : fetchTotalStockMap()
	]);

	return items.map((item) => ({ ...item, quantity: stockMap[item.id] || 0 }));
}

export async function fetchWarehouseStockMap(warehouseId) {
	if (!cachedBusinessId || !warehouseId) return {};

	// Negative quantities are real and must be visible: a crate collection hands
	// deposit packaging out of a warehouse whether or not it had any on hand, so
	// an item legitimately sits below zero and the user needs to see that it did.
	// Only a true zero means "not stocked here" and is left out.
	const { data, error } = await supabase
		.from('item_stocks')
		.select('item_id, quantity')
		.eq('businessid', cachedBusinessId)
		.eq('warehouse_id', warehouseId)
		.neq('quantity', 0);

	if (error) {
		console.error('Error fetching warehouse stock:', error);
		return {};
	}

	return Object.fromEntries((data || []).map((row) => [row.item_id, row.quantity]));
}

export async function fetchTotalStockMap() {
	if (!cachedBusinessId) return {};

	const { data, error } = await supabase
		.from('item_stocks')
		.select('item_id, quantity')
		.eq('businessid', cachedBusinessId);

	if (error) {
		console.error('Error fetching total stock:', error);
		return {};
	}

	const totals = {};
	for (const row of data || []) {
		totals[row.item_id] = (totals[row.item_id] || 0) + (row.quantity || 0);
	}
	return totals;
}
