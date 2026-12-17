import { supabase } from "$lib/supabaseClient";
import { currentBusinessId } from "$lib/stores/globalStore";
import { generateLocationCode } from "$lib/utils/locationCode";

let cachedBusinessId = null;

/**
 * In-memory read cache for custom options.
 *
 * Custom options (categories, warehouses, areas, vehicles…) change rarely, so
 * refetching them on every dropdown render is wasteful. This caches read
 * results per (businessId + query shape) for a short TTL. It lives only in the
 * module's memory: a page refresh or new tab starts empty (no staleness across
 * reloads), while navigation within the same tab reuses it. Any mutation in
 * this service evicts the whole cache so reads never serve data we just changed.
 */
const CACHE_TTL_MS = 10 * 60 * 1000;

/** @type {Map<string, { expiresAt: number, value: any }>} */
const optionsCache = new Map();

function clearOptionsCache() {
  optionsCache.clear();
}

currentBusinessId.subscribe(id => {
  // Switching business must not leak the previous business's options.
  if (id !== cachedBusinessId) clearOptionsCache();
  cachedBusinessId = id;
});

function readCache(key) {
  const entry = optionsCache.get(key);
  if (!entry) return undefined;
  if (Date.now() >= entry.expiresAt) {
    optionsCache.delete(key);
    return undefined;
  }
  return entry.value;
}

function writeCache(key, value) {
  optionsCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

/**
 * Read-through cache helper: return the cached value for `key`, otherwise run
 * `loader`, cache its result, and return it. Results are only cached when
 * `shouldCache(value)` is true, so failed/empty fetches aren't pinned.
 */
async function withCache(key, loader, shouldCache = () => true) {
  const hit = readCache(key);
  if (hit !== undefined) return hit;

  const value = await loader();
  if (shouldCache(value)) writeCache(key, value);
  return value;
}

export const DROPDOWN_OPTION_TYPES = {
  ITEM_CATEGORY : 'ITEM_CATEGORY',
  VEHICLE : 'VEHICLE',
  AREA : 'AREA',
  PACKAGE_TYPE : 'PACKAGE_TYPE',
  WAREHOUSE : 'WAREHOUSE',
  SALES_POINT : 'SALES_POINT'
}

/**
 * Labels of the warehouses seeded for every business. These rows are locked
 * in the database (is_deletable/is_editable); a DB trigger rejects any delete,
 * and rejects edits to Dead Stock.
 */
export const DEFAULT_WAREHOUSES = {
  PRIMARY : 'Primary Warehouse',
  DEAD_STOCK : 'Dead Stock'
}

/**
 * Keep the seeded, locked "Dead Stock" warehouse at the end of an options list,
 * whatever its sort_order is. Order of the other options is preserved.
 */
export function moveDeadStockLast(options) {
  if (!Array.isArray(options) || options.length < 2) return options;
  const rest = [];
  const deadStock = [];
  for (const option of options) {
    (option?.label === DEFAULT_WAREHOUSES.DEAD_STOCK ? deadStock : rest).push(option);
  }
  return deadStock.length ? [...rest, ...deadStock] : options;
}

/** Options sorted A–Z by label (case-insensitive), original list untouched. */
export function sortOptionsByLabel(options) {
  if (!Array.isArray(options)) return options;
  return [...options].sort((a, b) =>
    String(a?.label ?? '').localeCompare(String(b?.label ?? ''), undefined, { sensitivity: 'base' })
  );
}

/**
 * Warehouse pickers list warehouses A–Z, with "Dead Stock" pinned to the bottom.
 */
export function sortWarehouseOptions(options) {
  if (!Array.isArray(options)) return options;
  return moveDeadStockLast(sortOptionsByLabel(options));
}


// PROTO MOCK: sales points for the Record Payment dropdown.
const MOCK_SALES_POINTS = ['Beau Vallon Outlet', 'Praslin Depot', 'Providence Warehouse', 'Victoria Main Store'].map(
  (label, i) => ({ id: `mock-sales-point-${i + 1}`, label })
);

export async function fetchActiveCustomOptions(optionType) {
  if (optionType === DROPDOWN_OPTION_TYPES.SALES_POINT) return MOCK_SALES_POINTS;
  if (!cachedBusinessId) return [];

  return withCache(
    `active:${cachedBusinessId}:${optionType ?? '*'}`,
    () => fetchActiveCustomOptionsUncached(optionType),
    (v) => v.length > 0
  );
}

async function fetchActiveCustomOptionsUncached(optionType) {
  try {
    let query = supabase
      .from("custom_options")
      .select("*")
      .eq("businessid", cachedBusinessId)
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (optionType) {
      query = query.eq("option_type", optionType);
    }

    const { data, error } = await query;
    if (error) return [];

    const options = data.map(transformDBOptionToUIOption) || [];

    if (!optionType || optionType === DROPDOWN_OPTION_TYPES.PACKAGE_TYPE) {
      await enrichPackageTypeOptionsWithAutomation(options);
    }
    if (optionType === DROPDOWN_OPTION_TYPES.WAREHOUSE) return sortWarehouseOptions(options);
    if (optionType === DROPDOWN_OPTION_TYPES.SALES_POINT) return sortOptionsByLabel(options);
    return options;
  } catch (error) {
    console.error('Error fetching active custom options:', error);
    return [];
  }
}


async function enrichPackageTypeOptionsWithAutomation(options) {
  const packageTypeOptions = options.filter(
    o => o.optionType === DROPDOWN_OPTION_TYPES.PACKAGE_TYPE
  );
  if (packageTypeOptions.length === 0) return;

  try {
    const optionIds = packageTypeOptions.map(o => o.id);

    const { data: rules, error: rulesError } = await supabase
      .from("automation_rules")
      .select("trigger_key, config")
      .eq("businessid", cachedBusinessId)
      .eq("is_active", true)
      .in("trigger_key", optionIds);

    if (rulesError || !rules || rules.length === 0) return;

    // trigger_key (option id) -> first mapped item id.
    const mappedItemIdByTriggerKey = {};
    const mappedItemIds = new Set();
    for (const rule of rules) {
      const mappedItemId = rule.config?.mapped_item_id;
      if (!mappedItemId) continue;
      if (mappedItemIdByTriggerKey[rule.trigger_key] === undefined) {
        mappedItemIdByTriggerKey[rule.trigger_key] = mappedItemId;
      }
      mappedItemIds.add(mappedItemId);
    }

    if (mappedItemIds.size === 0) return;

    const { data: items, error: itemsError } = await supabase
      .from("items")
      .select("_id, itemname")
      .in("_id", Array.from(mappedItemIds));

    if (itemsError || !items) return;

    const itemNameById = Object.fromEntries(
      items.map(i => [i._id, i.itemname])
    );

    for (const option of packageTypeOptions) {
      const mappedItemId = mappedItemIdByTriggerKey[option.id];
      if (!mappedItemId) continue;
      option.automationExists = true;
      option.automationCategoryName = itemNameById[mappedItemId] ?? null;
    }
  } catch (error) {
    console.error('Error enriching package type options with automation:', error);
  }
}


/**
 * Fetch AREA options and return an { [id]: label } map.
 * Delivery areas (deliveries.delivery_area_ids), vendors (internal_vendors.vendorarea),
 * orders (orders.vendorarea) and credit notes (credit_notes.vendor_area) all store the
 * AREA custom_option id; use this to resolve those ids back to display labels.
 * @param {string} [businessId] - defaults to the current cached business id
 */
export async function fetchAreaLabelMap(businessId = cachedBusinessId) {
  if (!businessId) return {};

  return withCache(
    `labelmap:${DROPDOWN_OPTION_TYPES.AREA}:${businessId}`,
    () => fetchAreaLabelMapUncached(businessId),
    (v) => Object.keys(v).length > 0
  );
}

async function fetchAreaLabelMapUncached(businessId) {
  try {
    const { data, error } = await supabase
      .from("custom_options")
      .select("id, label, value")
      .eq("businessid", businessId)
      .eq("option_type", DROPDOWN_OPTION_TYPES.AREA);

    if (error) throw error;

    const map = {};
    (data || []).forEach((opt) => {
      map[opt.id] = opt.label ?? opt.value ?? "";
    });
    return map;
  } catch (error) {
    console.error('Error fetching area label map:', error);
    return {};
  }
}

/**
 * Resolve a single area id to its label. Falls back to '-' when unknown.
 */
export function resolveAreaLabel(areaId, areaLabelMap) {
  if (!areaId) return '-';
  return areaLabelMap[areaId] || '-';
}

/**
 * Resolve an array of area ids to a comma-separated label string for display.
 */
export function resolveAreaLabels(areaIds, areaLabelMap) {
  if (!Array.isArray(areaIds) || areaIds.length === 0) return '-';
  const labels = areaIds
    .map((id) => areaLabelMap[id])
    .filter((label) => label && label.trim().length > 0);
  return labels.length > 0 ? labels.join(', ') : '-';
}


/**
 * Fetch VEHICLE options and return an { [id]: label } map.
 * Vehicle fields (deliveries.delivery_vehicle, credit_notes.collection_vehicle,
 * purchase_orders.pickup_vehicle, inventory.vehicle) all store the VEHICLE
 * custom_option id; use this to resolve those ids back to display labels.
 * @param {string} [businessId] - defaults to the current cached business id
 */
export async function fetchVehicleLabelMap(businessId = cachedBusinessId) {
  if (!businessId) return {};

  return withCache(
    `labelmap:${DROPDOWN_OPTION_TYPES.VEHICLE}:${businessId}`,
    () => fetchVehicleLabelMapUncached(businessId),
    (v) => Object.keys(v).length > 0
  );
}

async function fetchVehicleLabelMapUncached(businessId) {
  try {
    const { data, error } = await supabase
      .from("custom_options")
      .select("id, label, value")
      .eq("businessid", businessId)
      .eq("option_type", DROPDOWN_OPTION_TYPES.VEHICLE);

    if (error) throw error;

    const map = {};
    (data || []).forEach((opt) => {
      map[opt.id] = opt.label ?? opt.value ?? "";
    });
    return map;
  } catch (error) {
    console.error('Error fetching vehicle label map:', error);
    return {};
  }
}

/**
 * Resolve a single vehicle id to its label. Falls back to '-' when unknown.
 */
export function resolveVehicleLabel(vehicleId, vehicleLabelMap) {
  if (!vehicleId) return '-';
  return vehicleLabelMap[vehicleId] || '-';
}


/**
 * Fetch WAREHOUSE options and return an { [id]: label } map.
 * Sales points store WAREHOUSE custom_option ids in metadata.warehouse_ids;
 * use this to resolve those ids back to display labels.
 * @param {string} [businessId] - defaults to the current cached business id
 */
export async function fetchWarehouseLabelMap(businessId = cachedBusinessId) {
  if (!businessId) return {};

  return withCache(
    `labelmap:${DROPDOWN_OPTION_TYPES.WAREHOUSE}:${businessId}`,
    () => fetchWarehouseLabelMapUncached(businessId),
    (v) => Object.keys(v).length > 0
  );
}

async function fetchWarehouseLabelMapUncached(businessId) {
  try {
    const { data, error } = await supabase
      .from("custom_options")
      .select("id, label, value")
      .eq("businessid", businessId)
      .eq("option_type", DROPDOWN_OPTION_TYPES.WAREHOUSE);

    if (error) throw error;

    const map = {};
    (data || []).forEach((opt) => {
      map[opt.id] = opt.label ?? opt.value ?? "";
    });
    return map;
  } catch (error) {
    console.error('Error fetching warehouse label map:', error);
    return {};
  }
}

/**
 * Resolve a single warehouse id to its label. Falls back to '-' when unknown.
 */
export function resolveWarehouseLabel(warehouseId, warehouseLabelMap) {
  if (!warehouseId) return '-';
  return warehouseLabelMap[warehouseId] || '-';
}

/**
 * Fetch SALES_POINT options and return an { [id]: label } map.
 * Orders (orders.sales_point_id) store the SALES_POINT custom_option id; use
 * this to resolve those ids back to display labels.
 * @param {string} [businessId] - defaults to the current cached business id
 */
export async function fetchSalesPointLabelMap(businessId = cachedBusinessId) {
  if (!businessId) return {};

  return withCache(
    `labelmap:${DROPDOWN_OPTION_TYPES.SALES_POINT}:${businessId}`,
    () => fetchSalesPointLabelMapUncached(businessId),
    (v) => Object.keys(v).length > 0
  );
}

async function fetchSalesPointLabelMapUncached(businessId) {
  try {
    const { data, error } = await supabase
      .from("custom_options")
      .select("id, label, value")
      .eq("businessid", businessId)
      .eq("option_type", DROPDOWN_OPTION_TYPES.SALES_POINT);

    if (error) throw error;

    const map = {};
    (data || []).forEach((opt) => {
      map[opt.id] = opt.label ?? opt.value ?? "";
    });
    return map;
  } catch (error) {
    console.error('Error fetching sales point label map:', error);
    return {};
  }
}

/**
 * Resolve a single sales point id to its label. Falls back to '-' when unknown.
 */
export function resolveSalesPointLabel(salesPointId, salesPointLabelMap) {
  if (!salesPointId) return '-';
  return salesPointLabelMap[salesPointId] || '-';
}


/**
 * Build the metadata jsonb payload from UI-shaped input, so callers never have
 * to construct the jsonb themselves. For SALES_POINT, the warehouse link can be
 * passed however the form happens to hold it:
 *
 *   warehouseId:  'uuid'              -> {"warehouse_ids": ["uuid"]}
 *   warehouseIds: ['uuid-a','uuid-b'] -> {"warehouse_ids": ["uuid-a","uuid-b"]}
 *   warehouseIds: 'uuid'              -> {"warehouse_ids": ["uuid"]}
 *   warehouseIds: []                  -> {"warehouse_ids": []}
 *
 * Empty and duplicate ids are dropped, so a multi-select that hands back stray
 * blanks or repeats still stores a clean list.
 */
function buildMetadata(input) {
  const metadata = { ...(input.metadata ?? {}) };
  const warehouses = input.warehouseIds ?? input.warehouseId;

  if (warehouses !== undefined) {
    const ids = Array.isArray(warehouses) ? warehouses : [warehouses];
    metadata.warehouse_ids = [
      ...new Set(ids.filter((id) => typeof id === 'string' && id.trim().length > 0))
    ];
  }

  return metadata;
}


export async function fetchCustomOptionById(id) {
  if (!cachedBusinessId || !id) return null;

  try {
    const { data, error } = await supabase
      .from("custom_options")
      .select("*")
      .eq("id", id)
      .eq("businessid", cachedBusinessId)
      .single();

    if (error || !data) return null;
    return transformDBOptionToUIOption(data);
  } catch (error) {
    console.error('Error fetching custom option:', error);
    return null;
  }
}


/**
 * Location codes already used by a business's warehouses or sales points
 * (each type has its own codes). Inactive ones count too: their codes may
 * already appear on issued documents.
 */
async function fetchLocationCodes(businessId, optionType) {
  const { data, error } = await supabase
    .from("custom_options")
    .select("code")
    .eq("businessid", businessId)
    .eq("option_type", optionType)
    .not("code", "is", null);

  if (error) throw error;
  return data.map((row) => row.code);
}

// Two locations created at once can pick the same code; the unique index
// rejects the second, which then re-reads the taken codes and tries again.
const LOCATION_CODE_UNIQUE_INDEXES = {
  [DROPDOWN_OPTION_TYPES.WAREHOUSE]: 'custom_options_warehouse_code_key',
  [DROPDOWN_OPTION_TYPES.SALES_POINT]: 'custom_options_sales_point_code_key'
};
const MAX_LOCATION_CODE_ATTEMPTS = 3;

function isLocationCodeConflict(error, optionType) {
  return error?.code === '23505' && String(error.message ?? '').includes(LOCATION_CODE_UNIQUE_INDEXES[optionType]);
}

export async function createCustomOption(optionData) {
  if (!cachedBusinessId) return null;

  const isLocation = optionData.optionType in LOCATION_CODE_UNIQUE_INDEXES;

  try {
    for (let attempt = 1; ; attempt++) {
      const dbOption = {
        businessid: cachedBusinessId,
        option_type: optionData.optionType,
        value: optionData.value,
        label: optionData.label,
        is_active: true,
        sort_order: optionData.sortOrder ?? 0,
        metadata: buildMetadata(optionData)
      };

      // The location code is assigned once, here, and never re-derived:
      // renaming a warehouse or sales point keeps its code (see updateCustomOption).
      if (isLocation) {
        const takenCodes = await fetchLocationCodes(cachedBusinessId, optionData.optionType);
        dbOption.code = generateLocationCode(optionData.label ?? optionData.value, takenCodes);
      }

      const { data, error } = await supabase
        .from("custom_options")
        .insert([dbOption])
        .select("*");

      if (
        isLocation &&
        isLocationCodeConflict(error, optionData.optionType) &&
        attempt < MAX_LOCATION_CODE_ATTEMPTS
      ) continue;

      if (error || !data || data.length === 0) {
        console.error('Error creating custom option:', error);
        return null;
      }

      clearOptionsCache();
      return transformDBOptionToUIOption(data[0]);
    }
  } catch (error) {
    console.error('Error creating custom option:', error);
    return null;
  }
}

export async function updateCustomOption(id, updates) {
  if (!cachedBusinessId || !id) return null;

  try {
    // A location's (warehouse or sales point) code is deliberately never written here: it is
    // fixed at creation and survives renames. Changing it is a manual,
    // on-request operation.
    const updatePayload = {
      updated_at: new Date().toISOString()
    };

    if (updates.value !== undefined) updatePayload.value = updates.value;
    if (updates.label !== undefined) updatePayload.label = updates.label;
    if (updates.isActive !== undefined) updatePayload.is_active = updates.isActive;
    if (updates.sortOrder !== undefined) updatePayload.sort_order = updates.sortOrder;
    if (
      updates.metadata !== undefined ||
      updates.warehouseIds !== undefined ||
      updates.warehouseId !== undefined
    ) {
      updatePayload.metadata = buildMetadata(updates);
    }

    const { data, error } = await supabase
      .from("custom_options")
      .update(updatePayload)
      .eq("id", id)
      .eq("businessid", cachedBusinessId)
      .select("*");

    if (error || !data || data.length === 0) {
      console.error('Error updating custom option:', error);
      return null;
    }

    clearOptionsCache();
    return transformDBOptionToUIOption(data[0]);
  } catch (error) {
    console.error('Error updating custom option:', error);
    return null;
  }
}


/**
 * Soft-deletes an option. System options (the seeded warehouses) are rejected
 * by a database trigger; this check just avoids the round trip and surfaces a
 * clearer failure than the raw Postgres error.
 */
export async function deleteCustomOption(id) {
  if (!cachedBusinessId || !id) return false;

  try {
    const option = await fetchCustomOptionById(id);
    if (option && !option.isDeletable) {
      console.error('Cannot delete system custom option:', option.label);
      return false;
    }

    const { error } = await supabase
      .from("custom_options")
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("businessid", cachedBusinessId);

    if (error) return false;
    clearOptionsCache();
    return true;
  } catch (error) {
    console.error('Error deleting custom option:', error);
    return false;
  }
}


function transformDBOptionToUIOption(dbOption) {
  const metadata = dbOption.metadata ?? {};
  const warehouseIds = Array.isArray(metadata.warehouse_ids) ? metadata.warehouse_ids : [];

  return {
    id: dbOption.id,
    businessId: dbOption.businessid,
    optionType: dbOption.option_type,
    value: dbOption.value,
    label: dbOption.label,
    code: dbOption.code ?? null,
    isActive: dbOption.is_active,
    sortOrder: dbOption.sort_order,
    metadata,
    warehouseIds,
    warehouseId: warehouseIds[0] ?? null,
    isDeletable: dbOption.is_deletable ?? true,
    isEditable: dbOption.is_editable ?? true,
    createdAt: dbOption.created_at,
    updatedAt: dbOption.updated_at,
    automationExists: false,
    automationCategoryName: null
  };
}
