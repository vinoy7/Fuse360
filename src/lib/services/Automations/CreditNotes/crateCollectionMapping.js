import { fetchAutomationRules } from '../fetchAutomationRules';
import { CRATE_COLLECTION_MAPPING, CRATE_TRIGGERS } from './crateCollectionTriggers';

export { CRATE_COLLECTION_MAPPING, CRATE_TRIGGERS };

/**
 * Fetch a business's crate mappings, keyed by trigger_key. Rules without a
 * mapped item can't move stock, so they're dropped here — that keeps
 * isCrateMappingComplete() honest.
 */
export async function fetchCrateCollectionMappings(businessId) {
	if (!businessId) return {};

	const rules = await fetchAutomationRules(businessId, CRATE_COLLECTION_MAPPING);

	const byTrigger = {};
	for (const rule of rules) {
		if (!rule.config?.mapped_item_id) continue;
		byTrigger[rule.trigger_key] = rule.config;
	}
	return byTrigger;
}

/**
 * True only when all four crate columns map to an item. Anything less and the
 * Vendor List step shows its empty state instead of letting a collection
 * through with stock movements that would be silently incomplete.
 */
export function isCrateMappingComplete(mappings) {
	return CRATE_TRIGGERS.every((t) => !!mappings?.[t.triggerKey]?.mapped_item_id);
}
