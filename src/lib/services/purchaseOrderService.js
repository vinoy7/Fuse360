import { supabase } from '$lib/supabaseClient';
import { api } from '$lib/services/apiClient';
import { ID_FORMATS, formatSequentialId, nextSequentialId } from '$lib/utils/constants/idFormats';
import { fetchVehicleLabelMap, resolveVehicleLabel } from '$lib/services/customOptionsService';
import { formatPurchaseOrderType } from '$lib/utils/constants/InventoryConstants';

/**
 * The number the next purchase order will most likely get, for display in the
 * form. The real number is assigned by the server on create.
 */
export async function previewPurchaseOrderNumber(businessId) {
  const format = ID_FORMATS.purchaseOrder;
  try {
    const { data, error } = await supabase
      .from('purchase_orders')
      .select('purchase_order_number')
      .eq('businessid', businessId);

    if (error) throw error;
    return nextSequentialId(format, (data || []).map((row) => row.purchase_order_number));
  } catch (error) {
    console.error('Error previewing purchase order number:', error);
    return formatSequentialId(format, 1);
  }
}

/**
 * Create a new purchase order
 */
export async function createPurchaseOrder(payload) {
  try {
    if (!payload.businessId) throw new Error('Business ID is required');

    const result = await api.purchaseOrder.create(payload);
    return result.purchaseOrder || null;
  } catch (error) {
    console.error('Error creating purchase order:', error);
    throw error;
  }
}

/**
 * Update an existing purchase order
 */
export async function updatePurchaseOrder(poId, businessId, payload) {
  try {
    if (!poId || !businessId) throw new Error('PO ID and Business ID required');

    const {
      purchaseDate,
      pickupVehicle,
      items,
      attachments
    } = payload;

    const totalItems = (items || []).filter(i => (i.quantity || 0) > 0).length;
    const totalPackages = (items || []).reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);

    // purchase_order_type is deliberately absent: the internal/external choice
    // is fixed at creation and the edit form shows it disabled.
    const updateData = {
      purchase_date: purchaseDate || null,
      pickup_vehicle: pickupVehicle || null,
      items: items || [],
      total_items: totalItems,
      total_packages: totalPackages,
      attachments: attachments !== undefined ? attachments : undefined,
      updatedat: new Date().toISOString()
    };

    // Remove undefined keys
    Object.keys(updateData).forEach(key =>
      updateData[key] === undefined && delete updateData[key]
    );

    const { data, error } = await supabase
      .from('purchase_orders')
      .update(updateData)
      .eq('_id', poId)
      .eq('businessid', businessId)
      .select();

    if (error) throw error;
    return data?.[0] || null;
  } catch (error) {
    console.error('Error updating purchase order:', error);
    throw error;
  }
}

/**
 * Delete a purchase order
 */
export async function deletePurchaseOrder(poId, businessId) {
  try {
    if (!poId || !businessId) return false;

    const { error } = await supabase
      .from('purchase_orders')
      .delete()
      .eq('_id', poId)
      .eq('businessid', businessId);

    if (error) {
      console.error('Error deleting purchase order:', error);
      return false;
    }
    return true;
  } catch (error) {
    console.error('Error in deletePurchaseOrder:', error);
    return false;
  }
}

/**
 * Fetch all purchase orders for a business
 */
// Flat, searchable list of a business's PO numbers (for report filters like a
// "from/to" PO range picker) — lighter than fetchPurchaseOrders, which pulls
// full PO records.
export async function fetchPurchaseOrderNumbersForBusiness(businessId) {
  try {
    if (!businessId) return [];

    const { data, error } = await supabase
      .from('purchase_orders')
      .select('purchase_order_number')
      .eq('businessid', businessId)
      .not('purchase_order_number', 'is', null)
      .order('createdat', { ascending: false });

    if (error) throw error;

    // Dedupe on the normalized display value so a keyed {#each} over this
    // list never sees a repeated key, same reasoning as invoice numbers.
    const seen = new Set();
    const options = [];
    for (const po of data || []) {
      if (!po.purchase_order_number) continue;
      const raw = String(po.purchase_order_number);
      const display = raw.toUpperCase().startsWith('PO-') ? raw : `PO-${raw}`;
      if (seen.has(display)) continue;
      seen.add(display);
      options.push({ value: display, label: display });
    }
    return options;
  } catch (error) {
    console.error('Error fetching purchase order numbers:', error);
    return [];
  }
}

export async function fetchPurchaseOrders(businessId) {
  try {
    if (!businessId) return [];

    const { data, error } = await supabase
      .from('purchase_orders')
      .select('*')
      .eq('businessid', businessId)
      .order('createdat', { ascending: false });

    if (error) throw error;
    const vehicleLabelMap = await fetchVehicleLabelMap(businessId);
    return (data || []).map(po => transformPOToUI(po, vehicleLabelMap));
  } catch (error) {
    console.error('Error fetching purchase orders:', error);
    return [];
  }
}

/**
 * Fetch a single purchase order by ID
 */
export async function fetchPurchaseOrderById(poId, businessId) {
  try {
    if (!poId || !businessId) return null;

    const { data, error } = await supabase
      .from('purchase_orders')
      .select('*')
      .eq('_id', poId)
      .eq('businessid', businessId)
      .single();

    if (error) return null;
    const vehicleLabelMap = await fetchVehicleLabelMap(businessId);
    return transformPOToUI(data, vehicleLabelMap);
  } catch {
    return null;
  }
}

/**
 * Transform DB record to UI format
 */
export function transformPOToUI(po, vehicleLabelMap = {}) {
  const dateObj = po.purchase_date ? new Date(po.purchase_date) : new Date(po.createdat);

  const formattedDate = dateObj.toLocaleDateString('en-US', {
    year: 'numeric', month: 'short', day: '2-digit'
  });

  let parsedItems = po.items;
  if (typeof parsedItems === 'string') {
    try { parsedItems = JSON.parse(parsedItems); } catch { parsedItems = []; }
  }

  let parsedAttachments = po.attachments;
  if (typeof parsedAttachments === 'string') {
    try { parsedAttachments = JSON.parse(parsedAttachments); } catch { parsedAttachments = []; }
  }

  // Parse linked inventory names
  let linkedInventoryNames = [];
  if (po.linked_inventory_names) {
    if (typeof po.linked_inventory_names === 'string') {
      try {
        linkedInventoryNames = JSON.parse(po.linked_inventory_names);
      } catch {
        linkedInventoryNames = [];
      }
    } else if (Array.isArray(po.linked_inventory_names)) {
      linkedInventoryNames = po.linked_inventory_names;
    }
  }

  // No VAT-inclusive total is stored on the PO, so derive it from the line
  // items. applyVat is per-item, so a PO can mix taxed and untaxed lines.
  const totalAmount = (parsedItems || []).reduce((sum, i) => {
    const lineTotal = Number(i.amount ?? i.total) || 0;
    return sum + (i.applyVat ? lineTotal * 1.15 : lineTotal);
  }, 0);

  return {
    id: po._id,
    totalAmount: +totalAmount.toFixed(2),
    purchaseId: po.purchase_order_number,
    purchaseDate: formattedDate,
    purchaseDateRaw: po.purchase_date,
    vehicle: resolveVehicleLabel(po.pickup_vehicle, vehicleLabelMap),
    vehicleId: po.pickup_vehicle || null,
    purchaseOrderType: po.purchase_order_type || null,
    purchaseOrderTypeLabel: formatPurchaseOrderType(po.purchase_order_type),
    totalItems: po.total_items || 0,
    totalPackages: po.total_packages || 0,
    linkedToInventory: po.linked_to_inventory ? 'Yes' : 'No',
    linkedInventoryNames: linkedInventoryNames,
    isLinked: po.linked_to_inventory || false,
    status: po.status,
    // Items first, then returnables, everywhere the PO is shown or printed.
    items: (parsedItems || [])
      .map(i => ({
        ...i,
        quantity: i.quantity || i.qty || 0,
        amount: i.amount || i.total || 0
      }))
      .sort((a, b) => (a.itemType === 'packaging') - (b.itemType === 'packaging')),
    attachments: parsedAttachments || [],
    createdBy: po.created_by_name,
    role: po.created_by_role,
    _raw: po
  };
}