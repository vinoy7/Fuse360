export const CRATE_COLLECTION_MAPPING = 'crate_collection_mapping';

/**
 * The four crate triggers, in table-column order. `key` is the field on a crate
 * row; `triggerKey` is the automation_rules.trigger_key it maps to.
 *
 * `stockSign` is the direction the mapped item's stock moves: a deposit hands
 * crates out to the vendor (stock leaves the warehouse), the three return
 * columns bring crates back in.
 *
 * Kept free of imports so both the browser service and the server-side stock
 * helpers can share one definition.
 */
export const CRATE_TRIGGERS = [
	{ key: 'emptyCratesDeposit', triggerKey: 'empty_crates_deposit', stockSign: -1 },
	{ key: 'emptyCratesReturn', triggerKey: 'empty_crates_return', stockSign: +1 },
	{ key: 'fullCratesStandardReturn', triggerKey: 'full_crates_standard_return', stockSign: +1 },
	{ key: 'fullCratesArrangedReturn', triggerKey: 'full_crates_arranged_return', stockSign: +1 }
];
